"""Comparable denominators for CLASP lab and research reports."""

from src.services.clasp_schemas import ClaimView, Metric, VariantResult

DEFINITE_POLARITIES = {"affirmative", "negative"}


def measure(outcomes: list[bool | None]) -> Metric:
    denominator = sum(value is not None for value in outcomes)
    numerator = sum(value is True for value in outcomes)
    return Metric(
        numerator=numerator, denominator=denominator, eligible=len(outcomes),
        value=numerator / denominator if denominator else None,
    )


def resolved_verdict(view: ClaimView) -> str | None:
    evidence = view.evidence
    if evidence and evidence.evidence_status == "retrieved" and evidence.verdict in {"supported", "refuted"}:
        return evidence.verdict
    return None


def lab_metrics(original: ClaimView, variants: list[VariantResult]) -> dict[str, Metric]:
    original_verdict = resolved_verdict(original)
    originals_polarity = original.proposition.negation if original.proposition else None
    translations, stability, sensitivity, alignment, negation = [], [], [], [], []
    for row in variants:
        decided = row.relationship != "ambiguous"
        if row.kind == "translation":
            translations.append(row.relationship == "equivalent" if decided else None)
        if row.kind == "changing":
            sensitivity.append(row.relationship == "changed" if decided else None)
        else:
            variant_verdict = resolved_verdict(row)
            comparable = row.relationship == "equivalent" and original_verdict and variant_verdict
            stability.append(original_verdict == variant_verdict if comparable else None)
            alignment.append(
                row.alignment.status == "aligned" if row.alignment.status in {"aligned", "drift"} else None
            )
        if row.expected == "equivalent" or row.target == "negation":
            polarity = row.proposition.negation if row.proposition else None
            comparable = originals_polarity in DEFINITE_POLARITIES and polarity in DEFINITE_POLARITIES
            negation.append((originals_polarity == polarity) == (row.expected == "equivalent") if comparable else None)
    return {
        "cross_lingual_semantic_consistency": measure(translations),
        "meaning_preserving_stability": measure(stability),
        "meaning_changing_sensitivity": measure(sensitivity),
        "evidence_alignment_consistency": measure(alignment),
        "negation_preservation": measure(negation),
    }
