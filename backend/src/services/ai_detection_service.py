"""AI-origin linguistic assessment via Groq (probabilistic, not definitive)."""
from __future__ import annotations
import math
import os
import time

from pydantic import BaseModel, Field

from src.services.analysis_schemas import (
    AnalysisServiceError,
    ProviderOperation,
    load_env_fallback,
    sanitize_text,
)
from src.services.groq_service import GROQ_DEFAULT_MODEL, groq_completions, operation_model

_AI_DETECTION_PROMPT = """You are an expert computational linguist performing a probabilistic linguistic assessment to estimate whether text exhibits patterns common in LLM-generated writing versus human writing.

Important: Linguistic pattern analysis is probabilistic and CANNOT definitively prove authorship. Be conservative and transparent about uncertainty.

Look for AI-style patterns:
1. Uniform, symmetrical sentence length with low natural variation
2. Formulaic structure: intro -> numbered points -> conclusion
3. Repetitive hedging/transition phrases ("It is worth noting", "Furthermore", "Moreover", "In conclusion")
4. Absence of personal anecdotes, colloquialisms, or specific lived details
5. Over-balanced, generic authoritative tone

Look for human-style patterns:
- Varied rhythm, sentence fragments, or casual phrasing
- Personal voice, opinions, or specific concrete details
- Natural structural irregularity or domain-specific idioms

Return ONLY a valid JSON object (no markdown, no preamble):
{
  "verdict": "likely_ai" | "likely_human" | "uncertain",
  "ai_probability": 0.0,
  "confidence": 0.0,
  "indicators": ["list", "of", "specific", "linguistic", "signals"],
  "explanation": "2-3 sentence explanation noting that this is a probabilistic linguistic assessment, not definitive proof."
}

Rules:
- verdict must be exactly one of: "likely_ai", "likely_human", "uncertain"
- ai_probability: float 0.0-1.0
- confidence: float 0.0-1.0 (keep modest; never claim 1.0 certainty)
- indicators: 2-5 concise strings describing observed linguistic signals
- If text is too short (<30 words) or ambiguous, set verdict to "uncertain"."""


class AIDetectionResult(BaseModel):
    verdict: str = "uncertain"  # "likely_ai" | "likely_human" | "uncertain"
    ai_probability: float = Field(default=0.5, ge=0.0, le=1.0)
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    indicators: list[str] = Field(default_factory=list)
    explanation: str = ""
    model_used: str = GROQ_DEFAULT_MODEL
    analysis_time_ms: int = 0
    provider_operations: list[ProviderOperation] = Field(default_factory=list)


_VALID_VERDICTS = {"likely_ai", "likely_human", "uncertain"}


def _bounded_score(value: object, default: float, ceiling: float) -> float:
    try:
        score = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    return max(0.0, min(ceiling, score)) if math.isfinite(score) else default


def detect_ai_content(text: str) -> AIDetectionResult:
    """Assess whether text exhibits AI-like or human-like linguistic patterns via Groq."""
    start = time.monotonic()
    sanitized = sanitize_text(text)
    if not sanitized:
        raise AnalysisServiceError("invalid_text", "Enter text for AI-origin assessment.", 422)

    if len(sanitized.split()) < 15:
        load_env_fallback()
        model = os.getenv("GROQ_MODEL", "").strip() or GROQ_DEFAULT_MODEL
        return AIDetectionResult(
            verdict="uncertain",
            ai_probability=0.5,
            confidence=0.2,
            indicators=["Text too short for reliable linguistic assessment"],
            explanation="The input is too short (<15 words) to reliably assess AI vs. human linguistic patterns.",
            model_used=model,
        )

    operations: list[ProviderOperation] = []
    with groq_completions(operations=operations) as (complete, model):
        data, _ = complete(_AI_DETECTION_PROMPT, {"text": sanitized}, 1024, operation="ai_detection")
    elapsed_ms = int((time.monotonic() - start) * 1000)

    verdict = str(data.get("verdict", "uncertain")).lower().strip()
    if verdict not in _VALID_VERDICTS:
        verdict = "uncertain"

    raw_indicators = data.get("indicators", [])
    indicators: list[str] = []
    if isinstance(raw_indicators, list):
        for item in raw_indicators[:8]:
            if isinstance(item, str) and item.strip():
                indicators.append(item.strip())

    explanation = str(data.get("explanation", "")).strip()[:800]

    return AIDetectionResult(
        verdict=verdict,
        ai_probability=_bounded_score(data.get("ai_probability"), 0.5, 1.0),
        confidence=_bounded_score(data.get("confidence"), 0.0, 0.95),
        indicators=indicators,
        explanation=explanation,
        model_used=operation_model(operations, model),
        analysis_time_ms=elapsed_ms,
        provider_operations=operations,
    )
