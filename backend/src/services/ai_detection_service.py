"""AI-origin linguistic assessment via Groq (probabilistic, not definitive)."""
from __future__ import annotations
import json
import os
import re
import time
from typing import Any

from pydantic import BaseModel, Field

from src.services.analysis_schemas import (
    load_env_fallback as _load_env_fallback,
    sanitize_text as _sanitize_text,
)

DEFAULT_GROQ_MODEL = "qwen/qwen3.8-27b"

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
    model_used: str = DEFAULT_GROQ_MODEL
    analysis_time_ms: int = 0


_VALID_VERDICTS = {"likely_ai", "likely_human", "uncertain"}


def detect_ai_content(text: str) -> AIDetectionResult:
    """Assess whether text exhibits AI-like or human-like linguistic patterns via Groq."""
    start = time.time()
    _load_env_fallback()

    api_key = os.environ.get("GROQ_API_KEY", "").strip()
    model = os.environ.get("GROQ_MODEL", DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL

    if not api_key:
        return AIDetectionResult(
            verdict="uncertain",
            ai_probability=0.5,
            confidence=0.0,
            indicators=["AI-origin assessment unavailable — GROQ_API_KEY not configured"],
            explanation="AI-origin linguistic assessment could not be completed because GROQ_API_KEY is missing.",
            model_used=model,
        )

    sanitized = _sanitize_text(text)
    if not sanitized:
        return AIDetectionResult(
            verdict="uncertain",
            ai_probability=0.5,
            confidence=0.0,
            indicators=["No text provided"],
            explanation="No text was provided for AI-origin assessment.",
            model_used=model,
        )

    if len(sanitized.split()) < 15:
        return AIDetectionResult(
            verdict="uncertain",
            ai_probability=0.5,
            confidence=0.2,
            indicators=["Text too short for reliable linguistic assessment"],
            explanation="The input is too short (<15 words) to reliably assess AI vs. human linguistic patterns.",
            model_used=model,
        )

    try:
        import groq
    except ImportError:
        return AIDetectionResult(
            verdict="uncertain",
            ai_probability=0.5,
            confidence=0.0,
            indicators=["Groq SDK not installed"],
            explanation="AI-origin assessment unavailable because the groq package is not installed.",
            model_used=model,
        )

    try:
        client = groq.Groq(api_key=api_key, timeout=25.0)
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": _AI_DETECTION_PROMPT},
                {"role": "user", "content": f"Assess the linguistic patterns of this text:\n\n{sanitized[:6000]}"},
            ],
            temperature=0.1,
            max_tokens=1024,
            response_format={"type": "json_object"},
        )
        raw_text = (completion.choices[0].message.content or "").strip()
        raw_text = re.sub(r"^```(?:json)?\s*", "", raw_text)
        raw_text = re.sub(r"\s*```$", "", raw_text)
        data: dict[str, Any] = json.loads(raw_text)
    except Exception as exc:
        return AIDetectionResult(
            verdict="uncertain",
            ai_probability=0.5,
            confidence=0.0,
            indicators=["AI-origin assessment request failed"],
            explanation=f"AI-origin assessment could not be completed: {str(exc)[:120]}",
            model_used=model,
            analysis_time_ms=int((time.time() - start) * 1000),
        )

    elapsed_ms = int((time.time() - start) * 1000)

    verdict = str(data.get("verdict", "uncertain")).lower().strip()
    if verdict not in _VALID_VERDICTS:
        verdict = "uncertain"

    try:
        ai_prob = max(0.0, min(1.0, float(data.get("ai_probability", 0.5))))
    except Exception:
        ai_prob = 0.5

    try:
        conf = max(0.0, min(0.95, float(data.get("confidence", 0.5))))
    except Exception:
        conf = 0.5

    raw_indicators = data.get("indicators", [])
    indicators: list[str] = []
    if isinstance(raw_indicators, list):
        for item in raw_indicators[:8]:
            if isinstance(item, str) and item.strip():
                indicators.append(item.strip())

    explanation = str(data.get("explanation", "")).strip()[:800]

    return AIDetectionResult(
        verdict=verdict,
        ai_probability=ai_prob,
        confidence=conf,
        indicators=indicators,
        explanation=explanation,
        model_used=model,
        analysis_time_ms=elapsed_ms,
    )
