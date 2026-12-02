"""Request and report contracts for the CLASP evaluation lab."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from src.services.analysis_schemas import Claim, LLMProvider, ProviderOperation, sanitize_text
from src.services.evidence_schemas import Relationship
from src.services.lang_utils import InputLanguage

Language = Literal["en", "ta", "hi", "tanglish"]
Script = Literal["Latin", "Tamil", "Devanagari", "Mixed", "Unknown"]
Kind = Literal["translation", "preserving", "changing"]
SemanticRelation = Literal["equivalent", "changed", "ambiguous"]
Polarity = Literal["affirmative", "negative", "mixed", "unclear"]
Slot = Literal[
    "subject", "predicate", "object", "negation", "date", "quantity", "location",
    "attribution", "uncertainty",
]
ClaimText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=420)]


class Perturbation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: ClaimText
    language: Language
    kind: Literal["preserving", "changing"]
    target: Slot | None = None


class ClaspRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    claim: ClaimText
    input_lang: InputLanguage = "auto"
    translations: dict[Language, ClaimText] = Field(default_factory=dict)
    perturbations: list[Perturbation] | None = Field(default=None, max_length=8)
    include_evidence: bool = True
    pinned_provider: LLMProvider | None = None

    @field_validator("claim")
    @classmethod
    def clean_claim(cls, value: str) -> str:
        clean = sanitize_text(value)
        if not clean:
            raise ValueError("The claim must contain visible text.")
        return clean


class Proposition(BaseModel):
    subject: ClaimText
    predicate: ClaimText
    negation: Polarity
    object: str | None = None
    date: str | None = None
    quantity: str | None = None
    location: str | None = None
    attribution: str | None = None
    uncertainty: str | None = None


class SemanticDrift(BaseModel):
    slot: Slot
    explanation: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]


class ClaimView(BaseModel):
    text: str
    language: Language
    script: Script
    normalized_text: str | None = None
    search_query: str | None = None
    english_search_query: str | None = None
    proposition: Proposition | None = None
    evidence: Claim | None = None
    issue: str | None = None


class SourceComparison(BaseModel):
    url: str
    original: Relationship
    variant: Relationship


class EvidenceAlignment(BaseModel):
    status: Literal["aligned", "drift", "no_shared_source", "inconclusive", "not_applicable", "skipped"]
    sources: list[SourceComparison] = Field(default_factory=list)


class VariantResult(ClaimView):
    id: str
    kind: Kind
    origin: Literal["provided", "generated"]
    expected: Literal["equivalent", "changed"]
    target: Slot | None = None
    relationship: SemanticRelation = "ambiguous"
    explanation: str = ""
    drift: list[SemanticDrift] = Field(default_factory=list)
    alignment: EvidenceAlignment = Field(default_factory=lambda: EvidenceAlignment(status="skipped"))


class Metric(BaseModel):
    numerator: int
    denominator: int
    eligible: int
    value: float | None


class ClaspReport(BaseModel):
    model: str
    pinned_provider: LLMProvider | None = None
    provider_operations: list[ProviderOperation] = Field(default_factory=list)
    evidence_provider: Literal["brave", "wikipedia"] | None = None
    evidence_enabled: bool
    original: ClaimView
    variants: list[VariantResult]
    metrics: dict[str, Metric]
    issues: list[str] = Field(default_factory=list)
