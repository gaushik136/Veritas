"""Tests for Groq service, provider manager, language utils, and multilingual endpoints."""
from __future__ import annotations
import json
import sys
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


def test_no_support_verdict_and_score_reach_api(monkeypatch):
    text = "The town signed the Brindlefax Treaty in 1874."
    monkeypatch.setenv("GROQ_API_KEY", "fixture-key")
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "wikipedia")
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([], []))
    mock_client = MagicMock()
    mock_client.chat.completions.create.return_value = _mock_groq_response({"claims": [{"text": text}]})
    with patch("groq.Groq", return_value=mock_client):
        response = TestClient(create_app()).post("/api/v1/analyze-text", json={"text": text})

    assert response.status_code == 200
    result = response.json()
    assert result["claims"][0]["verdict"] == "fake"
    assert result["claims"][0]["evidence_status"] == "no_evidence"
    assert result["credibility_score_available"] is True
    assert result["credibility_score"] == 0
    mock_client.chat.completions.create.assert_called_once()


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
    assert "gemini_configured" not in data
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
