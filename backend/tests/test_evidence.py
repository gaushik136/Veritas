from datetime import datetime, timezone
import os

import pytest

from src.services.analysis_schemas import AnalysisServiceError
from src.services.evidence_analysis import ExtractedClaim, verify_claims
from src.services.evidence_retrieval import Candidate, RetrievalError, public_domain, retrieve
from src.services.evidence_schemas import EvidenceSource
from src.services.groq_service import _extract_claims


CLAIM = "Chandrayaan-3 landed on the Moon on 23 August 2023."
EXTRACTED = ExtractedClaim(CLAIM, "en", "Chandrayaan-3")
ORIGINAL = "https://www.isro.gov.in/Chandrayaan3.html?utm_campaign=mission#landing"
PASSAGE = "On August 23, 2023, the spacecraft completed its soft landing on the Moon."


def document(url=ORIGINAL, title="Chandrayaan-3", excerpt=PASSAGE, publisher=None, role=None):
    return Candidate(EvidenceSource(
        url=url, title=title, domain=public_domain(url), publisher=publisher,
        publication_date="2023-08-23", retrieved_at=datetime.now(timezone.utc),
        language="en", attribution="Test provider",
    ), (excerpt,), role)


def assessment(identifier="1.1", relationship="supports", role="primary", directness="strong", quote=PASSAGE):
    return {
        "id": identifier, "passage": 0, "relationship": relationship, "source_role": role,
        "directness": directness, "quote": quote, "explanation": "The source records the landing date.",
    }


@pytest.fixture
def enabled(monkeypatch):
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "brave")
    monkeypatch.setenv("BRAVE_SEARCH_API_KEY", "fixture-key")


def test_extraction_preserves_native_claim_and_drops_invented_text(caplog):
    tamil = "சந்திரயான்-3 நிலவில் தரையிறங்கியது."
    hindi = "चंद्रयान-3 चंद्रमा पर उतरा।"
    payload = {"claims": [
        {"text": tamil, "query": "चंद्रयान-3", "english_query": "Chandrayaan-3 lunar landing"},
        {"text": hindi, "query": "चंद्रयान-3 चंद्रमा", "english_query": "Chandrayaan-3"},
        {"text": "A space agency landed a rover in 1947.", "query": "invented"},
        {"text": tamil},
    ]}
    result = _extract_claims(payload, f"{tamil}\n{hindi}")
    assert [(row.text, row.language) for row in result] == [(tamil, "ta"), (hindi, "hi")]
    assert result[0].query == tamil
    assert result[1].english_query == "Chandrayaan-3"
    assert "row 3 (text_not_in_input)" in caplog.text
    assert "row 4 (duplicate_source_claim)" in caplog.text
    assert "1947" not in caplog.text


def test_extraction_restores_context_and_rejects_changed_material_details(caplog):
    attribution = "NASA said it did not predict 24 hours of darkness in December 2026."
    mission = "Chandrayaan‑3 landed near the Moon’s south polar region on 23 August 2023."
    count = "Café Orion sold 8,000 tickets on 2 September 2025."
    payload = {"claims": [
        {"text": "24 HOURS OF DARKNESS IN DECEMBER 2026"},
        {"text": "chandrayaan-3 landed near the moon's south polar region on 23 august 2023"},
        {"text": "Cafe\u0301 Orion sold 8,000 tickets on 2 September 2025"},
        {"text": attribution.replace("did not predict", "predicted")},
        {"text": mission.replace("2023", "2022")},
        {"text": count.replace("8,000", "800")},
        {"text": attribution.replace("NASA", "ESA")},
        {"text": "id not predict 24 hours of darkness"},
        {},
    ]}

    result = _extract_claims(payload, f"{attribution} {mission}\n{count}")

    assert [claim.text for claim in result] == [attribution, mission, count]
    for index in range(4, 9):
        assert f"row {index} (text_not_in_input)" in caplog.text
    assert "row 9 (missing_claim_text)" in caplog.text


def test_repeated_assertion_with_different_casing_keeps_original_text():
    text = "Paris is the capital of France."
    result = _extract_claims({"claims": [{"text": text.lower()}]}, f"{text} {text.upper()}")

    assert [claim.text for claim in result] == [text]


@pytest.mark.parametrize("url", [
    "javascript:alert(1)", "https://user@example.com/a", "http://127.0.0.1/a",
    "https://internal.local/a", "https://example.com:8080/a", "https://public.org\\@example.com",
])
def test_retrieval_rejects_invalid_or_internal_links(url):
    assert public_domain(url) is None


def test_brave_reads_exact_url_and_keyed_metadata(monkeypatch, enabled):
    def payload(url, params, headers):
        assert url == "https://api.search.brave.com/res/v1/llm/context"
        assert params["q"] == "Chandrayaan-3"
        assert headers["X-Subscription-Token"] == "fixture-key"
        return {
            "grounding": {"generic": [
                {"url": ORIGINAL, "title": "Chandrayaan-3", "snippets": [PASSAGE]},
                {"url": "http://localhost/document", "title": "Unsafe", "snippets": [PASSAGE]},
                {"url": "https://www.isro.gov.in/Chandrayaan3.html", "title": "Duplicate", "snippets": [PASSAGE]},
            ]},
            "sources": {ORIGINAL: {"site_name": "ISRO", "published_date": "2023-08-23T09:00:00+00:00"}},
        }
    monkeypatch.setattr("src.services.evidence_retrieval._get_payload", payload)
    candidates, issues = retrieve("Chandrayaan-3", "en", "", "brave", "fixture-key")
    assert len(candidates) == 1 and not issues
    source = candidates[0].source
    assert (source.url, source.publisher, source.domain, source.publication_date) == (ORIGINAL, "ISRO", "www.isro.gov.in", "2023-08-23")
    assert candidates[0].passages == (PASSAGE,)
    assert source.retrieved_at.tzinfo is not None


def test_language_queries_and_wikipedia_source_provenance(monkeypatch):
    calls = []
    def payload(url, params):
        host = public_domain(url)
        calls.append((host, params["gsrsearch"]))
        return {"query": {"pages": [{"fullurl": f"https://{host}/wiki/Chandrayaan-3", "title": "Chandrayaan-3", "extract": PASSAGE}]}}
    monkeypatch.setattr("src.services.evidence_retrieval._get_payload", payload)
    rows, issues = retrieve("சந்திரயான்-3", "ta", "Chandrayaan-3", "wikipedia", "")
    assert calls == [("ta.wikipedia.org", "சந்திரயான்-3"), ("en.wikipedia.org", "Chandrayaan-3")]
    assert [row.source.language for row in rows] == ["ta", "en"]
    assert not issues
    assert all(row.source_role == "secondary" and row.source.publication_date is None for row in rows)


@pytest.mark.parametrize(("year", "relation", "directness", "verdict", "status"), [
    (2023, "supports", "strong", "supported", "retrieved"),
    (2022, "contradicts", "strong", "refuted", "retrieved"),
    (2023, "supports", "limited", "unverified", "limited"),
])
def test_wikipedia_verdict_uses_directness_without_changing_provenance(
    monkeypatch, year, relation, directness, verdict, status,
):
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "wikipedia")
    url = "https://en.wikipedia.org/wiki/Chandrayaan-3"
    monkeypatch.setattr("src.services.evidence_retrieval._get_payload", lambda *_: {"query": {"pages": [
        {"fullurl": url, "title": "Chandrayaan-3", "extract": PASSAGE},
    ]}})
    claim = ExtractedClaim(CLAIM.replace("2023", str(year)), "en", "Chandrayaan-3")
    claims, sources, report, _, _ = verify_claims([claim], "en", lambda _: ({
        "items": [assessment(relationship=relation, directness=directness)],
    }, 120))

    assert (claims[0].verdict, claims[0].evidence_status) == (verdict, status)
    assert claims[0].evidence_items[0].source_role == "secondary"
    assert [source.url for source in sources] == [url]
    assert report.status == "complete"


@pytest.mark.parametrize(("relation", "verdict"), [("supports", "supported"), ("contradicts", "refuted")])
def test_decisive_primary_verdict_uses_only_retrieved_passage(monkeypatch, enabled, relation, verdict):
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([document()], []))
    claim = EXTRACTED if relation == "supports" else ExtractedClaim(CLAIM.replace("2023", "2022"), "en", EXTRACTED.query)
    claims, sources, report, _, _ = verify_claims([claim], "en", lambda items: ({
        "items": [{**assessment(relationship=relation), "url": "https://invented.org/a", "excerpt": "fabrication"}],
    }, 120))
    assert claims[0].verdict == verdict and claims[0].evidence_status == "retrieved"
    assert claims[0].evidence == PASSAGE and claims[0].evidence_items[0].excerpt == PASSAGE
    assert claims[0].evidence_source_id == "1.1"
    assert claims[0].confidence_available is False
    assert [source.url for source in sources] == [ORIGINAL]
    assert report.retrieved_sources == 1


def test_answer_cites_the_decisive_passage_when_explanations_repeat(monkeypatch, enabled):
    excerpt = "A reporter described Chandrayaan-3 landing on the Moon on August 23, 2023."
    secondary = document("https://news.example.com/mission", excerpt=excerpt, role="secondary")
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([secondary, document()], []))
    claims, _, _, _, _ = verify_claims([EXTRACTED], "en", lambda _: ({
        "items": [assessment(quote=excerpt), assessment("1.2")],
    }, 120))

    claim = claims[0]
    assert claim.evidence_source_id == "1.2"
    assert claim.evidence == PASSAGE


def test_conflict_leaves_claim_uncertain(monkeypatch, enabled):
    excerpt = "Chandrayaan-3 landed on the Moon on August 22, 2023."
    other = document("https://www.nasa.gov/mission", excerpt=excerpt)
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([document(), other], []))
    claims, _, _, _, _ = verify_claims([EXTRACTED], "en", lambda _: ({
        "items": [assessment(), assessment("1.2", relationship="contradicts", quote=excerpt)],
    }, 120))
    assert claims[0].verdict == "unverified" and claims[0].evidence_status == "conflicting"
    assert claims[0].evidence_source_id is None


def test_secondary_copies_cannot_create_independent_confirmation(monkeypatch, enabled):
    copies = [document(role="secondary"), document("https://www.nasa.gov/mission", role="secondary")]
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: (copies, []))
    claims, _, _, _, _ = verify_claims([EXTRACTED], "en", lambda _: ({"items": [assessment(), assessment("1.2")]}, 120))
    assert claims[0].evidence_items[1].shared_origin
    assert claims[0].verdict == "unverified" and claims[0].evidence_status == "limited"


def test_topic_similarity_and_missing_assessment_do_not_verify(monkeypatch, enabled):
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([document(), document("https://nasa.gov/other")], []))
    claims, _, report, _, _ = verify_claims(
        [EXTRACTED], "en", lambda _: ({"items": [assessment(relationship="neutral")]}, 100)
    )
    assert [item.relationship for item in claims[0].evidence_items] == ["neutral", "insufficient"]
    assert claims[0].verdict == "unverified"
    assert claims[0].evidence_status == "limited"
    assert report.issues == ["assessment_incomplete"]


def test_rate_limit_is_distinct_from_empty_results(monkeypatch, enabled):
    def lookup(query, *_):
        if query == "failure":
            raise RetrievalError("search_rate_limited")
        return [], []
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lookup)
    claims, _, report, _, _ = verify_claims(
        [EXTRACTED, ExtractedClaim("A separate fact.", "en", "failure")], "en",
        lambda _: pytest.fail("assessment should not run with no retrieved passages"),
    )
    assert [claim.evidence_status for claim in claims] == ["no_evidence", "retrieval_failed"]
    assert [claim.verdict for claim in claims] == ["unverified", "unverified"]
    assert report.status == "partial" and report.issues == ["search_rate_limited"]


@pytest.mark.parametrize("relationship", ["neutral", "insufficient", "contradicts"])
def test_completed_review_without_decisive_evidence_stays_unverified(monkeypatch, enabled, relationship):
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([document()], []))
    claims, _, report, summary, _ = verify_claims([EXTRACTED], "en", lambda _: ({
        "items": [assessment(relationship=relationship, directness="limited")],
    }, 120))

    claim = claims[0]
    assert (claim.verdict, claim.evidence_status) == ("unverified", "limited")
    assert "too limited" in claim.explanation
    assert not claim.why_fake and not claim.evidence
    assert claim.evidence_items[0].relationship == relationship
    assert "1 unverified" in summary
    assert report.status == "complete"


@pytest.mark.parametrize(("index", "quote"), [
    (1, PASSAGE),
    (1, "The telescope took infrared images of distant galaxies."),
    (0, "Chandrayaan-3 landed on the Moon in 1947."),
    (0, ""),
])
def test_unrelated_wrong_index_or_invented_quote_cannot_drive_verdict(monkeypatch, enabled, index, quote):
    first = document()
    candidate = Candidate(first.source, (PASSAGE, "The telescope took infrared images of distant galaxies."), "primary")
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([candidate], []))
    claims, _, report, _, _ = verify_claims([EXTRACTED], "en", lambda _: ({
        "items": [{**assessment(relationship="contradicts", quote=quote), "passage": index}],
    }, 120))

    claim = claims[0]
    assert (claim.verdict, claim.evidence_status) == ("unverified", "limited")
    assert claim.evidence_source_id is None and claim.why_fake == ""
    assert claim.evidence_items[0].relationship == "insufficient"
    assert claim.evidence_items[0].excerpt == candidate.passages[index]
    assert report.issues == ["assessment_incomplete"]


def test_empty_partial_search_stays_unverified(monkeypatch, enabled):
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([], ["search_failed"]))
    claims, _, report, _, _ = verify_claims([EXTRACTED], "en", lambda _: pytest.fail("no passages to assess"))

    assert claims[0].verdict == "unverified"
    assert report.status == "partial"


def test_assessment_failure_preserves_attributed_sources(monkeypatch, enabled):
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([document()], []))
    def failed(_):
        raise AnalysisServiceError("rate_limited", "Groq quota", 429)
    claims, sources, report, _, _ = verify_claims([EXTRACTED], "en", failed)
    assert claims[0].verdict == "unverified"
    assert claims[0].evidence_items[0].relationship == "insufficient"
    assert claims[0].evidence_issue == "assessment_rate_limited"
    assert sources[0].url == ORIGINAL
    assert report.status == "partial"


@pytest.mark.live
@pytest.mark.skipif(os.getenv("RUN_WIKIPEDIA_LIVE") != "1", reason="Set RUN_WIKIPEDIA_LIVE=1")
@pytest.mark.parametrize("language", ["en", "ta", "hi"])
def test_live_wikipedia_passage_retrieval(language):
    rows, issues = retrieve("Chandrayaan-3", language, "", "wikipedia", "")
    assert rows and not issues
    assert all(row.source.language == language and public_domain(row.source.url) == f"{language}.wikipedia.org" for row in rows)
    assert rows[0].passages[0]
