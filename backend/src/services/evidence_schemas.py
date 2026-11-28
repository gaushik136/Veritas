"""Structured evidence returned by VERITAS."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

Relationship = Literal["supports", "contradicts", "neutral", "insufficient"]
EvidenceStatus = Literal["retrieved", "limited", "conflicting", "no_evidence", "no_support", "retrieval_failed", "unavailable"]


class EvidenceSource(BaseModel):
    title: str
    publisher: str | None = None
    domain: str
    url: str
    publication_date: str | None = None
    retrieved_at: datetime
    language: str | None = None
    attribution: str


class EvidenceItem(EvidenceSource):
    id: str
    excerpt: str
    relationship: Relationship
    explanation: str
    source_role: Literal["primary", "secondary", "unclear"] = "unclear"
    directness: Literal["strong", "limited"] = "limited"
    shared_origin: bool = False


class EvidenceReport(BaseModel):
    provider: Literal["brave", "wikipedia"] | None = None
    status: Literal["complete", "partial", "no_evidence", "retrieval_failed", "unavailable", "no_claims"]
    attempted_claims: int = Field(default=0, ge=0)
    retrieved_sources: int = Field(default=0, ge=0)
    issues: list[str] = Field(default_factory=list)
