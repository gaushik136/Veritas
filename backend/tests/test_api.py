"""End-to-end API tests using TestClient."""
from io import BytesIO
import json
import pytest
import requests
from fastapi.testclient import TestClient
from unittest.mock import MagicMock
from PIL import Image

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from main import create_app
from src.inference.engine import InferenceEngine, PredictionResult
from src.services.ocr_service import OCRServiceResult


def make_mock_engine(loaded_tasks=None):
    engine = MagicMock(spec=InferenceEngine)
    engine.loaded_tasks = frozenset(loaded_tasks or [])
    return engine


def test_health():
    app = create_app()
    client = TestClient(app)
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_ready_no_models():
    engine = make_mock_engine([])
    app = create_app(lambda: engine)
    client = TestClient(app)
    r = client.get("/ready")
    assert r.status_code == 200
    assert r.json()["ml_tasks"] == []


def test_predict_model_unavailable():
    engine = make_mock_engine([])
    from src.inference.engine import InferenceInputError
    engine.predict.side_effect = InferenceInputError("model_unavailable", "Model not loaded.")
    app = create_app(lambda: engine)
    client = TestClient(app)
    r = client.post("/api/v1/predict", json={"task": "fever_claim", "text": "Test claim"})
    assert r.status_code in (422, 503)
    assert "error" in r.json()


def test_predict_unsupported_task():
    engine = make_mock_engine(["fever_claim"])
    app = create_app(lambda: engine)
    client = TestClient(app)
    r = client.post("/api/v1/predict", json={"task": "not_a_task", "text": "test"})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "unsupported_task"


def test_analyze_text_no_key(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "")
    app = create_app()
    client = TestClient(app)
    r = client.post("/api/v1/analyze-text", json={"text": "Test news article."})
    assert r.status_code == 503
    assert r.json()["error"]["code"] == "api_key_missing"


def test_analyze_text_too_long():
    app = create_app()
    client = TestClient(app)
    r = client.post("/api/v1/analyze-text", json={"text": "x" * 10_001})
    assert r.status_code == 413


def test_extract_url_invalid_scheme():
    app = create_app()
    client = TestClient(app)
    r = client.post("/api/v1/extract-url", json={"url": "file:///etc/passwd"})
    assert r.status_code in (422, 403)
    data = r.json()
    assert "error" in data


@pytest.mark.parametrize("body", ["{}", '{"url": ""}', "invalid JSON"])
def test_extract_url_invalid_request(body):
    response = TestClient(create_app()).post(
        "/api/v1/extract-url", content=body, headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_request"


def test_extract_url_request_too_large():
    response = TestClient(create_app()).post("/api/v1/extract-url", json={"url": "x" * (32 * 1024)})
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "request_too_large"


def test_extract_url_private_ip():
    app = create_app()
    client = TestClient(app)
    r = client.post("/api/v1/extract-url", json={"url": "http://192.168.1.1/"})
    assert r.status_code in (422, 403)
    assert "error" in r.json()


def test_extract_url_localhost_blocked():
    app = create_app()
    client = TestClient(app)
    r = client.post("/api/v1/extract-url", json={"url": "http://127.0.0.1:8000/health"})
    assert r.status_code in (403, 422)


def test_extract_url_returns_article_text_and_native_language(monkeypatch):
    url = "https://news.example.com/space"
    paragraph = "சந்திரயான்-3 நிலவில் தரையிறங்கியது. விண்கலம் நிலவின் தெற்குப் பகுதியில் ஆய்வுகளை மேற்கொண்டது."
    html = f"<html><title>Mission update</title><article><p>{paragraph}</p><p>{paragraph}</p></article></html>"
    upstream = MagicMock(status_code=200, encoding="ISO-8859-1", headers={"content-type": "text/html"})
    upstream.iter_content.return_value = [html.encode("utf-8")]
    session = MagicMock()
    session.get.return_value = upstream
    monkeypatch.setattr("src.input_processing.url_extractor._is_private_ip", lambda hostname: hostname != "news.example.com")
    monkeypatch.setattr("requests.Session", lambda: session)

    response = TestClient(create_app()).post("/api/v1/extract-url", json={"url": url})

    assert response.status_code == 200
    assert response.json()["extraction_status"] == "success"
    assert response.json()["extracted_text"] == f"{paragraph}\n\n{paragraph}"
    assert response.json()["detected_language"] == "ta"
    assert session.get.call_args.args[0] == url
    upstream.close.assert_called_once()
    session.close.assert_called_once()


def test_extract_url_reports_truncated_article(monkeypatch):
    url = "https://news.example.com/space"
    paragraph = "The space agency published a new mission update. " * 500
    html = f"<html><article><p>{paragraph}</p></article></html>"
    upstream = MagicMock(status_code=200, headers={"content-type": "text/html"})
    upstream.iter_content.return_value = [html.encode()]
    monkeypatch.setattr("src.input_processing.url_extractor._is_private_ip", lambda _: False)
    monkeypatch.setattr("requests.Session", lambda: MagicMock(get=MagicMock(return_value=upstream)))

    response = TestClient(create_app()).post("/api/v1/extract-url", json={"url": url})

    assert response.status_code == 200
    assert response.json()["extracted_text"] == paragraph[:8000].rstrip()
    assert "8,000 characters" in response.json()["warnings"][0]


def test_extract_url_handles_stream_failure(monkeypatch):
    upstream = MagicMock(status_code=200, headers={"content-type": "text/html"})
    upstream.iter_content.side_effect = requests.exceptions.ChunkedEncodingError("Fixture transfer failure")
    session = MagicMock()
    session.get.return_value = upstream
    monkeypatch.setattr("src.input_processing.url_extractor._is_private_ip", lambda _: False)
    monkeypatch.setattr("requests.Session", lambda: session)

    response = TestClient(create_app()).post("/api/v1/extract-url", json={"url": "https://news.example.com/space"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "fetch_failed"
    upstream.close.assert_called_once()
    session.close.assert_called_once()


def test_extract_image_preserves_local_ocr_result(monkeypatch):
    sample = BytesIO()
    Image.new("RGB", (80, 80), "white").save(sample, format="PNG")
    text = "The space agency published a new mission update."
    ocr = MagicMock(return_value=OCRServiceResult(text=text, language="en", confidence=0.9))
    monkeypatch.setattr("src.input_processing.image_ocr.extract_text_from_image", ocr)

    response = TestClient(create_app()).post("/api/v1/extract-image", files={"file": ("news.png", sample.getvalue(), "image/png")})

    assert response.status_code == 200
    assert response.json()["extraction_status"] == "success"
    assert response.json()["extracted_text"] == text
    assert response.json()["ocr_engine"] == "tesseract"
    ocr.assert_called_once_with(sample.getvalue(), lang_hint=None)


def test_ai_detection_keeps_its_existing_groq_path(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "fixture-key")
    monkeypatch.setenv("GROQ_MODEL", "qwen/qwen3.8-27b")
    sdk = MagicMock()
    sdk.chat.completions.create.return_value.choices[0].message.content = json.dumps({
        "verdict": "likely_human", "ai_probability": 0.2, "confidence": 0.8, "explanation": "Fixture analysis.",
    })
    monkeypatch.setattr("groq.Groq", MagicMock(return_value=sdk))
    text = "The space agency published an update after it reviewed the data collected by the spacecraft last week."

    response = TestClient(create_app()).post("/api/v1/detect-ai", json={"text": text})

    assert response.status_code == 200
    assert response.json()["verdict"] == "likely_human"
    assert response.json()["model_used"] == "qwen/qwen3.8-27b"
    sdk.chat.completions.create.assert_called_once()


def test_ai_detection_surfaces_invalid_provider_output(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "fixture-key")
    sdk = MagicMock()
    sdk.chat.completions.create.return_value.choices[0].message.content = "[]"
    monkeypatch.setattr("groq.Groq", lambda **_: sdk)
    text = "The space agency published an update after it reviewed the data collected by the spacecraft last week."

    response = TestClient(create_app()).post("/api/v1/detect-ai", json={"text": text})

    assert response.status_code == 502
    assert response.json()["error"]["code"] == "invalid_response"
    sdk.close.assert_called_once()


@pytest.mark.parametrize(("path", "handler"), [
    ("analyze-text", "provider_analyze_text"),
    ("detect-ai", "detect_ai_content"),
])
def test_unexpected_provider_errors_omit_internal_details(monkeypatch, path, handler):
    monkeypatch.setattr(f"main.{handler}", MagicMock(side_effect=RuntimeError("internal fixture details")))

    response = TestClient(create_app()).post(f"/api/v1/{path}", json={"text": "Test input"})

    assert response.status_code == 500
    assert "internal fixture details" not in response.text


def test_predict_text_too_long():
    engine = make_mock_engine(["fever_claim"])
    app = create_app(lambda: engine)
    client = TestClient(app)
    r = client.post("/api/v1/predict", json={"task": "fever_claim", "text": "x" * 10_001})
    assert r.status_code == 413


def test_no_stack_trace_in_error(monkeypatch):
    """Errors must not expose implementation details."""
    monkeypatch.setenv("GROQ_API_KEY", "")
    app = create_app()
    client = TestClient(app)
    r = client.post("/api/v1/analyze-text", json={"text": "test"})
    if r.status_code >= 400:
        body = r.text
        assert "Traceback" not in body
        assert "File \"" not in body
        assert "/src/" not in body
