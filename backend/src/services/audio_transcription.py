"""Validate audio locally and transcribe speech through Groq Whisper."""

from __future__ import annotations

from dataclasses import dataclass, field
from io import BytesIO
import os
import wave

from src.services.analysis_schemas import AnalysisServiceError, ProviderOperation, load_env_fallback

MAX_AUDIO_BYTES = 20 * 1024 * 1024
MAX_AUDIO_SECONDS = 5 * 60
MIN_AUDIO_SECONDS = 0.25
TRANSCRIPTION_MODEL = "whisper-large-v3"
TRANSCRIPTION_LANGUAGES = frozenset({"en", "ta", "hi"})
AUDIO_FORMATS = {
    "wav": "wav",
    "mp3": "mp3",
    "m4a": "mov",
    "ogg": "ogg",
    "webm": "matroska",
}
SAMPLE_RATE = 16_000
BYTES_PER_SAMPLE = 2


@dataclass(frozen=True)
class AudioTranscript:
    transcript: str
    language: str
    duration_seconds: float
    provider_operations: list[ProviderOperation] = field(default_factory=list)


def _reject_external_resource(*_args):
    raise OSError("External media resources are disabled.")


def _normalize_audio(data: bytes, audio_format: str) -> tuple[bytes, float]:
    try:
        import av
    except ImportError as exc:
        raise AnalysisServiceError(
            "audio_decoder_unavailable", "Audio processing is unavailable on this server.", 503
        ) from exc

    normalized = BytesIO()
    total_samples = 0
    try:
        with (
            av.open(BytesIO(data), format=AUDIO_FORMATS[audio_format], io_open=_reject_external_resource) as media,
            wave.open(normalized, "wb") as output,
        ):
            if not media.streams.audio:
                raise AnalysisServiceError("invalid_audio", "The file does not contain an audio track.", 422)
            audio_stream = media.streams.audio[0]
            if audio_stream.duration is not None and audio_stream.time_base:
                if audio_stream.duration * audio_stream.time_base > MAX_AUDIO_SECONDS + 1:
                    raise AnalysisServiceError("audio_too_long", "Audio must be five minutes or shorter.", 422)

            output.setparams((1, BYTES_PER_SAMPLE, SAMPLE_RATE, 0, "NONE", "not compressed"))
            resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)

            def write_frames(frames) -> None:
                nonlocal total_samples
                for frame in frames:
                    total_samples += frame.samples
                    if total_samples > MAX_AUDIO_SECONDS * SAMPLE_RATE:
                        raise AnalysisServiceError("audio_too_long", "Audio must be five minutes or shorter.", 422)
                    output.writeframesraw(bytes(frame.planes[0])[:frame.samples * BYTES_PER_SAMPLE])

            for frame in media.decode(audio_stream):
                write_frames(resampler.resample(frame))
            write_frames(resampler.resample(None))
    except (av.FFmpegError, ValueError, OverflowError, OSError, wave.Error) as exc:
        raise AnalysisServiceError("invalid_audio", "The audio could not be decoded in the supplied format.", 422) from exc

    duration = total_samples / SAMPLE_RATE
    if duration < MIN_AUDIO_SECONDS:
        raise AnalysisServiceError("audio_too_short", "Audio must be at least a quarter of a second long.", 422)
    return normalized.getvalue(), round(duration, 3)


def transcribe_audio(data: bytes, audio_format: str, language: str) -> AudioTranscript:
    if audio_format not in AUDIO_FORMATS:
        raise AnalysisServiceError("unsupported_audio", "Use WAV, MP3, M4A, OGG or WebM audio.", 415)
    if language not in TRANSCRIPTION_LANGUAGES:
        raise AnalysisServiceError("unsupported_language", "Choose English, Tamil or Hindi.", 422)
    if not data:
        raise AnalysisServiceError("invalid_audio", "The audio file is empty.", 422)
    if len(data) > MAX_AUDIO_BYTES:
        raise AnalysisServiceError("audio_too_large", "Audio must be 20 MiB or smaller.", 413)

    audio, duration = _normalize_audio(data, audio_format)
    load_env_fallback()
    api_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key:
        raise AnalysisServiceError("transcription_unavailable", "Audio transcription is not configured on this server.", 503)

    import groq

    operation = ProviderOperation(
        operation="audio_transcription", provider_used="groq", model_used=TRANSCRIPTION_MODEL,
    )

    def upstream_error(code, message, status, category):
        operation.error_code = code
        operation.primary_failure_category = category
        error = AnalysisServiceError(code, message, status)
        error.provider_operations = [operation]
        return error

    try:
        with groq.Groq(api_key=api_key, timeout=60, max_retries=0) as client:
            result = client.audio.transcriptions.create(
                file=("audio.wav", audio, "audio/wav"),
                model=TRANSCRIPTION_MODEL,
                language=language,
                response_format="json",
                temperature=0,
            )
    except groq.RateLimitError as exc:
        raise upstream_error("transcription_rate_limited", "Groq transcription is rate limited. Wait a moment and try again.", 429, "rate_limited") from exc
    except groq.APITimeoutError as exc:
        raise upstream_error("transcription_timeout", "Groq transcription timed out. Please try again.", 504, "timeout") from exc
    except (groq.AuthenticationError, groq.PermissionDeniedError) as exc:
        raise upstream_error("transcription_unavailable", "Groq rejected the transcription credentials or permissions.", 503, "authentication") from exc
    except groq.NotFoundError as exc:
        raise upstream_error("transcription_unavailable", "The configured Groq transcription model is unavailable.", 503, "model_not_found") from exc
    except groq.APIConnectionError as exc:
        raise upstream_error("transcription_failed", "VERITAS could not reach Groq transcription.", 502, "connection") from exc
    except groq.APIError as exc:
        raise upstream_error("transcription_failed", "Groq transcription could not be completed. Please try again.", 502, "upstream_error") from exc

    transcript = (result.text or "").strip()
    if not transcript:
        error = AnalysisServiceError("no_speech", "No speech was transcribed. Try a recording with clearer speech.", 422)
        error.provider_operations = [operation]
        raise error
    return AudioTranscript(transcript=transcript, language=language, duration_seconds=duration, provider_operations=[operation])
