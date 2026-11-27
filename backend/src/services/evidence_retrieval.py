"""Fetch attributed passages exclusively from configured search APIs."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timezone
import ipaddress
import json
import os
import re
from urllib.parse import parse_qsl, urlsplit

from bs4 import BeautifulSoup
import requests

from src.services.evidence_schemas import EvidenceSource

BRAVE_CONTEXT = "https://api.search.brave.com/res/v1/llm/context"
MAX_SOURCES = 3
MAX_EXCERPT = 550
LANGUAGES = {"en", "ta", "hi"}
USER_AGENT = "VERITAS-Evidence/1.0 (local evidence verification workspace)"


class RetrievalError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class Candidate:
    source: EvidenceSource
    passages: tuple[str, ...]
    source_role: str | None = None


def provider_configuration() -> tuple[str | None, str]:
    name = os.getenv("EVIDENCE_SEARCH_PROVIDER", "").strip().lower()
    key = os.getenv("BRAVE_SEARCH_API_KEY", "").strip()
    if not name:
        name = "brave" if key else ""
    if name == "wikipedia":
        return name, ""
    if name == "brave" and key:
        return name, key
    return None, ""


def public_domain(url: str) -> str | None:
    """Validate provider-returned links. No document URLs are fetched by this service."""
    if not isinstance(url, str) or not url or len(url) > 2048 or re.search(r"[\s\\\x00-\x1f\x7f]", url):
        return None
    try:
        parts = urlsplit(url)
        if parts.scheme not in {"http", "https"} or parts.username is not None or parts.password is not None:
            return None
        if parts.port not in {None, 443 if parts.scheme == "https" else 80}:
            return None
        host = (parts.hostname or "").rstrip(".").encode("idna").decode("ascii")
        try:
            ipaddress.ip_address(host)
            return None
        except ValueError:
            pass
        labels = host.split(".")
        if len(labels) < 2 or labels[-1] in {"localhost", "local", "test", "invalid", "internal", "example"}:
            return None
        if not labels[-1][0].isalpha() or any(
            not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label)
            for label in labels
        ):
            return None
        return host
    except (UnicodeError, ValueError, IndexError):
        return None


def url_key(url: str) -> tuple:
    parts = urlsplit(url)
    query = tuple(sorted(
        (key, value) for key, value in parse_qsl(parts.query)
        if not key.lower().startswith("utm_") and key.lower() not in {"gclid", "fbclid", "msclkid"}
    ))
    return (parts.hostname or "").removeprefix("www."), parts.path.rstrip("/"), query


def _get_payload(url: str, params: dict, headers: dict | None = None) -> dict:
    try:
        with requests.get(
            url, params=params, headers={"User-Agent": USER_AGENT, "Accept": "application/json", **(headers or {})},
            timeout=(4, 6), allow_redirects=False, stream=True,
        ) as response:
            if response.status_code == 429:
                raise RetrievalError("search_rate_limited")
            if response.status_code in {401, 403}:
                raise RetrievalError("search_access_denied")
            if response.status_code != 200:
                raise RetrievalError("search_failed")
            buffer = bytearray()
            for chunk in response.iter_content(chunk_size=8192):
                buffer.extend(chunk)
                if len(buffer) > 512 * 1024:
                    raise RetrievalError("search_invalid_response")
        payload = json.loads(buffer)
        if not isinstance(payload, dict) or "error" in payload:
            raise RetrievalError("search_invalid_response")
        return payload
    except requests.RequestException as error:
        raise RetrievalError("search_failed") from error
    except (UnicodeError, ValueError) as error:
        raise RetrievalError("search_invalid_response") from error


def _plain(value) -> str:
    if not isinstance(value, str):
        return ""
    # Brave wraps highlighted query terms in HTML. Keep the underlying text.
    if re.search(r"</?[a-z][^>]*>|&(?:#\d+|#x[\da-f]+|[a-z]+);", value, re.I):
        return BeautifulSoup(value, "html.parser").get_text().strip()
    return value.strip()


def _terms(text: str) -> set[str]:
    return set(re.findall(r"[^\W_]{2,}", text.casefold()))


def _passages(values: list, query: str) -> tuple[str, ...]:
    snippets = []
    for value in values:
        for paragraph in re.split(r"\n\s*\n", _plain(value)):
            passage = " ".join(paragraph.split())
            if len(passage) > MAX_EXCERPT:
                # Use contiguous windows without inserting any words or ellipses.
                words = passage.split()
                starts = range(0, len(words), 40)
                snippets.extend(
                    " ".join(words[start:start + 70])[:MAX_EXCERPT].rsplit(" ", 1)[0]
                    for start in starts if start + 15 < len(words)
                )
            elif len(passage) >= 30:
                snippets.append(passage)
    terms = _terms(query)
    return tuple(sorted(dict.fromkeys(snippets), key=lambda snippet: -len(terms & _terms(snippet)))[:2])


def _publication_date(value) -> str | None:
    if isinstance(value, str) and re.match(r"^\d{4}-\d{2}-\d{2}(?:$|T)", value):
        try:
            return date.fromisoformat(value[:10]).isoformat()
        except ValueError:
            pass
    return None


def _brave(query: str, key: str) -> list[Candidate]:
    payload = _get_payload(BRAVE_CONTEXT, {
        "q": query, "maximum_number_of_urls": 5, "maximum_number_of_tokens": 1536,
        "maximum_number_of_tokens_per_url": 512, "enable_source_metadata": "true",
    }, {"X-Subscription-Token": key})
    grounding = payload.get("grounding")
    if not isinstance(grounding, dict) or not isinstance(grounding.get("generic", []), list):
        raise RetrievalError("search_invalid_response")
    metadata = payload.get("sources") or {}
    retrieved = datetime.now(timezone.utc)
    candidates = []
    for result in grounding.get("generic", []):
        if not isinstance(result, dict):
            continue
        url, snippets = result.get("url"), result.get("snippets")
        domain, title = public_domain(url), _plain(result.get("title"))
        if not domain or not title or not isinstance(snippets, list):
            continue
        passages = _passages(snippets, query)
        if not passages:
            continue
        detail = metadata.get(url) if isinstance(metadata, dict) else None
        detail = detail if isinstance(detail, dict) else {}
        language = result.get("language") or detail.get("language")
        candidates.append(Candidate(EvidenceSource(
            title=title, publisher=_plain(detail.get("site_name")) or None, domain=domain,
            url=url, retrieved_at=retrieved, attribution="Brave Search · extracted page content",
            publication_date=_publication_date(result.get("published_date") or detail.get("published_date")),
            language=language if isinstance(language, str) and re.fullmatch(r"[a-z]{2,3}(?:-[A-Z]{2})?", language) else None,
        ), passages))
    return candidates


def _wikipedia(query: str, language: str) -> list[Candidate]:
    host = f"{language}.wikipedia.org"
    payload = _get_payload(f"https://{host}/w/api.php", {
        "action": "query", "generator": "search", "gsrsearch": query, "gsrlimit": 4, "gsrnamespace": 0,
        "prop": "info|extracts", "inprop": "url", "exintro": 1, "explaintext": 1, "exlimit": "max",
        "exchars": 1200, "format": "json", "formatversion": 2,
    })
    container = payload.get("query", {})
    if not isinstance(container, dict) or not isinstance(container.get("pages", []), list):
        raise RetrievalError("search_invalid_response")
    retrieved = datetime.now(timezone.utc)
    candidates = []
    for page in sorted((row for row in container.get("pages", []) if isinstance(row, dict)), key=lambda row: row.get("index") or 0):
        url, title = page.get("fullurl"), page.get("title")
        passages = _passages([page.get("extract")], query)
        if public_domain(url) == host and isinstance(title, str) and title.strip() and passages:
            candidates.append(Candidate(EvidenceSource(
                title=title, publisher="Wikipedia", domain=host, url=url, retrieved_at=retrieved,
                language=language, attribution="Wikipedia · MediaWiki article extract",
            ), passages, source_role="secondary"))
    return candidates


def retrieve(query: str, language: str, english_query: str, provider: str, key: str) -> tuple[list[Candidate], list[str]]:
    language = language if language in LANGUAGES else "en"
    searches = [(query, language)]
    if language != "en" and english_query and english_query.casefold() != query.casefold():
        searches.append((english_query, "en"))
    groups, issues = [], []
    for term, lang in searches:
        try:
            results = _brave(term, key) if provider == "brave" else _wikipedia(term, lang)
            groups.append(results)
        except RetrievalError as error:
            issues.append(error.code)
            if error.code == "search_rate_limited":
                break
    if not groups:
        raise RetrievalError(issues[0] if issues else "search_failed")
    unique = {}
    # Interleave native and English results so one language cannot fill every slot.
    for i in range(max((len(group) for group in groups), default=0)):
        for group in groups:
            if i < len(group):
                candidate = group[i]
                unique.setdefault(url_key(candidate.source.url), candidate)
    return list(unique.values())[:MAX_SOURCES], issues
