"""Safe URL article extraction with SSRF redirect protection and multilingual support."""
from __future__ import annotations
import ipaddress
import re
import socket
from contextlib import closing
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlparse

from src.services.lang_utils import detect_language

MAX_RESPONSE_BYTES = 2 * 1024 * 1024  # 2MB
MAX_ARTICLE_CHARS = 8000
REQUEST_TIMEOUT = 12  # seconds
MAX_REDIRECTS = 5


class URLExtractionError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 422):
        super().__init__(message)
        self.code = code
        self.status_code = status_code


@dataclass
class ExtractionResult:
    status: str
    original_url: str
    text: str
    canonical_url: str | None = None
    title: str | None = None
    publisher: str | None = None
    published_date: str | None = None
    language: str | None = None
    warnings: list[str] = field(default_factory=list)


_PRIVATE_RANGES = [
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
]


def _is_private_ip(hostname: str) -> bool:
    """Block SSRF by checking if hostname resolves to a private or reserved IP."""
    try:
        addrs = socket.getaddrinfo(hostname, None)
        for addr in addrs:
            ip_str = addr[4][0].split("%")[0]
            ip = ipaddress.ip_address(ip_str)
            if ip.is_loopback or ip.is_private or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return True
            for net in _PRIVATE_RANGES:
                if ip in net:
                    return True
    except Exception:
        return True  # Fail safe
    return False


def _validate_url(url: str) -> str:
    """Validate URL scheme and check for SSRF risk."""
    url = url.strip()
    if "://" in url and not url.lower().startswith(("http://", "https://")):
        raise URLExtractionError("invalid_scheme", "Only http and https URLs are supported.", 422)
    if not url.lower().startswith(("http://", "https://")):
        url = "https://" + url
    parsed = urlparse(url)
    if parsed.scheme.lower() not in ("http", "https"):
        raise URLExtractionError("invalid_scheme", "Only http and https URLs are supported.", 422)
    hostname = parsed.hostname
    if not hostname:
        raise URLExtractionError("invalid_url", "URL must include a valid hostname.", 422)
    if _is_private_ip(hostname):
        raise URLExtractionError("blocked_host", "Cannot fetch from internal, private, or loopback network addresses.", 403)
    return url


def extract_article(url: str) -> ExtractionResult:
    """Fetch and extract clean readable text from a public news or reference URL."""
    import requests
    from bs4 import BeautifulSoup

    current_url = _validate_url(url)

    headers = {
        "User-Agent": "VERITAS-FactChecker/1.0 (+https://veritas-sg68.onrender.com)",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,ta;q=0.8,hi;q=0.8",
    }

    raw_html = bytearray()
    try:
        with closing(requests.Session()) as session:
            for _ in range(MAX_REDIRECTS + 1):
                with closing(session.get(
                    current_url, headers=headers, timeout=REQUEST_TIMEOUT, stream=True, allow_redirects=False,
                )) as response:
                    if response.status_code in (301, 302, 303, 307, 308) and response.headers.get("location"):
                        current_url = _validate_url(urljoin(current_url, response.headers["location"]))
                        continue

                    if response.status_code == 404:
                        raise URLExtractionError("not_found", "The article or page was not found (HTTP 404).", 422)
                    if response.status_code in (401, 403):
                        raise URLExtractionError("forbidden", f"Access to this website is restricted or protected (HTTP {response.status_code}).", 422)
                    if response.status_code == 429:
                        raise URLExtractionError("rate_limited", "The target website rate-limited requests (HTTP 429). Try pasting the article text directly.", 422)
                    if response.status_code >= 400:
                        raise URLExtractionError("http_error", f"The server returned an HTTP {response.status_code} error.", 422)

                    content_type = response.headers.get("content-type", "").lower()
                    if "html" not in content_type and "text" not in content_type:
                        raise URLExtractionError("not_html", "The URL does not point to an HTML webpage.", 422)

                    # Requests supplies a Latin-1 default for text without an HTTP charset.
                    # Let the HTML parser detect the encoding in that case.
                    encoding = response.encoding if re.search(r";\s*charset\s*=", content_type) else None
                    for chunk in response.iter_content(chunk_size=16384):
                        raw_html.extend(chunk[:MAX_RESPONSE_BYTES + 1 - len(raw_html)])
                        if len(raw_html) > MAX_RESPONSE_BYTES:
                            break
                    break
            else:
                raise URLExtractionError("too_many_redirects", "The URL redirected too many times.", 422)
    except requests.exceptions.Timeout:
        raise URLExtractionError("timeout", "The website took too long to respond (timeout).", 422) from None
    except requests.exceptions.ConnectionError:
        raise URLExtractionError("connection_failed", "Could not connect to or finish reading the specified URL.", 422) from None
    except requests.exceptions.RequestException:
        raise URLExtractionError("fetch_failed", "Could not fetch the article from the specified URL.", 422) from None

    soup = BeautifulSoup(bytes(raw_html[:MAX_RESPONSE_BYTES]), "html.parser", from_encoding=encoding)

    for tag in soup(["script", "style", "nav", "header", "footer", "aside", "form", "button", "iframe", "svg"]):
        tag.decompose()

    title = None
    og_title = soup.find("meta", property="og:title") or soup.find("meta", attrs={"name": "twitter:title"})
    if og_title and og_title.get("content"):
        title = og_title["content"].strip()
    elif soup.title and soup.title.string:
        title = soup.title.string.strip()

    publisher = None
    og_site = soup.find("meta", property="og:site_name") or soup.find("meta", attrs={"name": "application-name"})
    if og_site and og_site.get("content"):
        publisher = og_site["content"].strip()
    else:
        publisher = urlparse(current_url).hostname

    published_date = None
    for meta_attr in [
        {"property": "article:published_time"},
        {"property": "og:published_time"},
        {"name": "pubdate"},
        {"name": "publishdate"},
        {"name": "date"},
    ]:
        tag = soup.find("meta", attrs=meta_attr)
        if tag and tag.get("content"):
            published_date = tag["content"].strip()[:64]
            break
    if not published_date:
        time_tag = soup.find("time", attrs={"datetime": True})
        if time_tag:
            published_date = str(time_tag["datetime"]).strip()[:64]

    canonical_url = None
    canonical = soup.find("link", rel="canonical")
    if canonical and canonical.get("href"):
        canonical_url = canonical["href"].strip()

    text = ""
    for selector in ["article", "[role='main']", "main", ".article-body", "#article-body", ".post-content", ".entry-content", ".story-content", "#mw-content-text"]:
        element = soup.select_one(selector)
        if element:
            paras = [p.get_text(" ", strip=True) for p in element.find_all(["p", "h2", "h3"])]
            paras = [p for p in paras if len(p) > 20]
            if len(" ".join(paras)) > 150:
                text = "\n\n".join(paras)
                break

    if not text or len(text) < 100:
        paras = [p.get_text(" ", strip=True) for p in soup.find_all("p")]
        paras = [p for p in paras if len(p) > 25]
        if paras:
            text = "\n\n".join(paras)

    if not text or len(text) < 100:
        body = soup.find("body")
        text = body.get_text("\n", strip=True) if body else ""

    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    warnings = []
    if len(raw_html) > MAX_RESPONSE_BYTES:
        warnings.append("The webpage exceeded the download limit. Extraction used only the beginning of the page.")
    if len(text) > MAX_ARTICLE_CHARS:
        warnings.append(f"Only the first {MAX_ARTICLE_CHARS:,} characters of the article are available for analysis.")
        text = text[:MAX_ARTICLE_CHARS].rstrip()

    if len(text) < 50:
        raise URLExtractionError(
            "no_content",
            "Could not extract readable article text from this URL (page may be JavaScript-rendered or paywalled). Try pasting the text directly.",
            422,
        )

    detected_lang = detect_language(text)
    if detected_lang not in ("en", "ta", "hi"):
        detected_lang = "en"

    return ExtractionResult(
        status="success",
        original_url=url,
        canonical_url=canonical_url or current_url,
        title=title,
        publisher=publisher,
        published_date=published_date,
        text=text,
        language=detected_lang,
        warnings=warnings,
    )
