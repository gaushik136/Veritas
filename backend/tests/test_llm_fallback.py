import json
import logging
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock

import groq
import httpx
import pytest
from fastapi.testclient import TestClient
from google import genai
from google.genai import errors as genai_errors

from main import create_app
from clasp_benchmark import analyze_baseline
from src.services import clasp_service, groq_service
from src.services.analysis_schemas import AnalysisServiceError
from src.services.clasp_schemas import ClaspRequest
from src.services.evidence_retrieval import Candidate
from src.services.evidence_schemas import EvidenceSource
from src.services.gemini_service import GEMINI_DEFAULT_MODEL

GEMINI_MODEL = GEMINI_DEFAULT_MODEL
GROQ_KEY = "private-groq-fixture"
GEMINI_KEY = "private-gemini-fixture"
CLAIM = "Chandrayaan-3 landed on the Moon."


def groq_completion(payload):
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload)), finish_reason="stop")],
        usage=SimpleNamespace(total_tokens=8),
    )


def gemini_completion(payload, *, finish_reason="STOP", raw_text=None, tokens=9):
    return SimpleNamespace(
        text=raw_text if raw_text is not None else json.dumps(payload),
        candidates=[SimpleNamespace(finish_reason=finish_reason)],
        usage_metadata=SimpleNamespace(total_token_count=tokens),
    )


def groq_error(kind, status=503):
    request = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    if kind in {groq.APITimeoutError, groq.APIConnectionError}:
        return kind(request=request)
    upstream = httpx.Response(status, request=request)
    return kind(GROQ_KEY, response=upstream, body={"message": GROQ_KEY})


def gemini_api_error(status: int, message: str = "upstream error"):
    return genai_errors.APIError(status, {"error": {"message": message}})


@pytest.fixture
def providers(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", GROQ_KEY)
    monkeypatch.setenv("GROQ_MODEL", groq_service.GROQ_DEFAULT_MODEL)
    monkeypatch.setenv("GEMINI_API_KEY", GEMINI_KEY)
    monkeypatch.setenv("GEMINI_MODEL", GEMINI_MODEL)
    monkeypatch.setenv("LLM_FALLBACK_ENABLED", "true")
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "wikipedia")
    groq_client = Mock()
    monkeypatch.setattr(groq, "Groq", Mock(return_value=groq_client))
    gemini_client = Mock()
    monkeypatch.setattr(genai, "Client", Mock(return_value=gemini_client))
    return groq_client.chat.completions.create, gemini_client.models.generate_content


def chat(ops):
    return groq_service.groq_completions(operations=ops)


def test_groq_success_does_not_call_gemini(providers):
    groq_chat, gemini_chat = providers
    groq_chat.return_value = groq_completion({"ok": True})
    operations = []
    with chat(operations) as (complete, _):
        assert complete("Return JSON.", {}, 100) == ({"ok": True}, 8)
    gemini_chat.assert_not_called()
    assert operations[0].provider_used == "groq"
    assert operations[0].fallback_occurred is False


@pytest.mark.parametrize(("error_type", "status", "category"), [
    (groq.RateLimitError, 429, "rate_limited"),
    (groq.InternalServerError, 503, "temporary_service"),
    (groq.APIConnectionError, None, "connection"),
    (groq.APITimeoutError, None, "timeout"),
])
def test_transient_groq_failure_falls_back_to_gemini_once_then_prefers_groq(
    providers, error_type, status, category, caplog,
):
    groq_chat, gemini_chat = providers
    groq_chat.side_effect = [groq_error(error_type, status), groq_completion({"recovered": True})]
    gemini_chat.return_value = gemini_completion({"fallback": True})
    operations = []
    with caplog.at_level(logging.INFO, logger="veritas.llm"):
        with chat(operations) as (complete, _):
            assert complete("Return JSON.", {"text": CLAIM}, 100, operation="claim_extraction") == ({"fallback": True}, 9)
            assert complete("Return JSON.", {}, 100, operation="evidence_assessment") == ({"recovered": True}, 8)

    gemini_chat.assert_called_once()
    call_kwargs = gemini_chat.call_args.kwargs
    assert call_kwargs["model"] == GEMINI_MODEL
    assert call_kwargs["config"].response_mime_type == "application/json"
    assert json.loads(call_kwargs["contents"]) == {"text": CLAIM}
    assert groq_chat.call_count == 2
    assert operations[0].model_dump() == {
        "operation": "claim_extraction",
        "provider_used": "gemini",
        "model_used": GEMINI_MODEL,
        "fallback_occurred": True,
        "primary_failure_category": category,
        "error_code": None,
    }
    assert operations[1].provider_used == "groq"
    assert operations[1].fallback_occurred is False
    assert "primary_provider=groq provider_used=gemini" in caplog.text
    for secret in (GROQ_KEY, GEMINI_KEY):
        assert secret not in caplog.text


@pytest.mark.parametrize(("error_type", "status", "code"), [
    (groq.AuthenticationError, 401, "api_key_invalid"),
    (groq.PermissionDeniedError, 403, "api_key_invalid"),
    (groq.NotFoundError, 404, "model_not_found"),
    (groq.BadRequestError, 400, "groq_error"),
    (TypeError, None, None),
])
def test_permanent_and_programming_errors_do_not_fallback(providers, error_type, status, code):
    groq_chat, gemini_chat = providers
    groq_chat.side_effect = groq_error(error_type, status) if code else TypeError("Application error")
    with chat([]) as (complete, _):
        with pytest.raises(AnalysisServiceError if code else TypeError) as caught:
            complete("Return JSON.", {}, 100)
    if code:
        assert caught.value.code == code
    gemini_chat.assert_not_called()


def test_application_rejects_invalid_groq_claim_schema_without_fallback(providers):
    groq_chat, gemini_chat = providers
    groq_chat.return_value = groq_completion({"claims": "not an array"})
    result = TestClient(create_app()).post("/api/v1/analyze-text", json={"text": CLAIM, "input_lang": "en"})
    assert (result.status_code, result.json()["error"]["code"]) == (502, "invalid_response")
    gemini_chat.assert_not_called()


def test_gemini_key_missing_skips_fallback_gracefully(providers, monkeypatch):
    groq_chat, gemini_chat = providers
    monkeypatch.setenv("GEMINI_API_KEY", "")
    groq_chat.side_effect = groq_error(groq.RateLimitError, 429)
    with chat([]) as (complete, _):
        with pytest.raises(AnalysisServiceError, match="rate limit exceeded"):
            complete("Return JSON.", {}, 100)
    gemini_chat.assert_not_called()


@pytest.mark.parametrize(("fallback_status", "expected_code"), [
    (401, "gemini_auth_error"),
    (429, "rate_limited"),
    (503, "gemini_error"),
])
def test_both_providers_fail_without_credential_leaks(providers, fallback_status, expected_code, caplog):
    groq_chat, gemini_chat = providers
    groq_chat.side_effect = groq_error(groq.InternalServerError)
    gemini_chat.side_effect = gemini_api_error(fallback_status, f"{GEMINI_KEY} {GROQ_KEY}")
    result = TestClient(create_app()).post("/api/v1/analyze-text", json={"text": CLAIM, "input_lang": "en"})
    assert result.status_code == 503
    assert result.json()["error"]["code"] == "llm_fallback_failed"
    operation = result.json()["provider_operations"][0]
    assert operation["error_code"] == expected_code
    assert operation["fallback_occurred"] is True
    assert operation["primary_failure_category"] == "temporary_service"
    gemini_chat.assert_called_once()
    for secret in (GROQ_KEY, GEMINI_KEY):
        assert secret not in result.text
        assert secret not in caplog.text


def test_malformed_gemini_json_and_truncated_finish_rejected(providers):
    groq_chat, gemini_chat = providers
    groq_chat.side_effect = [groq_error(groq.RateLimitError, 429), groq_error(groq.RateLimitError, 429)]
    gemini_chat.side_effect = [
        gemini_completion({}, raw_text="{bad json"),
        gemini_completion({"ok": True}, finish_reason="MAX_TOKENS"),
    ]
    operations = []
    with chat(operations) as (complete, _):
        with pytest.raises(AnalysisServiceError) as bad_json:
            complete("Return JSON.", {}, 100)
        with pytest.raises(AnalysisServiceError) as truncated:
            complete("Return JSON.", {}, 100)
    assert bad_json.value.code == "llm_fallback_failed"
    assert operations[0].error_code == "invalid_response"
    assert truncated.value.code == "llm_fallback_failed"
    assert operations[1].error_code == "invalid_response"


def test_non_free_tier_gemini_model_is_rejected(providers, monkeypatch):
    groq_chat, gemini_chat = providers
    monkeypatch.setenv("GEMINI_MODEL", "gemini-2.5-pro")
    groq_chat.side_effect = groq_error(groq.RateLimitError, 429)
    operations = []
    with chat(operations) as (complete, _):
        with pytest.raises(AnalysisServiceError, match="Free Tier"):
            complete("Return JSON.", {}, 100)
    assert operations[0].error_code == "gemini_invalid_model"
    gemini_chat.assert_not_called()


@pytest.mark.parametrize(("input_lang", "output_lang", "text"), [
    ("en", "en", CLAIM),
    ("ta", "ta", "சந்திரயான்-3 நிலவில் தரையிறங்கியது."),
    ("hi", "hi", "चंद्रयान-3 चंद्रमा पर उतरा।"),
    ("tanglish", "en", "Chandrayaan-3 Moon la land aachu."),
])
def test_analysis_response_schema_on_gemini_fallback(providers, monkeypatch, input_lang, output_lang, text):
    groq_chat, gemini_chat = providers
    groq_chat.side_effect = groq_error(groq.RateLimitError, 429)
    source = EvidenceSource(
        title="Mission record", url="https://en.wikipedia.org/wiki/Chandrayaan-3",
        domain="en.wikipedia.org", retrieved_at=datetime.now(timezone.utc), attribution="Fixture",
    )
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([Candidate(source, (CLAIM,), "secondary")], []))
    replies = []
    analyzed = text
    expected_operations = ["claim_extraction", "evidence_assessment"]
    if input_lang == "tanglish":
        analyzed = CLAIM
        expected_operations.insert(0, "tanglish_normalization")
        replies.append(gemini_completion({
            "detected_language": "tanglish", "normalized_text": CLAIM, "confidence": 0.9, "needs_clarification": False,
        }))
    replies.extend([
        gemini_completion({"claims": [{"text": analyzed}]}),
        gemini_completion({"items": [{
            "id": "1.1", "passage": 0, "relationship": "supports", "source_role": "secondary",
            "directness": "strong", "quote": CLAIM, "explanation": "The cited record supports the claim.",
        }]}),
    ])
    gemini_chat.side_effect = replies
    result = TestClient(create_app()).post("/api/v1/analyze-text", json={
        "text": text, "input_lang": input_lang, "output_lang": output_lang,
    })
    assert result.status_code == 200, result.text
    data = result.json()
    assert data["language"] == output_lang
    assert data["provider_used"] == "gemini" and data["model_used"] == GEMINI_MODEL
    assert data["claims"][0]["text"] == analyzed and data["claims"][0]["verdict"] == "supported"
    assert [row["operation"] for row in data["provider_operations"]] == expected_operations
    assert all(row["fallback_occurred"] for row in data["provider_operations"])
    assert groq_chat.call_count == len(expected_operations)
    assert gemini_chat.call_count == len(expected_operations)
    if input_lang == "tanglish":
        assert data["tanglish"]["original_text"] == text


def test_failed_evidence_fallback_preserves_partial_result(providers, monkeypatch):
    groq_chat, gemini_chat = providers
    groq_chat.side_effect = [groq_completion({"claims": [{"text": CLAIM}]}), groq_error(groq.InternalServerError)]
    source = EvidenceSource(
        title="Mission record", url="https://en.wikipedia.org/wiki/Chandrayaan-3",
        domain="en.wikipedia.org", retrieved_at=datetime.now(timezone.utc), attribution="Fixture",
    )
    monkeypatch.setattr("src.services.evidence_analysis.retrieve", lambda *_: ([Candidate(source, (CLAIM,), "secondary")], []))
    gemini_chat.side_effect = gemini_api_error(503)
    result = TestClient(create_app()).post("/api/v1/analyze-text", json={"text": CLAIM, "input_lang": "en"})
    assert result.status_code == 200
    data = result.json()
    assert data["evidence_report"]["status"] == "partial"
    assert data["claims"][0]["verdict"] == "unverified"
    assert data["provider_operations"][1]["error_code"] == "gemini_error"


def test_ai_detection_reports_gemini_fallback_model(providers):
    groq_chat, gemini_chat = providers
    groq_chat.side_effect = groq_error(groq.InternalServerError)
    gemini_chat.return_value = gemini_completion({
        "verdict": "uncertain", "confidence": 0.2, "ai_probability": 0.5,
        "explanation": "The reported signals are mixed.",
    })
    result = TestClient(create_app()).post("/api/v1/detect-ai", json={
        "text": "This text contains enough words to pass the short input check and exercise the AI assessment request.",
    })
    assert result.status_code == 200
    assert result.json()["model_used"] == GEMINI_MODEL
    assert result.json()["provider_operations"][0]["operation"] == "ai_detection"
    assert result.json()["provider_operations"][0]["provider_used"] == "gemini"


def test_clasp_pinned_groq_cannot_fallback(providers):
    groq_chat, gemini_chat = providers
    groq_chat.side_effect = groq_error(groq.InternalServerError)
    result = TestClient(create_app()).post("/api/v1/clasp/evaluate", json={
        "claim": CLAIM, "input_lang": "en", "pinned_provider": "groq", "include_evidence": False,
    })
    assert result.status_code == 503
    assert result.json()["provider_operations"][0]["operation"] == "clasp_original_assessment"
    gemini_chat.assert_not_called()


def test_interactive_clasp_retries_groq_on_the_next_operation(providers):
    groq_chat, gemini_chat = providers
    groq_chat.side_effect = [
        groq_error(groq.RateLimitError, 429), groq_completion({"variants": []}),
    ]
    gemini_chat.return_value = gemini_completion({"status": "checkable", "proposition": {
        "subject": "Chandrayaan-3", "predicate": "landed", "negation": "affirmative",
    }})
    report = clasp_service.evaluate_clasp(ClaspRequest(claim=CLAIM, input_lang="en", include_evidence=False, perturbations=[]))
    assert report.original.proposition.subject == "Chandrayaan-3"
    assert [operation.provider_used for operation in report.provider_operations] == ["gemini", "groq"]
    assert groq_chat.call_count == 2


def test_clasp_pinned_gemini_cannot_use_groq(providers):
    groq_chat, gemini_chat = providers
    gemini_chat.side_effect = [
        gemini_completion({"status": "checkable", "proposition": {
            "subject": "Chandrayaan-3", "predicate": "landed", "negation": "affirmative",
        }}),
        gemini_completion({"variants": []}),
    ]
    result = TestClient(create_app()).post("/api/v1/clasp/evaluate", json={
        "claim": CLAIM, "input_lang": "en", "pinned_provider": "gemini",
        "include_evidence": False, "perturbations": [],
    })
    assert result.status_code == 200, result.text
    report = result.json()
    assert report["pinned_provider"] == "gemini"
    assert report["model"] == GEMINI_MODEL
    assert [row["operation"] for row in report["provider_operations"]] == [
        "clasp_original_assessment", "clasp_variant_generation",
    ]
    assert all(row["provider_used"] == "gemini" and not row["fallback_occurred"] for row in report["provider_operations"])
    groq_chat.assert_not_called()


def test_benchmark_baseline_uses_the_same_pinned_provider(monkeypatch):
    analyze = Mock()
    monkeypatch.setattr("clasp_benchmark.analyze_text", analyze)
    analyze_baseline(ClaspRequest(claim=CLAIM, input_lang="en", pinned_provider="gemini"))
    analyze.assert_called_once_with(CLAIM, output_lang="en", input_lang="en", pinned_provider="gemini")
