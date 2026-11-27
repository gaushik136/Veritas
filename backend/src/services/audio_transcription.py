"""Validate audio locally and transcribe speech through Groq Whisper."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
import os
import wave

from src.services.analysis_schemas import AnalysisServiceError, load_env_fallback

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
        raise AnalysisServiceError("transcription_rate_limited", "Transcription is rate limited. Wait a moment and try again.", 429) from exc
    except groq.APITimeoutError as exc:
        raise AnalysisServiceError("transcription_timeout", "Transcription timed out. Please try again.", 504) from exc
    except (groq.AuthenticationError, groq.PermissionDeniedError, groq.NotFoundError) as exc:
        raise AnalysisServiceError("transcription_unavailable", "The transcription service is unavailable for this server.", 503) from exc
    except groq.APIError as exc:
        raise AnalysisServiceError("transcription_failed", "Transcription could not be completed. Please try again.", 502) from exc

    transcript = (result.text or "").strip()
    if not transcript:
        raise AnalysisServiceError("no_speech", "No speech was transcribed. Try a recording with clearer speech.", 422)
    return AudioTranscript(transcript=transcript, language=language, duration_seconds=duration)
