"""Tests for Groq service, provider manager, language utils, and multilingual endpoints."""
from __future__ import annotations
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import create_app
from src.services.lang_utils import detect_language, validate_output_language, language_instruction
from src.services.analysis_schemas import ClaimAnalysisResult, AnalysisServiceError
from src.services.groq_service import analyze_news_text as groq_analyze
from src.services import groq_service, provider_manager
from src.services.evidence_retrieval import Candidate
from src.services.evidence_schemas import EvidenceSource


# ---------------------------------------------------------------------------
# Language Utilities Tests
# ---------------------------------------------------------------------------

def test_lang_detect_english():
    text = "NASA announced that the James Webb Space Telescope observed an ancient galaxy."
    assert detect_language(text) == "en"


def test_lang_detect_tamil():
    text = "சென்னையில் இன்று கனமழை பெய்யும் என்று வானிலை ஆய்வு மையம் தெரிவித்துள்ளது."
    assert detect_language(text) == "ta"


def test_lang_detect_hindi():
    text = "नई दिल्ली में आज मौसम विभाग ने भारी बारिश की चेतावनी जारी की है।"
    assert detect_language(text) == "hi"


def test_lang_detect_mixed_tamil_english():
    text = "ISRO சார்பில் Chandrayaan-3 வெற்றிகரமாக நிலவில் தரையிறங்கியது என அறிவிக்கப்பட்டுள்ளது."
    assert detect_language(text) == "ta"


def test_lang_detect_short_uncertain():
    assert detect_language("Hello") == "en"
    assert validate_output_language("ta") == "ta"
    assert validate_output_language("fr") == "en"
    assert "Tamil" in language_instruction("ta")
    assert "Hindi" in language_instruction("hi")


# ---------------------------------------------------------------------------
# Groq Service Unit Tests (Mocked SDK)
# ---------------------------------------------------------------------------

def _mock_groq_response(payload: dict) -> MagicMock:
    msg = MagicMock()
    msg.content = json.dumps(payload)
    choice = MagicMock()
    choice.message = msg
    usage = MagicMock()
    usage.total_tokens = 120
    resp = MagicMock()
    resp.choices = [choice]
    resp.usage = usage
    return resp


def test_groq_valid_json_parsing(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_key")
    monkeypatch.setenv("GROQ_MODEL", "qwen/qwen3.8-27b")
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "off")

    sample_payload = {
        "claims": [
            {
                "text": "The Earth orbits the Sun.",
                "verdict": "supported",
                "confidence": 0.99,
                "explanation": "Established astronomical fact.",
                "why_fake": "N/A: Verified factual",
                "evidence": "NASA solar system documentation.",
            }
        ],
        "sources": [
            {
                "title": "NASA",
                "url": "https://science.nasa.gov/solar-system/",
                "relevance": "Confirms heliocentrism.",
            }
        ],
        "summary": "The claim is scientifically accurate.",
        "credibility_score": 0.98,
        "language": "en",
    }

    mock_client = MagicMock()
    mock_client.chat.completions.create.return_value = _mock_groq_response(sample_payload)

    with patch("groq.Groq", return_value=mock_client):
        result = groq_analyze("The Earth orbits the Sun.", output_lang="en")

    assert isinstance(result, ClaimAnalysisResult)
    assert not result.credibility_score_available
    assert result.claims[0].verdict == "unverified"
    assert result.claims[0].evidence_status == "unavailable"
    assert result.sources == []
    assert result.evidence_report.status == "unavailable"
    assert result.model_used == "qwen/qwen3.8-27b"


FUTURE_CLAIM = "NASA has confirmed that the Sun will disappear for 24 hours in December 2026."
PARIS_CLAIM = "Paris is the capital of France."
FLAT_EARTH_CLAIM = "The Earth is flat."
CHANDRAYAAN_CLAIM = "Chandrayaan-3 successfully landed near the Moon's south polar region on 23 August 2023."
NEGATED_CLAIM = "Chandrayaan-3 did not land on the Moon."

PHASE_ONE_CASES = [
    pytest.param(
        FUTURE_CLAIM,
        [], "unverified", "no_evidence", id="extraordinary-future-claim",
    ),
    pytest.param(
        PARIS_CLAIM,
        [("supports", "Paris is France's capital and seat of government.")],
        "supported", "retrieved", id="paris",
    ),
    pytest.param(
        FLAT_EARTH_CLAIM,
        [("contradicts", "Earth is an oblate spheroid, bulging slightly at the equator.")],
        "refuted", "retrieved", id="flat-earth",
    ),
    pytest.param(
        CHANDRAYAAN_CLAIM,
        [("supports", "Chandrayaan-3 landed near the Moon's south pole on August 23, 2023.")],
        "supported", "retrieved", id="chandrayaan",
    ),
    pytest.param(
        "The town signed the Brindlefax Treaty in 1874.",
        [], "unverified", "no_evidence", id="empty-search",
    ),
    pytest.param(
        "The North Pier closed for 18 hours on 2 September 2025.",
        [("supports", "The North Pier closed for 18 hours on 2 September 2025."),
         ("contradicts", "The North Pier remained open all day on 2 September 2025.")],
        "unverified", "conflicting", id="conflicting-sources",
    ),
    pytest.param(
        NEGATED_CLAIM,
        [("contradicts", "Chandrayaan-3 landed on the Moon on 23 August 2023.")],
        "refuted", "retrieved", id="explicit-negation",
    ),
    pytest.param(
        "The Port Authority moved 18 ferries to Pier 4 on 2 September 2025.",
        [("supports", "On 2 September 2025, the Port Authority moved 18 ferries to Pier 4.")],
        "supported", "retrieved", id="date-quantity-entities",
    ),
]


def _phase_one_api_response(monkeypatch, text, evidence):
    monkeypatch.setenv("GROQ_API_KEY", "fixture-key")
    monkeypatch.setenv("GROQ_MODEL", groq_service.GROQ_DEFAULT_MODEL)
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "brave")
    monkeypatch.setenv("BRAVE_SEARCH_API_KEY", "fixture-key")
    candidates, assessments = [], []
    for index, (relationship, passage) in enumerate(evidence, start=1):
        domain = f"source-{index}.example.org"
        candidates.append(Candidate(EvidenceSource(
            title="Primary record", domain=domain, url=f"https://{domain}/record",
            retrieved_at=datetime.now(timezone.utc), language="en", attribution="Fixture",
        ), (passage,), source_role="primary"))
        assessments.append({
            "id": f"1.{index}", "passage": 0, "relationship": relationship, "source_role": "primary",
            "directness": "strong", "quote": passage, "explanation": passage,
        })
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: (candidates, []))
    mock_client = MagicMock()
    responses = [_mock_groq_response({"claims": [{"text": text.upper().rstrip(".")}]})]
    if evidence:
        responses.append(_mock_groq_response({"items": assessments}))
    mock_client.chat.completions.create.side_effect = responses
    with patch("groq.Groq", return_value=mock_client):
        response = TestClient(create_app()).post("/api/v1/analyze-text", json={"text": text, "input_lang": "en"})

    assert response.status_code == 200, response.text
    calls = mock_client.chat.completions.create.call_args_list
    assert len(calls) == (2 if evidence else 1)
    assert calls[0].kwargs["reasoning_effort"] == "none"
    assert calls[0].kwargs["response_format"] == {"type": "json_object"}
    return response.json()


@pytest.mark.parametrize(("text", "evidence", "verdict", "status"), PHASE_ONE_CASES)
def test_phase_one_extraction_and_verdict_reach_api(monkeypatch, text, evidence, verdict, status):
    result = _phase_one_api_response(monkeypatch, text, evidence)
    assert len(result["claims"]) == 1
    claim = result["claims"][0]
    assert (claim["text"], claim["verdict"], claim["evidence_status"]) == (text, verdict, status)
    decisive = verdict in {"supported", "refuted"}
    assert result["credibility_score_available"] is decisive
    assert claim["evidence_source_id"] == ("1.1" if decisive else None)
    assert claim["evidence"] == (evidence[0][1] if decisive else "")
    assert bool(claim["why_fake"]) is (verdict == "refuted")


def test_groq_malformed_json(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_key")

    msg = MagicMock()
    msg.content = "Not valid JSON at all"
    choice = MagicMock()
    choice.message = msg
    resp = MagicMock()
    resp.choices = [choice]
    resp.usage = None

    mock_client = MagicMock()
    mock_client.chat.completions.create.return_value = resp

    with patch("groq.Groq", return_value=mock_client):
        with pytest.raises(AnalysisServiceError) as exc:
            groq_analyze("Some sample article text.")
    assert exc.value.code == "invalid_response"


def test_interactive_rate_limit_wait_is_shared_across_completions(monkeypatch):
    import groq

    monkeypatch.setenv("GROQ_API_KEY", "fixture-key")
    monkeypatch.setenv("GROQ_MODEL", groq_service.GROQ_DEFAULT_MODEL)
    clock = SimpleNamespace(now=100.0)

    def sleep(seconds):
        clock.now += seconds

    monkeypatch.setattr(groq_service, "time", SimpleNamespace(monotonic=lambda: clock.now, sleep=sleep))
    client = MagicMock()
    response = MagicMock(status_code=429, headers={"retry-after": "6"})
    error = groq.RateLimitError(message="Rate limited", response=response, body=None)
    client.chat.completions.create.side_effect = [error, _mock_groq_response({}), error]
    monkeypatch.setattr(groq, "Groq", lambda **kwargs: client)

    with groq_service.groq_completions(
        rate_limit_retries=1, rate_limit_wait_budget=12, use_qwen_instruct=True,
    ) as (complete, _):
        assert complete("first", {}, 100)[0] == {}
        for stage in ("second", "third"):
            with pytest.raises(AnalysisServiceError, match="rate limit exceeded"):
                complete(stage, {}, 100)

    assert clock.now == 107.0
    assert client.chat.completions.create.call_count == 3
    assert client.chat.completions.create.call_args.kwargs["reasoning_effort"] == "none"


def test_groq_auth_error(monkeypatch):
    import groq
    monkeypatch.setenv("GROQ_API_KEY", "gsk_bad")

    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_resp.status_code = 401
    mock_client.chat.completions.create.side_effect = groq.AuthenticationError(
        message="Invalid API Key", response=mock_resp, body=None
    )

    with patch("groq.Groq", return_value=mock_client):
        with pytest.raises(AnalysisServiceError) as exc:
            groq_analyze("Some news text")
    assert exc.value.code == "api_key_invalid"
    mock_client.chat.completions.create.assert_called_once()


@pytest.mark.parametrize("recovers", [True, False])
def test_groq_connection_error_retries_once(monkeypatch, recovers):
    import groq
    import httpx

    monkeypatch.setenv("GROQ_API_KEY", "fixture-key")
    delay = MagicMock()
    monkeypatch.setattr(groq_service, "time", SimpleNamespace(sleep=delay))
    request = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    error = groq.APIConnectionError(request=request)
    client = MagicMock()
    client.chat.completions.create.side_effect = [error, _mock_groq_response({"claims": []}) if recovers else error]
    monkeypatch.setattr(groq, "Groq", lambda **_: client)

    with groq_service.groq_completions() as (complete, _):
        if recovers:
            assert complete("Extract claims", {}, 100)[0] == {"claims": []}
        else:
            with pytest.raises(AnalysisServiceError) as exc:
                complete("Extract claims", {}, 100)
            assert (exc.value.code, exc.value.status_code) == ("groq_network_error", 503)

    delay.assert_called_once_with(0.5)
    assert client.chat.completions.create.call_count == 2


def test_groq_windows_socket_denial_explains_block_without_retry(monkeypatch, caplog):
    import groq
    import httpx

    monkeypatch.setenv("GROQ_API_KEY", "fixture-key")
    request = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    socket_error = PermissionError("Internal socket details")
    socket_error.winerror = 10013
    transport_error = httpx.ConnectError("Connection failed", request=request)
    transport_error.__cause__ = socket_error
    sdk_error = groq.APIConnectionError(request=request)
    sdk_error.__cause__ = transport_error
    client = MagicMock()
    client.chat.completions.create.side_effect = sdk_error
    monkeypatch.setattr(groq, "Groq", lambda **_: client)

    response = TestClient(create_app()).post(
        "/api/v1/analyze-text", json={"text": PARIS_CLAIM, "input_lang": "en"}
    )

    assert response.status_code == 503
    body = response.json()
    assert body["error"]["code"] == "groq_network_error"
    assert "Windows blocked" in body["error"]["message"]
    assert "PowerShell" in body["error"]["message"]
    assert body["provider_operations"][0]["primary_failure_category"] == "connection_permission"
    assert "WinError 10013" in caplog.text
    assert "Internal socket details" not in caplog.text + response.text
    client.chat.completions.create.assert_called_once()


def test_groq_rate_limit(monkeypatch):
    import groq
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test")

    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_resp.status_code = 429
    mock_client.chat.completions.create.side_effect = groq.RateLimitError(
        message="Rate limit exceeded", response=mock_resp, body=None
    )

    with patch("groq.Groq", return_value=mock_client):
        with pytest.raises(AnalysisServiceError) as exc:
            groq_analyze("Some news text")
    assert exc.value.code == "rate_limited"


def test_groq_model_not_found(monkeypatch):
    import groq
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test")

    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_resp.status_code = 404
    mock_client.chat.completions.create.side_effect = groq.NotFoundError(
        message="Model not found", response=mock_resp, body=None
    )

    with patch("groq.Groq", return_value=mock_client):
        with pytest.raises(AnalysisServiceError) as exc:
            groq_analyze("Some news text")
    assert exc.value.code == "model_not_found"


# ---------------------------------------------------------------------------
# Provider Manager Tests (Groq-only)
# ---------------------------------------------------------------------------

def test_provider_groq_returns_result(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test")

    fake_result = ClaimAnalysisResult(
        claims=[],
        sources=[],
        summary="Groq summary",
        credibility_score=0.75,
        language="ta",
        model_used="qwen/qwen3.8-27b",
    )

    with patch("src.services.groq_service.analyze_news_text", return_value=fake_result) as mock_groq:
        result, used = provider_manager.analyze_text("Test article text", output_lang="ta")

    mock_groq.assert_called_once_with("Test article text", output_lang="ta", input_lang="auto")
    assert used == "groq"
    assert result.language == "ta"


def test_provider_surfaces_groq_errors(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_bad")

    with patch("src.services.groq_service.analyze_news_text",
               side_effect=AnalysisServiceError("api_key_invalid", "Invalid key", 503)):
        with pytest.raises(AnalysisServiceError) as exc:
            provider_manager.analyze_text("Test article text")

    assert exc.value.code == "api_key_invalid"


# ---------------------------------------------------------------------------
# FastAPI Endpoint Tests
# ---------------------------------------------------------------------------

def test_ready_endpoint_has_provider_fields():
    app = create_app(engine_provider=lambda: MagicMock(loaded_tasks=[]))
    client = TestClient(app)
    res = client.get("/ready")
    assert res.status_code == 200
    data = res.json()
    assert data["primary_provider"] == "groq"
    assert "groq_configured" in data
    assert "gemini_configured" in data
    assert "openrouter_configured" not in data
    assert data["supported_languages"] == ["en", "ta", "hi"]
    assert data["supported_input_languages"] == ["en", "ta", "hi", "tanglish"]


def test_analyze_text_endpoint_with_output_lang():
    app = create_app(engine_provider=lambda: MagicMock(loaded_tasks=[]))
    client = TestClient(app)

    fake_result = ClaimAnalysisResult(
        claims=[],
        sources=[],
        summary="தமிழ் சுருக்கம்",
        credibility_score=0.8,
        language="ta",
        model_used="qwen/qwen3.8-27b",
    )

    with patch("main.provider_analyze_text", return_value=(fake_result, "groq")) as mock_fn:
        res = client.post(
            "/api/v1/analyze-text",
            json={"text": "ISRO launched a new satellite today.", "output_lang": "ta"},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["provider_used"] == "groq"
    assert body["language"] == "ta"
    mock_fn.assert_called_once_with("ISRO launched a new satellite today.", "ta", input_lang="auto")


# ---------------------------------------------------------------------------
# Live Integration Tests (skipped unless explicitly run with -m live)
# ---------------------------------------------------------------------------

@pytest.mark.live
def test_live_groq_english():
    result = groq_analyze("NASA's James Webb Space Telescope captured deep-field infrared images.", output_lang="en")
    assert result.summary
    assert 0.0 <= result.credibility_score <= 1.0


@pytest.mark.live
def test_live_groq_tamil():
    result = groq_analyze("இந்திய விண்வெளி ஆய்வு நிறுவனம் சந்திரயான்-3 விண்கலத்தை நிலவில் தரையிறக்கியது.", output_lang="ta")
    assert result.summary
    assert result.language == "ta"


@pytest.mark.live
def test_live_groq_hindi():
    result = groq_analyze("भारत के चंद्रयान-3 मिशन ने चंद्रमा के दक्षिणी ध्रुव पर सफलतापूर्वक लैंडिंग की।", output_lang="hi")
    assert result.summary
    assert result.language == "hi"


@pytest.mark.live
def test_live_groq_extracts_future_false_and_negated_claims(monkeypatch):
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "off")
    statements = (FUTURE_CLAIM, PARIS_CLAIM, FLAT_EARTH_CLAIM, CHANDRAYAAN_CLAIM, NEGATED_CLAIM)

    result = groq_analyze(" ".join(statements), output_lang="en", input_lang="en")

    assert {claim.text for claim in result.claims} == set(statements)
    assert all(claim.verdict == "unverified" for claim in result.claims)
