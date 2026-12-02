"""Route VERITAS text analysis and report the configured providers."""
from __future__ import annotations
import os

from src.services.analysis_schemas import (
    ClaimAnalysisResult as AnalysisResult,
    LLMProvider,
    load_env_fallback,
)
from src.services.lang_utils import InputLanguage, detect_language, validate_output_language
from src.services.evidence_retrieval import provider_configuration
from src.services.gemini_service import GeminiConfig
from src.services.groq_service import GROQ_DEFAULT_MODEL


def _groq_configured() -> bool:
    load_env_fallback()
    return bool(os.environ.get("GROQ_API_KEY", "").strip())


def analyze_text(
    text: str, output_lang: str | None = None, *, input_lang: InputLanguage = "auto",
    pinned_provider: LLMProvider | None = None,
) -> tuple[AnalysisResult, str]:
    """Return the analysis and a summary of the providers that completed its operations."""
    effective_lang = validate_output_language(output_lang)
    if not output_lang:
        effective_lang = detect_language(text)
        effective_lang = effective_lang if effective_lang in ("en", "ta", "hi") else "en"

    from src.services.groq_service import analyze_news_text as groq_analyze
    routing = {"pinned_provider": pinned_provider} if pinned_provider else {}
    result = groq_analyze(text, output_lang=effective_lang, input_lang=input_lang, **routing)
    used = {operation.provider_used for operation in result.provider_operations if operation.error_code is None}
    provider = "mixed" if len(used) > 1 else next(iter(used), pinned_provider or "groq")
    return result, provider


def provider_status() -> dict:
    """Return a summary of provider configuration for /ready endpoint."""
    groq_ok = _groq_configured()
    groq_model = ""
    if groq_ok:
        groq_model = os.environ.get("GROQ_MODEL", "").strip() or GROQ_DEFAULT_MODEL

    gemini = GeminiConfig.from_env()
    evidence_provider, _ = provider_configuration()
    return {
        "primary_provider": "groq",
        "groq_configured": groq_ok,
        "groq_model": groq_model,
        "gemini_configured": gemini.configured,
        "gemini_model": gemini.model_id if gemini.configured else "",
        "llm_fallback_enabled": gemini.fallback_enabled,
        "audio_provider": "groq",
        "supported_languages": ["en", "ta", "hi"],
        "supported_input_languages": ["en", "ta", "hi", "tanglish"],
        "evidence_provider": evidence_provider,
    }
