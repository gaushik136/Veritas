"""Language detection and multilingual prompt utilities for VERITAS.

Supported languages: English (en), Tamil (ta), Hindi (hi).
Handles mixed-language inputs (Tamil-English, Hindi-English code-switching).
"""
from __future__ import annotations
import re

SUPPORTED_LANGUAGES: dict[str, str] = {
    "en": "English",
    "ta": "Tamil",
    "hi": "Hindi",
}

# Unicode block ranges
_TAMIL_RANGE = re.compile(r"[\u0B80-\u0BFF]")
_DEVANAGARI_RANGE = re.compile(r"[\u0900-\u097F]")  # Hindi / Devanagari


def detect_language(text: str) -> str:
    """Detect dominant language from text. Returns ISO 639-1 code.

    Rules:
    - Count Tamil and Devanagari script characters.
    - If Tamil chars > 5% of total → "ta"
    - If Devanagari chars > 5% of total → "hi"
    - Otherwise → "en"
    - Mixed-script inputs: dominant script wins; threshold prevents noise.
    """
    if not text or not text.strip():
        return "en"

    total_chars = len([c for c in text if not c.isspace()])
    if total_chars == 0:
        return "en"

    tamil_count = len(_TAMIL_RANGE.findall(text))
    devanagari_count = len(_DEVANAGARI_RANGE.findall(text))

    tamil_ratio = tamil_count / total_chars
    devanagari_ratio = devanagari_count / total_chars

    # Dominant script wins when >= 5% of characters
    if tamil_ratio >= 0.05 and tamil_ratio >= devanagari_ratio:
        return "ta"
    if devanagari_ratio >= 0.05:
        return "hi"
    return "en"


def validate_output_language(lang: str | None) -> str:
    """Validate and normalise an output-language preference.

    Returns the language code if supported, else falls back to 'en'.
    """
    if lang and lang.strip().lower() in SUPPORTED_LANGUAGES:
        return lang.strip().lower()
    return "en"


def language_instruction(output_lang: str) -> str:
    """Return a prompt instruction fragment for the given output language.

    This is appended to LLM system prompts to ensure results are returned
    in the correct language.
    """
    if output_lang == "ta":
        return (
            "IMPORTANT: Return all user-facing text fields (explanation, why_fake, evidence, "
            "summary, source titles, source relevance) in Tamil. "
            "Proper nouns, organisations, URLs, dates and numbers must remain unchanged. "
            "Claim text should preserve the original language as written in the article."
        )
    if output_lang == "hi":
        return (
            "IMPORTANT: Return all user-facing text fields (explanation, why_fake, evidence, "
            "summary, source titles, source relevance) in Hindi (Devanagari script). "
            "Proper nouns, organisations, URLs, dates and numbers must remain unchanged. "
            "Claim text should preserve the original language as written in the article."
        )
    return (
        "Return all user-facing text fields in clear, professional English."
    )
