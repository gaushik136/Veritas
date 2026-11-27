"""Assess retrieved passages and compute conservative claim verdicts."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
import re
from typing import Callable

from src.services.analysis_schemas import AnalysisServiceError, Claim, Source
from src.services.evidence_retrieval import Candidate, RetrievalError, provider_configuration, retrieve, url_key
from src.services.evidence_schemas import EvidenceItem, EvidenceReport


@dataclass(frozen=True)
class ExtractedClaim:
    text: str
    language: str
    query: str
    english_query: str = ""


@dataclass
class ClaimSearch:
    candidates: list[Candidate]
    issues: list[str]
    failed: bool = False


MESSAGES = {
    "en": {
        "retrieved": "A directly relevant first-hand passage was retrieved.",
        "limited": "The retrieved passages were too limited to establish a verdict.",
        "conflicting": "Retrieved passages point in different directions. The claim remains uncertain.",
        "no_evidence": "The search returned no usable passages for this claim.",
        "retrieval_failed": "Evidence retrieval failed for this claim.",
        "unavailable": "Evidence retrieval is unavailable because a search provider is not configured.",
        "unassessed": "This passage could not be assessed reliably.",
        "no_claims": "No verifiable factual claims were isolated from the submitted text.",
        "summary": "{total} factual claims reviewed. {supported} supported, {refuted} contradicted, and {uncertain} uncertain based on the evidence available to this investigation.",
    },
    "ta": {
        "retrieved": "கூற்றுடன் நேரடித் தொடர்புடைய முதன்மை ஆதாரப் பகுதி கிடைத்தது.",
        "limited": "கிடைத்த பகுதிகள் ஒரு தீர்ப்பை உறுதிசெய்யப் போதுமானதாக இல்லை.",
        "conflicting": "கிடைத்த ஆதாரப் பகுதிகள் முரண்படுகின்றன. கூற்று உறுதிசெய்யப்படவில்லை.",
        "no_evidence": "தேடலில் இந்தக் கூற்றுக்குப் பயன்படும் ஆதாரப் பகுதிகள் கிடைக்கவில்லை.",
        "retrieval_failed": "இந்தக் கூற்றுக்கான ஆதாரங்களைப் பெற முடியவில்லை.",
        "unavailable": "தேடல் சேவை கட்டமைக்கப்படாததால் ஆதாரங்களைப் பெற முடியவில்லை.",
        "unassessed": "இந்தப் பகுதியை நம்பகமாக மதிப்பிட முடியவில்லை.",
        "no_claims": "சமர்ப்பிக்கப்பட்ட உரையில் சரிபார்க்கக்கூடிய உண்மைக் கூற்றுகள் கண்டறியப்படவில்லை.",
        "summary": "{total} உண்மைக் கூற்றுகள் மதிப்பிடப்பட்டன. கிடைத்த ஆதாரங்களின்படி {supported} ஆதரிக்கப்பட்டன, {refuted} மறுக்கப்பட்டன, {uncertain} உறுதியற்றவை.",
    },
    "hi": {
        "retrieved": "दावे से सीधे जुड़ा एक प्राथमिक अंश प्राप्त हुआ।",
        "limited": "प्राप्त अंश किसी निष्कर्ष के लिए पर्याप्त नहीं थे।",
        "conflicting": "प्राप्त अंश परस्पर विरोधी हैं। दावा अनिश्चित है।",
        "no_evidence": "खोज में इस दावे के लिए कोई उपयोगी अंश नहीं मिला।",
        "retrieval_failed": "इस दावे के लिए साक्ष्य प्राप्त करने में विफलता हुई।",
        "unavailable": "खोज प्रदाता कॉन्फ़िगर न होने के कारण साक्ष्य प्राप्त करना उपलब्ध नहीं है।",
        "unassessed": "इस अंश का विश्वसनीय आकलन नहीं हो सका।",
        "no_claims": "दिए गए पाठ से जाँच योग्य तथ्यात्मक दावे अलग नहीं किए जा सके।",
        "summary": "{total} तथ्यात्मक दावों की समीक्षा हुई। उपलब्ध साक्ष्य के अनुसार {supported} समर्थित, {refuted} खंडित और {uncertain} अनिश्चित हैं।",
    },
}

RELATIONS = {"supports", "contradicts", "neutral", "insufficient"}


def _lookup(claim: ExtractedClaim, provider: str, key: str) -> ClaimSearch:
    try:
        candidates, issues = retrieve(claim.query, claim.language, claim.english_query, provider, key)
        return ClaimSearch(candidates, issues)
    except RetrievalError as error:
        return ClaimSearch([], [error.code], failed=True)


def _evaluation_input(claims: list[ExtractedClaim], searches: list[ClaimSearch]) -> list[dict]:
    return [
        {
            "claim": claim.text,
            "sources": [
                {
                    "id": f"{i + 1}.{j + 1}", "title": row.source.title, "publisher": row.source.publisher,
                    "domain": row.source.domain, "publication_date": row.source.publication_date,
                    "source_role": row.source_role, "passages": list(row.passages),
                }
                for j, row in enumerate(search.candidates)
            ],
        }
        for i, (claim, search) in enumerate(zip(claims, searches))
        if search.candidates
    ]


def _key_words(value: str) -> set[str]:
    return set(re.findall(r"\w+", value.casefold()))


def _shares_origin(candidate: Candidate, seen: list[Candidate]) -> bool:
    source = candidate.source
    passage_terms = [_key_words(p) for p in candidate.passages]
    for other in seen:
        publisher = source.publisher and other.source.publisher
        if publisher and source.publisher.casefold() == other.source.publisher.casefold():
            return True
        if source.domain.removeprefix("www.") == other.source.domain.removeprefix("www."):
            return True
        for passage in other.passages:
            terms = _key_words(passage)
            if any(passage.casefold() == candidate_passage.casefold() for candidate_passage in candidate.passages):
                return True
            if any(len(terms & new) >= 12 and len(terms & new) / len(terms | new) >= 0.85 for new in passage_terms):
                return True
    return False


def _make_item(
    candidate: Candidate, identifier: str, row: dict | None, fallback: str, shared_origin: bool,
) -> tuple[EvidenceItem, bool]:
    row = row or {}
    index = row.get("passage")
    relation = row.get("relationship")
    explanation = row.get("explanation")
    assessed = (
        type(index) is int and 0 <= index < len(candidate.passages)
        and isinstance(relation, str) and relation in RELATIONS
        and isinstance(explanation, str) and 0 < len(explanation.strip()) <= 500
        and not re.search(r"https?://|www\.", explanation, re.I)
    )
    proposed_role = row.get("source_role")
    role = candidate.source_role or (
        proposed_role if proposed_role in ("primary", "secondary", "unclear") else "unclear"
    )
    direct = assessed and relation in ("supports", "contradicts") and row.get("directness") == "strong"
    return EvidenceItem(
        **candidate.source.model_dump(), id=identifier, excerpt=candidate.passages[index if assessed else 0],
        relationship=relation if assessed else "insufficient", explanation=explanation.strip() if assessed else fallback,
        source_role=role, directness="strong" if direct else "limited", shared_origin=shared_origin,
    ), assessed


def _decision(items: list[EvidenceItem]) -> tuple[str, str, str]:
    directions = {item.relationship for item in items} & {"supports", "contradicts"}
    if len(directions) == 2:
        return "unverified", "conflicting", ""
    # Counts, including multiple secondary reports repeating one story, add no decisiveness.
    for item in items:
        if item.source_role == "primary" and item.directness == "strong":
            verdict = "supported" if item.relationship == "supports" else "refuted"
            return verdict, "retrieved", item.explanation
    return "unverified", "limited", ""


def verify_claims(
    extracted: list[ExtractedClaim], output_lang: str,
    classify: Callable[[list[dict]], tuple[dict, int]],
) -> tuple[list[Claim], list[Source], EvidenceReport, str, int]:
    messages = MESSAGES[output_lang]
    provider, key = provider_configuration()
    if not extracted:
        return [], [], EvidenceReport(provider=provider, status="no_claims"), messages["no_claims"], 0
    if not provider:
        return [
            Claim(text=claim.text, language=claim.language, verdict="unverified", confidence=0, confidence_available=False,
                  explanation=messages["unavailable"], evidence_status="unavailable")
            for claim in extracted
        ], [], EvidenceReport(status="unavailable"), messages["unavailable"], 0

    with ThreadPoolExecutor(max_workers=min(3, len(extracted))) as pool:
        searches = list(pool.map(lambda claim: _lookup(claim, provider, key), extracted))

    input_data = _evaluation_input(extracted, searches)
    evaluations, evaluation_issue, tokens = {}, None, 0
    if input_data:
        try:
            payload, tokens = classify(input_data)
            rows = payload.get("items")
            if not isinstance(rows, list):
                raise AnalysisServiceError("invalid_response", "Missing evidence item assessments.", 502)
            for row in rows:
                if isinstance(row, dict) and isinstance(row.get("id"), str):
                    evaluations.setdefault(row["id"], row)
        except AnalysisServiceError as error:
            evaluation_issue = "assessment_rate_limited" if error.code == "rate_limited" else "assessment_failed"

    claims, flattened, all_issues = [], {}, []
    for i, (claim, search) in enumerate(zip(extracted, searches)):
        items, seen = [], []
        issues = search.issues.copy()
        for j, candidate in enumerate(search.candidates):
            identifier = f"{i + 1}.{j + 1}"
            item, assessed = _make_item(
                candidate, identifier, evaluations.get(identifier), messages["unassessed"], _shares_origin(candidate, seen)
            )
            if not assessed and not evaluation_issue:
                issues.append("assessment_incomplete")
            items.append(item)
            # Compare only against independently identified first occurrences of shared material.
            if not item.shared_origin:
                seen.append(candidate)
            flattened.setdefault(url_key(item.url), Source(title=item.title, url=item.url, relevance=item.explanation))

        if search.failed:
            verdict, status, detail = "unverified", "retrieval_failed", ""
        elif not items:
            verdict, status, detail = "unverified", "no_evidence", ""
        else:
            if evaluation_issue:
                issues.append(evaluation_issue)
            verdict, status, detail = _decision(items)
            # A missing search or assessment cannot rule out a conflict.
            if issues and status == "retrieved":
                verdict, status, detail = "unverified", "limited", ""
        all_issues.extend(issues)
        claims.append(Claim(
            text=claim.text, language=claim.language, verdict=verdict, confidence=0, confidence_available=False,
            explanation=detail or messages[status], why_fake=detail if verdict == "refuted" else "",
            evidence=next((item.excerpt for item in items if item.explanation == detail), "") if detail else "",
            evidence_status=status, evidence_items=items, evidence_issue=issues[0] if issues else None,
        ))

    supported = sum(claim.verdict == "supported" for claim in claims)
    refuted = sum(claim.verdict == "refuted" for claim in claims)
    summary = messages["summary"].format(total=len(claims), supported=supported, refuted=refuted,
                                         uncertain=len(claims) - supported - refuted)
    if all(search.failed for search in searches):
        overall_status = "retrieval_failed"
    elif all_issues:
        overall_status = "partial"
    else:
        overall_status = "complete" if flattened else "no_evidence"
    report = EvidenceReport(
        provider=provider, status=overall_status, attempted_claims=len(claims),
        retrieved_sources=len(flattened), issues=list(dict.fromkeys(all_issues)),
    )
    return claims, list(flattened.values()), report, summary, tokens
