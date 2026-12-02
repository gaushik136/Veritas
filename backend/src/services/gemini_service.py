"""Google Gemini Free Tier fallback transport for structured JSON chat operations."""
from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field

import httpx

from src.services.analysis_schemas import AnalysisServiceError

GEMINI_DEFAULT_MODEL = "gemini-3.1-flash-lite"
GEMINI_FREE_TIER_MODELS = frozenset({GEMINI_DEFAULT_MODEL})
GEMINI_TIMEOUT_MS = 20_000


@dataclass(frozen=True)
class GeminiConfig:
    api_key: str = field(repr=False)
    model: str

    @classmethod
    def from_env(cls) -> GeminiConfig:
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        model = os.getenv("GEMINI_MODEL", "").strip() or GEMINI_DEFAULT_MODEL
        return cls(api_key=api_key, model=model)

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    @property
    def fallback_enabled(self) -> bool:
        return self.configured and os.getenv("LLM_FALLBACK_ENABLED", "true").strip().lower() in {
            "true", "1", "yes", "on",
        }

    @property
    def model_id(self) -> str:
        normalized = self.model.removeprefix("models/").strip()
        return normalized if normalized in GEMINI_FREE_TIER_MODELS else ""


def parse_chat_object(content: str, provider: str) -> dict:
    try:
        if not isinstance(content, str):
            raise ValueError
        content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content.strip())
        result = json.loads(content)
        if not isinstance(result, dict):
            raise ValueError
    except ValueError:
        raise AnalysisServiceError("invalid_response", f"Could not parse structured JSON from {provider}.", 502) from None
    return result


def _http_error(status: int | None) -> AnalysisServiceError:
    code, message, status_code = {
        400: ("gemini_invalid_request", "Gemini rejected the structured chat request.", 502),
        401: ("gemini_auth_error", "Gemini rejected its API key or access permissions.", 503),
        403: ("gemini_auth_error", "Gemini rejected its API key or access permissions.", 503),
        404: ("gemini_model_unavailable", "The configured Gemini Free Tier model is unavailable.", 503),
        429: ("rate_limited", "Gemini Free Tier quota or rate limit exceeded. Please try again later.", 429),
    }.get(status, ("gemini_error", "Gemini could not complete the chat request.", 503))
    return AnalysisServiceError(code, message, status_code)


class GeminiChat:
    """Single-attempt structured JSON chat adapter using the official Google Gen AI SDK."""

    def __init__(self, config: GeminiConfig, *, pinned: bool = False):
        self.config = config
        self.pinned = pinned

    def complete(self, messages: list[dict], token_limit: int) -> tuple[dict, int]:
        config = self.config
        if not config.configured:
            raise AnalysisServiceError(
                "gemini_not_configured", "Set GEMINI_API_KEY on the backend to enable Gemini fallback.", 503,
            )
        model_id = config.model_id
        if not model_id:
            raise AnalysisServiceError(
                "gemini_invalid_model",
                f"GEMINI_MODEL must be an explicitly Free Tier eligible model ({GEMINI_DEFAULT_MODEL}).",
                503,
            )

        try:
            from google import genai
            from google.genai import errors as genai_errors
            from google.genai import types
        except ImportError as exc:
            raise AnalysisServiceError("gemini_sdk_missing", "The Google Gen AI SDK is not installed.", 503) from exc

        system_parts = [
            msg.get("content", "")
            for msg in messages
            if isinstance(msg, dict) and msg.get("role") == "system" and isinstance(msg.get("content"), str)
        ]
        user_parts = [
            msg.get("content", "")
            for msg in messages
            if isinstance(msg, dict) and msg.get("role") != "system" and isinstance(msg.get("content"), str)
        ]
        system_instruction = "\n\n".join(part for part in system_parts if part) or None
        contents = "\n\n".join(part for part in user_parts if part)

        try:
            client = genai.Client(
                api_key=config.api_key,
                http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_MS),
            )
            response = client.models.generate_content(
                model=model_id,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=0.1,
                    max_output_tokens=token_limit,
                    response_mime_type="application/json",
                ),
            )
        except genai_errors.APIError as exc:
            raise _http_error(getattr(exc, "code", None)) from None
        except (TimeoutError, httpx.TimeoutException):
            raise AnalysisServiceError("gemini_timeout", "Gemini timed out.", 504) from None
        except (ConnectionError, OSError, httpx.RequestError):
            raise AnalysisServiceError("gemini_connection_error", "VERITAS could not reach Gemini.", 503) from None
        except Exception:
            raise AnalysisServiceError("gemini_error", "Gemini could not complete the chat request.", 503) from None

        try:
            candidates = getattr(response, "candidates", None) or []
            finish_reason = getattr(candidates[0], "finish_reason", None) if candidates else None
            finish_name = getattr(finish_reason, "name", finish_reason)
        except (IndexError, AttributeError, TypeError):
            finish_name = None

        if finish_name not in (None, "STOP", "FINISH_REASON_UNSPECIFIED"):
            raise AnalysisServiceError("invalid_response", "Gemini did not finish the JSON response normally.", 502)

        content = getattr(response, "text", None)
        usage = getattr(response, "usage_metadata", None)
        tokens = getattr(usage, "total_token_count", 0) if usage is not None else 0
        return parse_chat_object(content, "Gemini"), tokens if type(tokens) is int and tokens >= 0 else 0
