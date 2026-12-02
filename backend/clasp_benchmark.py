"""Run CLASP's labelled evaluation with one pinned chat provider."""

import argparse
import json
import time
from pathlib import Path

from src.services.analysis_schemas import AnalysisServiceError, LLMProvider
from src.services.clasp_metrics import DEFINITE_POLARITIES, measure, resolved_verdict
from src.services.clasp_schemas import ClaimView, ClaspReport, ClaspRequest
from src.services.clasp_service import LANGUAGES, compare_sources, evaluate_clasp
from src.services.evidence_retrieval import url_key
from src.services.provider_manager import analyze_text, provider_status

DATASET = Path(__file__).parent / "tests" / "data" / "clasp_evaluation.json"


def design(case: dict) -> tuple[ClaspRequest, list[dict]]:
    language, representations, source = case["original_language"], case["representations"], case["source"]
    translations = {code: text for code, text in representations.items() if code != language}
    rows = [
        {"kind": "translation", "language": code, "text": text}
        for code, text in translations.items()
    ]
    rows.extend({"kind": "preserving", **item} for item in case["preserving"])
    rows.extend({"kind": "changing", **item} for item in case["changing"])
    perturbations = [
        {key: row[key] for key in ("language", "text", "kind", "target") if key in row}
        for row in rows if row["kind"] != "translation"
    ]
    for row in rows:
        row["expected"] = "changed" if row["kind"] == "changing" else "equivalent"
        row.setdefault("polarity", case["polarity"])
        row.setdefault("evidence_relationship", source["relationship"])
    request = ClaspRequest(
        claim=representations[language], input_lang=language, translations=translations, perturbations=perturbations,
    )
    return request, rows


def ground_relation(evidence, source_url: str) -> str | None:
    if evidence and not evidence.evidence_issue:
        return next((item.relationship for item in evidence.evidence_items if url_key(item.url) == url_key(source_url)), None)
    return None


def outcome(actual, expected):
    return actual == expected if actual is not None else None


def analyze_baseline(request: ClaspRequest):
    return analyze_text(
        request.claim, output_lang="en", input_lang=request.input_lang, pinned_provider=request.pinned_provider,
    )


def evaluate_case(
    case: dict, *, base_delay: float, completion_delay: float, pinned_provider: LLMProvider = "groq",
) -> tuple[dict, ClaspReport | None]:
    request, gold = design(case)
    request = request.model_copy(update={"pinned_provider": pinned_provider})
    source = case["source"]
    output = {
        "id": case["id"], "topic": case["topic"], "original_language": case["original_language"],
        "original": request.claim, "reference": source, "baseline": {}, "clasp_original": {}, "variants": [],
    }
    base_verdict = None
    try:
        baseline, _ = analyze_baseline(request)
        output["baseline"] = {
            "claim_count": len(baseline.claims),
            "retrieval_status": baseline.evidence_report.status,
            "provider_operations": [operation.model_dump() for operation in baseline.provider_operations],
            "claims": [
                {"text": claim.text, "verdict": claim.verdict, "evidence_status": claim.evidence_status,
                 "evidence_issue": claim.evidence_issue} for claim in baseline.claims
            ],
        }
        if len(baseline.claims) == 1:
            base_view = ClaimView(text=request.claim, language=request.input_lang, script="Unknown", evidence=baseline.claims[0])
            base_verdict = resolved_verdict(base_view)
            output["baseline"]["source_relationship"] = ground_relation(base_view.evidence, source["url"])
    except AnalysisServiceError as error:
        output["baseline"] = {
            "error": error.code, "provider_operations": [operation.model_dump() for operation in error.provider_operations],
        }

    time.sleep(base_delay)
    try:
        report = evaluate_clasp(request, min_completion_interval=completion_delay)
    except AnalysisServiceError as error:
        output["clasp_error"] = error.code
        output["clasp_provider_operations"] = [operation.model_dump() for operation in error.provider_operations]
        report = None
    if report:
        output["clasp_provider_operations"] = [operation.model_dump() for operation in report.provider_operations]
        original_evidence = report.original.evidence
        output["clasp_original"] = {
            "verdict": original_evidence.verdict if original_evidence else None,
            "evidence_status": original_evidence.evidence_status if original_evidence else None,
            "evidence_issue": original_evidence.evidence_issue if original_evidence else None,
            "source_relationship": ground_relation(original_evidence, source["url"]),
            "predicted_polarity": report.original.proposition.negation,
        }
    output["baseline_clasp_agreement"] = (
        outcome(resolved_verdict(report.original), base_verdict) if report and base_verdict else None
    )
    predictions = {(row.kind, row.language, row.text): row for row in report.variants} if report else {}
    for label in gold:
        actual = predictions.get((label["kind"], label["language"], label["text"]))
        expected_equivalent = label["expected"] == "equivalent"
        record = {"gold": label, "prediction": {}}
        semantic = None
        if actual:
            evidence = actual.evidence
            original_verdict, variant_verdict = resolved_verdict(report.original), resolved_verdict(actual)
            original_polarity = report.original.proposition.negation
            polarity = actual.proposition.negation if actual.proposition else None
            semantic = actual.relationship if actual.relationship != "ambiguous" else None
            alignment = compare_sources(report.original, actual) if expected_equivalent else None
            record["prediction"] = {
                "relationship": actual.relationship,
                "explanation": actual.explanation,
                "polarity": polarity,
                "drift": [item.slot for item in actual.drift],
                "issue": actual.issue,
                "verdict": evidence.verdict if evidence else None,
                "evidence_status": evidence.evidence_status if evidence else None,
                "evidence_issue": evidence.evidence_issue if evidence else None,
                "alignment": alignment.status if alignment else None,
                "source_relationship": ground_relation(evidence, source["url"]),
            }
            if expected_equivalent:
                record["stability"] = outcome(variant_verdict, original_verdict) if original_verdict else None
                record["alignment"] = outcome(alignment.status, "aligned") if alignment.status in {"aligned", "drift"} else None
            else:
                record["target_detected"] = label["target"] in record["prediction"]["drift"] if semantic else None
            if original_polarity in DEFINITE_POLARITIES and polarity in DEFINITE_POLARITIES:
                record["negation_correct"] = original_polarity == case["polarity"] and polarity == label["polarity"]

        record["semantic_correct"] = outcome(semantic, label["expected"])
        if label["evidence_relationship"] is not None:
            record["source_correct"] = outcome(record["prediction"].get("source_relationship"), label["evidence_relationship"])
        output["variants"].append(record)
    return output, report


def metrics(rows: list[dict]) -> dict:
    translations = [row for row in rows if row["gold"]["kind"] == "translation"]
    equivalent = [row for row in rows if row["gold"]["expected"] == "equivalent"]
    changed = [row for row in rows if row["gold"]["expected"] == "changed"]
    negation = [row for row in rows if row["gold"]["expected"] == "equivalent" or row["gold"].get("target") == "negation"]
    definitions = {
        "semantic_equivalence_accuracy": (rows, "semantic_correct"),
        "cross_lingual_semantic_consistency": (translations, "semantic_correct"),
        "meaning_preserving_stability": (equivalent, "stability"),
        "meaning_changing_sensitivity": (changed, "semantic_correct"),
        "target_slot_detection": (changed, "target_detected"),
        "evidence_alignment_consistency": (equivalent, "alignment"),
        "negation_preservation": (negation, "negation_correct"),
        "reference_evidence_accuracy": ([row for row in rows if "source_correct" in row], "source_correct"),
    }
    results = {name: measure([row.get(key) for row in items]).model_dump() for name, (items, key) in definitions.items()}
    results["semantic_accuracy_all_eligible"] = measure([row["semantic_correct"] is True for row in rows]).model_dump()
    return results


def aggregate(results: list[dict], config: dict, version: int) -> dict:
    rows = [row for case in results for row in case["variants"]]
    pinned_provider = config.get("pinned_provider", "groq")
    return {
        "dataset_version": version, "model": config[f"{pinned_provider}_model"], "evidence_provider": config["evidence_provider"],
        **({"pinned_provider": pinned_provider} if "pinned_provider" in config else {}),
        "cases": results, "metrics": metrics(rows),
        "by_language": {code: metrics([row for row in rows if row["gold"]["language"] == code]) for code in LANGUAGES},
        "by_arm": {
            kind: metrics([row for row in rows if row["gold"]["kind"] == kind])
            for kind in ("translation", "preserving", "changing")
        },
        "baseline_clasp_original_verdict_agreement": measure(
            [case["baseline_clasp_agreement"] for case in results]
        ).model_dump(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=DATASET)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--case", action="append", help="Only run the named case IDs. Repeat to select several.")
    parser.add_argument("--delay", type=float, default=12, help="Seconds between cases and between baseline and CLASP.")
    parser.add_argument("--completion-delay", type=float, default=8, help="Minimum seconds between CLASP chat calls.")
    parser.add_argument("--provider", choices=("groq", "openrouter"), default="groq", help="Pin the baseline and CLASP to this provider.")
    parser.add_argument("--snapshot", type=Path, help="Save the first CLASP response for visual review.")
    args = parser.parse_args()
    dataset = json.loads(args.dataset.read_text(encoding="utf-8"))
    selected = [case for case in dataset["cases"] if not args.case or case["id"] in args.case]
    if not selected or (args.case and set(args.case) - {case["id"] for case in selected}):
        parser.error("Select case IDs present in the dataset.")
    if args.delay < 0 or args.completion_delay < 0:
        parser.error("Delays must be nonnegative.")
    paths = [args.dataset, args.output, *([args.snapshot] if args.snapshot else [])]
    if len({path.resolve() for path in paths}) != len(paths):
        parser.error("Use different files for the dataset, benchmark results and optional snapshot.")
    config = provider_status()
    config["pinned_provider"] = args.provider
    if not config[f"{args.provider}_configured"] or not config[f"{args.provider}_model"]:
        parser.error("The pinned provider needs server-side credentials and a model.")
    results = []
    snapshot_saved = False
    for case in selected:
        if results:
            time.sleep(args.delay)
        result, snapshot = evaluate_case(
            case, base_delay=args.delay, completion_delay=args.completion_delay, pinned_provider=args.provider,
        )
        results.append(result)
        if snapshot and args.snapshot and not snapshot_saved:
            args.snapshot.write_text(snapshot.model_dump_json(indent=2) + "\n", encoding="utf-8")
            snapshot_saved = True
        report = aggregate(results, config, dataset["version"])
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f'{case["id"]}: baseline={result["baseline"].get("error", "completed")}, '
              f'CLASP={result.get("clasp_error", "completed")}', flush=True)


if __name__ == "__main__":
    main()
