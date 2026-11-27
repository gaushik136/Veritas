"""Groq-based news analysis service for VERITAS.

Provides the same interface as gemini_service.analyze_news_text but uses
the official Groq Python SDK with the configured model (default: qwen/qwen3.8-27b).

Supports multilingual output: English (en), Tamil (ta), Hindi (hi).
"""
from __future__ import annotations
import json
import os
import re
import time
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field

from src.services.lang_utils import detect_language, language_instruction

# Re-use the same Pydantic models as gemini_service for schema compatibility
from src.services.gemini_service import (
    Claim,
    Source,
    GeminiAnalysisResult as AnalysisResult,
    GeminiServiceError as AnalysisServiceError,
    _load_env_fallback,
    _sanitize_text,
    _validate_sources,
)


GROQ_DEFAULT_MODEL = "qwen/qwen3.8-27b"


def _get_groq_credentials() -> tuple[str, str]:
    """Return (api_key, model). Raise AnalysisServiceError if key missing."""
    _load_env_fallback()
    key = os.environ.get("GROQ_API_KEY", "").strip()
    if not key:
        raise AnalysisServiceError(
            "api_key_missing",
            "Groq API key not configured. Set GROQ_API_KEY in backend/.env.",
            503,
        )
    model = os.environ.get("GROQ_MODEL", GROQ_DEFAULT_MODEL).strip() or GROQ_DEFAULT_MODEL
    return key, model


def _build_system_prompt(output_lang: str) -> str:
    lang_note = language_instruction(output_lang)
    return f"""You are a senior investigative fact-checker and intelligence analyst.
Analyse the provided news text carefully for factual veracity, misinformation and fabricated claims.

{lang_note}

Return ONLY a valid JSON object with this exact structure (no markdown, no text outside JSON):
{{
  "claims": [
    {{
      "text": "Exact claim as stated in the article (preserve original language)",
      "verdict": "refuted",
      "confidence": 0.95,
      "explanation": "Clear explanation of the verdict",
      "why_fake": "Why this claim is false or misleading. Write 'N/A: Verified factual' if supported.",
      "evidence": "Specific counter-evidence, official statements or scientific consensus."
    }}
  ],
  "sources": [
    {{
      "title": "Authoritative publication name (e.g. Reuters, WHO, AP News, Snopes)",
      "url": "https://www.reputable-source.org/article",
      "relevance": "Specific evidence this source provides"
    }}
  ],
  "summary": "2-4 sentence executive analysis of the content.",
  "credibility_score": 0.05,
  "language": "en"
}}

Rules:
1. Extract 2-5 distinct verifiable claims.
2. verdict must be exactly: "supported", "refuted" or "unverified".
3. credibility_score: 0.0 (total hoax) to 1.0 (fully verified).
4. Source URLs must start with http:// or https:// and have a real domain.
5. Never fabricate source URLs. Only cite well-known institutions.
6. Return strictly valid JSON only."""


def analyze_news_text(text: str, output_lang: str = "en") -> AnalysisResult:
    """Analyse news text using Groq and return structured AnalysisResult.

    Args:
        text: Raw news article or claim text (max 10,000 chars).
        output_lang: ISO 639-1 code for user-facing output language ('en','ta','hi').

    Returns:
        AnalysisResult with the same schema as gemini_service.

    Raises:
        AnalysisServiceError on authentication, rate-limit, network or parse failure.
    """
    start = time.time()
    api_key, model = _get_groq_credentials()
    sanitized = _sanitize_text(text)
    if not sanitized:
        raise AnalysisServiceError("invalid_text", "Text cannot be empty.", 422)

    detected_lang = detect_language(sanitized)
    if output_lang not in ("en", "ta", "hi"):
        output_lang = detected_lang

    system_prompt = _build_system_prompt(output_lang)
    user_message = (
        f"Fact-check this news text. Break down each claim with why it is true or fake, "
        f"concrete evidence, and reference sources:\n\n{sanitized}"
    )

    try:
        import groq
    except ImportError:
        raise AnalysisServiceError(
            "groq_sdk_missing",
            "The groq Python package is not installed. Run: pip install groq",
            503,
        )

    try:
        client = groq.Groq(api_key=api_key)
    except Exception as exc:
        raise AnalysisServiceError(
            "groq_init_error",
            f"Failed to initialise Groq client: {str(exc)[:100]}",
            503,
        )

    try:
        response = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_message},
            ],
            temperature=0.1,
            max_tokens=4096,
            # Request JSON output — Qwen supports this via response_format
            response_format={"type": "json_object"},
        )
    except Exception as exc:
        exc_type = type(exc).__name__
        exc_str = str(exc)

        if "AuthenticationError" in exc_type or "401" in exc_str:
            raise AnalysisServiceError(
                "api_key_invalid",
                "Groq API key is invalid or unauthorised.",
                503,
            )
        if "RateLimitError" in exc_type or "429" in exc_str:
            raise AnalysisServiceError(
                "rate_limited",
                "Groq API rate limit exceeded. Please try again shortly.",
                429,
            )
        if "APITimeoutError" in exc_type or "timeout" in exc_str.lower():
            raise AnalysisServiceError(
                "groq_network_error",
                "Groq API request timed out.",
                504,
            )
        if "NotFoundError" in exc_type or "404" in exc_str:
            raise AnalysisServiceError(
                "model_not_found",
                f"Groq model '{model}' not found or not accessible on this account.",
                503,
            )
        raise AnalysisServiceError(
            "groq_error",
            f"Groq API error ({exc_type}): {exc_str[:150]}",
            503,
        )

    elapsed_ms = int((time.time() - start) * 1000)

    # Extract text from response
    try:
        raw_text = response.choices[0].message.content or ""
        # Strip any accidental markdown fences
        raw_text = re.sub(r"^```(?:json)?\s*", "", raw_text.strip())
        raw_text = re.sub(r"\s*```$", "", raw_text)
        data: dict[str, Any] = json.loads(raw_text)
    except Exception as exc:
        raise AnalysisServiceError(
            "invalid_response",
            f"Failed to parse structured JSON from Groq: {str(exc)[:120]}",
            502,
        )

    # Token usage
    tokens_used = 0
    try:
        usage = response.usage
        if usage:
            tokens_used = (usage.total_tokens or 0)
    except Exception:
        pass

    # Validate & normalize claims
    raw_claims: list[dict] = data.get("claims", [])
    claims_list: list[Claim] = []
    if isinstance(raw_claims, list):
        for c in raw_claims[:10]:
            if not isinstance(c, dict) or "text" not in c:
                continue
            verdict = str(c.get("verdict", "unverified")).lower().strip()
            if verdict not in ("supported", "refuted", "unverified"):
                verdict = "unverified"
            conf = float(c.get("confidence", 0.75))
            conf = max(0.0, min(1.0, conf))
            claims_list.append(Claim(
                text=str(c.get("text", "")).strip(),
                verdict=verdict,
                confidence=conf,
                explanation=str(c.get("explanation", "")).strip(),
                why_fake=str(c.get("why_fake", "")).strip(),
                evidence=str(c.get("evidence", "")).strip(),
            ))

    # Validate sources
    raw_sources = data.get("sources", [])
    valid_sources = _validate_sources(raw_sources) if isinstance(raw_sources, list) else []

    # Credibility score
    try:
        cred = float(data.get("credibility_score", 0.5))
        cred = max(0.0, min(1.0, cred))
    except Exception:
        cred = 0.5

    return AnalysisResult(
        claims=claims_list,
        sources=[Source(**s) for s in valid_sources[:10]],
        summary=str(data.get("summary", "")).strip()[:1500],
        credibility_score=cred,
        language=output_lang,
        model_used=model,
        tokens_used=tokens_used,
        analysis_time_ms=elapsed_ms,
    )
