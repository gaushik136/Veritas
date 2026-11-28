"""Provider manager for VERITAS LLM analysis (Groq-only).

Runs news claim analysis via Groq (`qwen/qwen3.8-27b` by default) with
automatic language detection and multilingual output support (`en`, `ta`, `hi`).
"""
from __future__ import annotations
import os

from src.services.analysis_schemas import (
    ClaimAnalysisResult as AnalysisResult,
    AnalysisServiceError,
    load_env_fallback,
)
from src.services.lang_utils import InputLanguage, detect_language, validate_output_language
from src.services.evidence_retrieval import provider_configuration


def _groq_configured() -> bool:
    load_env_fallback()
    return bool(os.environ.get("GROQ_API_KEY", "").strip())


def analyze_text(
    text: str, output_lang: str | None = None, *, input_lang: InputLanguage = "auto",
) -> tuple[AnalysisResult, str]:
    """Analyse news text using Groq.

    Args:
        text: Raw text to analyse.
        output_lang: Optional ISO 639-1 output language ('en', 'ta', 'hi').
                     Auto-detected from text if not supplied.
        input_lang: Optional input language hint, including Tanglish.

    Returns:
        Tuple of (ClaimAnalysisResult, 'groq').

    Raises:
        AnalysisServiceError when Groq is unconfigured or fails.
    """
    effective_lang = validate_output_language(output_lang)
    if not output_lang:
        effective_lang = detect_language(text)
        effective_lang = effective_lang if effective_lang in ("en", "ta", "hi") else "en"

    from src.services.groq_service import analyze_news_text as groq_analyze
    result = groq_analyze(text, output_lang=effective_lang, input_lang=input_lang)
    return result, "groq"


def provider_status() -> dict:
    """Return a summary of provider configuration for /ready endpoint."""
    groq_ok = _groq_configured()
    groq_model = ""
    if groq_ok:
        load_env_fallback()
        groq_model = os.environ.get("GROQ_MODEL", "qwen/qwen3.8-27b").strip()

    evidence_provider, _ = provider_configuration()
    return {
        "primary_provider": "groq",
        "groq_configured": groq_ok,
        "groq_model": groq_model,
        "supported_languages": ["en", "ta", "hi"],
        "supported_input_languages": ["en", "ta", "hi", "tanglish"],
        "evidence_provider": evidence_provider,
    }
