"""Language detection and multilingual prompt utilities for VERITAS.

Supported languages: English (en), Tamil (ta), Hindi (hi).
Handles mixed-script inputs and screens Latin text for possible Tanglish.
"""
from __future__ import annotations
import re
from typing import Literal

InputLanguage = Literal["auto", "en", "ta", "hi", "tanglish"]

SUPPORTED_LANGUAGES: dict[str, str] = {
    "en": "English",
    "ta": "Tamil",
    "hi": "Hindi",
}

# Unicode block ranges
_TAMIL_RANGE = re.compile(r"[\u0B80-\u0BFF]")
_DEVANAGARI_RANGE = re.compile(r"[\u0900-\u097F]")  # Hindi / Devanagari

# These cues decide when to ask Groq to interpret Latin text. They do not assign a language.
_LATIN_WORD = re.compile(r"[a-z]+")
_TANGLISH_VERB = re.compile(
    r"(?:aa?ch(?:ch)?(?:u|aa?)|aa?ga(?:la|lai|le)|aa?y?iduchu|"
    r"(?:pan+|nadak+|var|poo?|theriy)(?:ala|alai|la|le|adhu)|"
    r"van[dt]h?(?:aa?n|ee?n|aa?nga|uchu|utten)|"
    r"(?:pan+|sol+|son+|iruk+)(?:i[rt]+u[ck]+(?:anga|u)|iruk+anga|ichu|aanga|anga|adhu|athu|ee?n|aa|udhu)|"
    r"(?:pann|irukk|sol|soll|paar)(?:una|unga|uven|anum|anumaa|uren))"
)
_TANGLISH_CONTEXT = re.compile(
    r"(?:ava(?:n|l|nga)|ivanga|inga|anga|in[dt]ha|an[dt]ha|[ia][dt]hu|"
    r"en+a|ep+adi|ethukku|ennaikku|enakku|naan|naanga|nethu|namma|neenga|romba|unmai(?:yaa?)?|unma[yi]aa?|"
    r"il+(?:ai|a|e|aya|aiya)|po[iy]|solraanga|solranga|sonna(?:dhu|thu))"
)
_TANGLISH_PARTICLES = {"ah", "la", "le", "nu", "oda", "ya"}
_TANGLISH_INFLECTION = re.compile(r"[a-z]{2,}(?:t{1,2}ee?n|ttan|ttanga|irukken|irukkom|kiranga|kiren|radhu|rathu|anum)")
_CODE_MIX_CONTEXT = {"false", "fake", "news", "real", "rumor", "rumour", "true", "truth"}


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


def may_be_tanglish(text: str) -> bool:
    """Screen Latin-script text using Tamil verb forms, grammar and adjacent words."""
    if detect_language(text) != "en":
        return False
    # Preserve vowel length for common aa/ee spellings while tolerating emphasis.
    words = [re.sub(r"([aeiou])\1{2,}", r"\1\1", word) for word in _LATIN_WORD.findall(text.casefold())]
    if len(words) < 2:
        return False
    if any(_TANGLISH_VERB.fullmatch(word) for word in words):
        return True
    if re.fullmatch(r"il+(?:a|ai|e|aya|aiya)", words[-1]):
        return True
    context = sum(bool(_TANGLISH_CONTEXT.fullmatch(word)) for word in words)
    particles = sum(word in _TANGLISH_PARTICLES for word in words)
    return context >= 2 or bool(context and (
        particles or _CODE_MIX_CONTEXT.intersection(words) or any(_TANGLISH_INFLECTION.fullmatch(word) for word in words)
    ))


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
