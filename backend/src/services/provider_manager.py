"""Provider manager for VERITAS LLM analysis.

Selects the primary provider (Groq or Gemini) based on environment config,
runs analysis, and falls back to Gemini on eligible Groq failures.

Provider selection:
  - If GROQ_API_KEY is set and LLM_PROVIDER != "gemini" → Groq is primary.
  - If LLM_PROVIDER == "gemini" → Gemini is always used.
  - If Groq fails with a temporary error → fall back to Gemini.
  - If Groq fails with auth or model-not-found → do NOT fall back (surface error).

Does NOT touch:
  - Gemini Vision OCR (image_ocr.py)
  - Gemini AI-origin detection (ai_detection_service.py)
  - ML inference engine (engine.py)
"""
from __future__ import annotations
import os
from pathlib import Path

from src.services.gemini_service import (
    GeminiAnalysisResult as AnalysisResult,
    GeminiServiceError as AnalysisServiceError,
    analyze_news_text as gemini_analyze,
    _load_env_fallback,
)
from src.services.lang_utils import detect_language, validate_output_language


# Errors that should NOT trigger fallback — user must fix their config
_NO_FALLBACK_CODES = frozenset({
    "api_key_invalid",
    "api_key_missing",
    "model_not_found",
    "groq_sdk_missing",
    "invalid_text",
    "text_too_long",
})

# Errors that are eligible for Gemini fallback (transient Groq failures)
_FALLBACK_ELIGIBLE_CODES = frozenset({
    "rate_limited",
    "groq_network_error",
    "groq_error",
    "invalid_response",
    "groq_init_error",
})


def _groq_configured() -> bool:
    _load_env_fallback()
    return bool(os.environ.get("GROQ_API_KEY", "").strip())


def _gemini_configured() -> bool:
    _load_env_fallback()
    return bool(
        os.environ.get("LLM_API_KEY", "").strip()
        or os.environ.get("GEMINI_API_KEY", "").strip()
    )


def _preferred_provider() -> str:
    """Return 'groq' or 'gemini' based on env config."""
    _load_env_fallback()
    explicit = os.environ.get("LLM_PROVIDER", "").strip().lower()
    if explicit == "gemini":
        return "gemini"
    if _groq_configured():
        return "groq"
    return "gemini"


def analyze_text(text: str, output_lang: str | None = None) -> tuple[AnalysisResult, str]:
    """Analyse news text using the configured provider.

    Args:
        text: Raw text to analyse.
        output_lang: Optional ISO 639-1 output language ('en', 'ta', 'hi').
                     Auto-detected from text if not supplied.

    Returns:
        Tuple of (AnalysisResult, provider_name) where provider_name is
        'groq' or 'gemini'.

    Raises:
        AnalysisServiceError when both providers fail or on non-retriable errors.
    """
    # Resolve output language
    effective_lang = validate_output_language(output_lang)
    if not output_lang:
        effective_lang = detect_language(text)
        effective_lang = effective_lang if effective_lang in ("en", "ta", "hi") else "en"

    provider = _preferred_provider()

    if provider == "groq":
        try:
            from src.services.groq_service import analyze_news_text as groq_analyze
            result = groq_analyze(text, output_lang=effective_lang)
            return result, "groq"
        except AnalysisServiceError as exc:
            if exc.code in _NO_FALLBACK_CODES:
                raise  # Surface auth/config errors immediately
            # Transient Groq failure → try Gemini
            if _gemini_configured():
                result = gemini_analyze(text)
                # Patch language to match request
                result = result.model_copy(update={"language": effective_lang})
                return result, "gemini (fallback)"
            # Neither provider available
            raise AnalysisServiceError(
                "analysis_unavailable",
                f"Primary provider (Groq) failed: {str(exc)[:100]}. "
                "Gemini fallback is also not configured.",
                503,
            )
    else:
        # Explicit Gemini or no Groq key
        result = gemini_analyze(text)
        result = result.model_copy(update={"language": effective_lang})
        return result, "gemini"


def provider_status() -> dict:
    """Return a summary of provider configuration for /ready endpoint."""
    groq_ok = _groq_configured()
    gemini_ok = _gemini_configured()
    preferred = _preferred_provider()

    groq_model = ""
    if groq_ok:
        _load_env_fallback()
        groq_model = os.environ.get("GROQ_MODEL", "qwen/qwen3.8-27b").strip()

    return {
        "primary_provider": preferred,
        "groq_configured": groq_ok,
        "groq_model": groq_model,
        "gemini_configured": gemini_ok,
        "supported_languages": ["en", "ta", "hi"],
    }
