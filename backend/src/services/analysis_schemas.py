"""Shared Pydantic schemas, service error types, and input utilities for VERITAS."""
from __future__ import annotations
import os
import re
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field
from src.services.evidence_schemas import EvidenceItem, EvidenceReport, EvidenceStatus


LLMProvider = Literal["groq", "gemini"]


class ProviderOperation(BaseModel):
    operation: str
    provider_used: LLMProvider
    model_used: str
    fallback_occurred: bool = False
    primary_failure_category: str | None = None
    error_code: str | None = None


class Claim(BaseModel):
    text: str
    verdict: str  # "supported" | "refuted" | "fake" | "unverified"
    confidence: float = Field(default=0.8, ge=0.0, le=1.0)
    explanation: str = ""
    why_fake: str = ""
    evidence: str = ""
    evidence_source_id: str | None = None
    language: str | None = None
    evidence_status: EvidenceStatus | None = None
    evidence_items: list[EvidenceItem] = Field(default_factory=list)
    evidence_issue: str | None = None
    confidence_available: bool | None = None


class Source(BaseModel):
    title: str
    url: str
    relevance: str = ""


class TanglishNormalization(BaseModel):
    detected_language: Literal["tanglish"] = "tanglish"
    original_text: str
    normalized_text: str | None
    confidence: float = Field(ge=0, le=1, description="Estimated model confidence, not a calibrated probability.")
    needs_clarification: bool


class ClaimAnalysisResult(BaseModel):
    claims: list[Claim] = Field(default_factory=list)
    sources: list[Source] = Field(default_factory=list)
    summary: str = ""
    credibility_score: float = Field(default=0.5, ge=0.0, le=1.0)
    language: str = "en"
    model_used: str = "qwen/qwen3.8-27b"
    tokens_used: int = 0
    analysis_time_ms: int = 0
    evidence_report: EvidenceReport | None = None
    credibility_score_available: bool | None = None
    tanglish: TanglishNormalization | None = None
    provider_operations: list[ProviderOperation] = Field(default_factory=list)


class AnalysisServiceError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 503):
        super().__init__(message)
        self.code = code
        self.status_code = status_code
        self.provider_operations: list[ProviderOperation] = []


def load_env_fallback() -> None:
    """Load key=value pairs from backend/.env or CWD/.env if not already in os.environ."""
    candidates = [
        Path(__file__).resolve().parents[2] / ".env",
        Path.cwd() / ".env",
    ]
    for env_path in candidates:
        if env_path.is_file():
            try:
                for line in env_path.read_text(encoding="utf-8-sig").splitlines():
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        os.environ.setdefault(k.strip(), v.strip().strip("'\""))
            except Exception:
                pass


def sanitize_text(text: str) -> str:
    """Strip control characters and cap input length at 10,000 chars."""
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    return text[:10000].strip()


def validate_sources(sources: list[dict]) -> list[dict]:
    """Filter source dicts to those with valid http(s) URLs."""
    valid = []
    for s in sources:
        if not isinstance(s, dict):
            continue
        url = s.get("url", "")
        if isinstance(url, str) and url.startswith(("http://", "https://")) and "." in url:
            valid.append(s)
    return valid
