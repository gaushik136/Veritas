from io import BytesIO
from types import SimpleNamespace
from unittest.mock import patch
import wave

import groq
import httpx
import pytest
from fastapi.testclient import TestClient

from main import app
from src.services import audio_transcription


client = TestClient(app)


def wav_audio(seconds=0.5):
    buffer = BytesIO()
    with wave.open(buffer, "wb") as output:
        output.setparams((1, 2, 8000, 0, "NONE", "not compressed"))
        output.writeframes(b"\x00\x00" * int(8000 * seconds))
    return buffer.getvalue()


def upload(data, audio_format="wav", language="en", **headers):
    return client.post(
        "/api/v1/transcribe-audio",
        params={"format": audio_format, "language": language},
        headers={"content-type": "application/octet-stream", **headers},
        content=data,
    )


@pytest.mark.parametrize(
    ("language", "transcript"),
    [("en", "English speech."), ("ta", "தமிழ் உரை."), ("hi", "हिन्दी पाठ।")],
)
def test_transcribe_uses_whisper_and_preserves_requested_language(monkeypatch, language, transcript):
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    with patch("groq.Groq") as groq_client:
        transcriptions = groq_client.return_value.__enter__.return_value.audio.transcriptions
        transcriptions.create.return_value = SimpleNamespace(text=f"  {transcript}  ")
        response = upload(wav_audio(), language=language)

    assert response.status_code == 200
    data = response.json()
    assert data["provider_operations"] == [{
        "operation": "audio_transcription", "provider_used": "groq", "model_used": "whisper-large-v3",
        "fallback_occurred": False, "primary_failure_category": None, "error_code": None,
    }]
    assert data["transcript"] == transcript
    assert data["language"] == language
    assert data["duration_seconds"] == 0.5
    kwargs = transcriptions.create.call_args.kwargs
    assert kwargs["model"] == "whisper-large-v3"
    assert kwargs["language"] == language
    filename, normalized, content_type = kwargs["file"]
    assert (filename, content_type) == ("audio.wav", "audio/wav")
    with wave.open(BytesIO(normalized), "rb") as audio:
        assert (audio.getnchannels(), audio.getframerate(), audio.getnframes()) == (1, 16000, 8000)


@pytest.mark.parametrize(
    ("data", "audio_format", "language", "status", "code"),
    [
        (b"", "wav", "en", 422, "invalid_audio"),
        (b"not audio", "wav", "en", 422, "invalid_audio"),
        (wav_audio(), "mp3", "en", 422, "invalid_audio"),
        (wav_audio(), "pdf", "en", 415, "unsupported_audio"),
        (wav_audio(), "wav", "es", 422, "unsupported_language"),
        (wav_audio(0.1), "wav", "en", 422, "audio_too_short"),
    ],
)
def test_invalid_audio_is_rejected_before_provider(data, audio_format, language, status, code):
    with patch("groq.Groq") as groq_client:
        response = upload(data, audio_format, language)
    assert response.status_code == status
    assert response.json()["error"]["code"] == code
    groq_client.assert_not_called()


def test_stream_and_duration_limits(monkeypatch):
    monkeypatch.setattr(audio_transcription, "MAX_AUDIO_SECONDS", 1)
    with patch("groq.Groq") as groq_client:
        too_long = upload(wav_audio(1.25))
        too_large = upload(wav_audio(), **{"content-length": str(audio_transcription.MAX_AUDIO_BYTES + 1)})
    assert too_long.status_code == 422
    assert too_long.json()["error"]["code"] == "audio_too_long"
    assert too_large.status_code == 413
    groq_client.assert_not_called()


def test_transcription_rate_limit(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    monkeypatch.setenv("GEMINI_API_KEY", "gemini-fixture-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.1-flash-lite")
    monkeypatch.setenv("LLM_FALLBACK_ENABLED", "true")
    upstream = httpx.Response(429, request=httpx.Request("POST", "https://example.test"))
    with patch("groq.Groq") as groq_client, patch("google.genai.Client") as gemini_client:
        transcriptions = groq_client.return_value.__enter__.return_value.audio.transcriptions
        transcriptions.create.side_effect = groq.RateLimitError("limit", response=upstream, body=None)
        response = upload(wav_audio())
    assert response.status_code == 429
    assert response.json()["error"]["code"] == "transcription_rate_limited"
    assert response.json()["provider_operations"][0]["fallback_occurred"] is False
    gemini_client.assert_not_called()


def test_transcription_without_a_key(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "")
    response = upload(wav_audio())
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "transcription_unavailable"
