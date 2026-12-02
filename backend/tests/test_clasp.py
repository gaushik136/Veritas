"""Regression tests for CLASP's API, evidence, and labelled benchmark."""

import json
from contextlib import contextmanager
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from clasp_benchmark import DATASET, design, metrics
from main import create_app
from src.services import clasp_service, evidence_analysis
from src.services.analysis_schemas import AnalysisServiceError
from src.services.clasp_schemas import ClaimView, VariantResult
from src.services.evidence_retrieval import Candidate
from src.services.evidence_schemas import EvidenceSource

ORIGINAL = "Chandrayaan-3 landed on the Moon."
TAMIL = "சந்திரயான்-3 நிலவில் தரையிறங்கியது."
HINDI = "चंद्रयान-3 चंद्रमा पर उतरा।"
TANGLISH = "Chandrayaan-3 Moon la land aachu."
PARAPHRASE = "The Moon was Chandrayaan-3's landing site."
NEGATION = "Chandrayaan-3 did not land on the Moon."
ACTION = "Chandrayaan-3 launched toward the Moon."
URL = "https://www.isro.gov.in/mission"


def proposition(negation="affirmative", predicate="landed"):
    return {
        "subject": "Chandrayaan-3", "predicate": predicate, "object": None, "negation": negation,
        "date": None, "quantity": None, "location": "Moon", "attribution": None, "uncertainty": None,
    }


@pytest.fixture
def api(monkeypatch):
    calls = []

    def complete(prompt, payload, max_tokens, **kwargs):
        calls.append((prompt, payload))
        if prompt == clasp_service.ORIGINAL_PROMPT:
            if payload["original"]["text"].endswith("?"):
                return {"status": "needs_clarification", "proposition": None}, 0
            return {"status": "checkable", "proposition": proposition()}, 0
        if prompt == clasp_service.GENERATION_PROMPT:
            candidates = {"Tamil": TAMIL, "Hindi": HINDI, "Tanglish": TANGLISH}
            return {
                "variants": [
                    {"id": item["id"], "text": candidates[item["language"]]}
                    for item in payload["requests"] if item["kind"] == "translation"
                ],
            }, 0
        if prompt == clasp_service.JUDGE_PROMPT:
            assert all(set(row) == {"id", "text", "language", "english_interpretation"} for row in payload["candidates"])
            rows = []
            for item in payload["candidates"]:
                text = item["text"]
                slot = {NEGATION: "negation", ACTION: "predicate"}.get(text)
                rows.append({
                    "id": item["id"], "relationship": "changed" if slot else "equivalent",
                    "proposition": proposition("negative" if text == NEGATION else "affirmative",
                                               "launched" if text == ACTION else "landed"),
                    "explanation": "Direct semantic comparison.",
                    "english_query": {TAMIL: "Chandrayaan Tamil wording", HINDI: "Chandrayaan Hindi wording"}.get(text),
                    "drift": [{"slot": slot, "explanation": "The assertion changed."}] if slot else [],
                })
            return {"comparisons": rows}, 0
        if "input_language_hint" in payload:
            return {
                "detected_language": "tanglish", "normalized_text": ORIGINAL,
                "confidence": 0.95, "needs_clarification": False,
            }, 0
        rows = []
        for claim in payload["claims"]:
            for source in claim["sources"]:
                rows.append({
                    "id": source["id"], "passage": 0, "directness": "strong", "source_role": "primary",
                    "relationship": "contradicts" if claim["claim"] == NEGATION else "supports",
                    "quote": source["passages"][0],
                    "explanation": "The supplied mission record addresses this wording.",
                })
        return {"items": rows}, 0

    @contextmanager
    def completions(**kwargs):
        yield complete, "test-model"

    def retrieve(query, language, english_query, provider, key):
        source = EvidenceSource(
            title="Mission record", publisher="ISRO", domain="isro.gov.in",
            url=URL + ("?utm_source=test" if language != "en" else ""),
            retrieved_at=datetime.now(timezone.utc), attribution="Test passage",
        )
        return [Candidate(source, ("Chandrayaan-3 launched toward the Moon and landed on it.",), "primary")], []

    monkeypatch.setattr(clasp_service, "groq_completions", completions)
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "wikipedia")
    monkeypatch.setattr(evidence_analysis, "retrieve", retrieve)
    return TestClient(create_app()), calls


def test_independent_checks_and_canonical_evidence_alignment(api):
    client, calls = api
    response = client.post("/api/v1/clasp/evaluate", json={
        "claim": ORIGINAL,
        "translations": {"en": ORIGINAL, "ta": TAMIL, "hi": HINDI, "tanglish": TANGLISH},
        "perturbations": [
            {"kind": "preserving", "language": "en", "text": PARAPHRASE},
            {"kind": "changing", "language": "en", "text": NEGATION, "target": "negation"},
            {"kind": "changing", "language": "en", "text": ACTION, "target": "predicate"},
        ],
    })
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["original"]["evidence"]["verdict"] == "supported"
    variants = {row["text"]: row for row in data["variants"]}
    assert variants[TAMIL]["script"] == "Tamil"
    assert variants[HINDI]["script"] == "Devanagari"
    assert variants[TANGLISH]["normalized_text"] == ORIGINAL
    assert variants[TAMIL]["alignment"]["sources"] == [{"url": URL, "original": "supports", "variant": "supports"}]
    assert variants[NEGATION]["evidence"]["verdict"] == "refuted"
    assert variants[ACTION]["evidence"]["verdict"] == "supported"
    assert variants[ACTION]["alignment"]["status"] == "not_applicable"
    assert variants[NEGATION]["drift"][0]["slot"] == "negation"
    assert all(row["value"] == 1 for row in data["metrics"].values())
    judged_claims = [
        claim["claim"] for _, payload in calls for claim in payload.get("claims", [])
    ]
    assert NEGATION in judged_claims and ACTION in judged_claims
    assert not any(prompt == clasp_service.GENERATION_PROMPT for prompt, _ in calls)


def test_secondary_queries_are_derived_for_each_native_variant(api, monkeypatch):
    searches = []
    retrieve = evidence_analysis.retrieve

    def tracked(query, language, english_query, provider, key):
        searches.append((query, language, english_query))
        return retrieve(query, language, english_query, provider, key)

    monkeypatch.setattr(evidence_analysis, "retrieve", tracked)
    response = api[0].post("/api/v1/clasp/evaluate", json={"claim": ORIGINAL, "perturbations": []})
    assert response.status_code == 200
    assert (TAMIL, "ta", "Chandrayaan Tamil wording") in searches
    assert (HINDI, "hi", "Chandrayaan Hindi wording") in searches
    assert (ORIGINAL, "en", "") in searches


def test_generation_and_missing_variants_keep_honest_denominators(api):
    client, calls = api
    result = client.post("/api/v1/clasp/evaluate", json={"claim": ORIGINAL, "include_evidence": False})
    assert result.status_code == 200
    data = result.json()
    assert len(data["variants"]) == 9
    assert sum(row["issue"] == "variant_missing" for row in data["variants"]) == 6
    assert {row["target"] for row in data["variants"] if row["kind"] == "changing"} == {
        "negation", "subject", "location", "predicate",
    }
    assert data["metrics"]["cross_lingual_semantic_consistency"] == {
        "numerator": 3, "denominator": 3, "eligible": 3, "value": 1.0,
    }
    assert data["metrics"]["meaning_changing_sensitivity"] == {
        "numerator": 0, "denominator": 0, "eligible": 4, "value": None,
    }
    assert all(row["alignment"]["status"] == "skipped" for row in data["variants"])
    assert not any("claims" in payload for _, payload in calls)


def test_generated_perturbations_are_judged_and_duplicates_are_excluded(api, monkeypatch):
    underlying = clasp_service.groq_completions
    paraphrases = iter((PARAPHRASE, ORIGINAL))

    @contextmanager
    def with_perturbations(**kwargs):
        with underlying(**kwargs) as (complete, model):
            def generate(prompt, payload, max_tokens, **kwargs):
                result, tokens = complete(prompt, payload, max_tokens)
                if prompt == clasp_service.GENERATION_PROMPT:
                    for row in payload["requests"]:
                        if row["kind"] == "preserving":
                            result["variants"].append({"id": row["id"], "text": next(paraphrases)})
                        elif row["target"] == "negation":
                            result["variants"].append({"id": row["id"], "text": NEGATION})
                return result, tokens

            yield generate, model

    monkeypatch.setattr(clasp_service, "groq_completions", with_perturbations)
    response = api[0].post("/api/v1/clasp/evaluate", json={"claim": ORIGINAL, "include_evidence": False})
    assert response.status_code == 200
    variants = {row["text"]: row for row in response.json()["variants"]}
    assert variants[PARAPHRASE]["origin"] == "generated"
    assert variants[PARAPHRASE]["relationship"] == "equivalent"
    assert variants[NEGATION]["relationship"] == "changed"
    assert variants[ORIGINAL]["issue"] == "duplicate_variant"


def test_tanglish_negation_loss_is_inconclusive(api):
    client, _ = api
    data = client.post("/api/v1/clasp/evaluate", json={
        "claim": ORIGINAL,
        "translations": {"ta": TAMIL, "hi": HINDI, "tanglish": TANGLISH},
        "perturbations": [{
            "kind": "changing", "language": "tanglish", "target": "negation",
            "text": "Chandrayaan-3 Moon la land aagala.",
        }],
    }).json()
    assert data["variants"][-1]["issue"] == "tanglish_clarification_required"
    assert data["variants"][-1]["evidence"] is None
    assert data["metrics"]["negation_preservation"]["eligible"] == 4
    assert data["metrics"]["negation_preservation"]["denominator"] == 3


def test_provider_throttling_preserves_partial_report(api, monkeypatch):
    underlying = clasp_service.groq_completions

    @contextmanager
    def throttled(**kwargs):
        with underlying(**kwargs) as (complete, model):
            def limited(prompt, payload, max_tokens, **kwargs):
                if prompt == clasp_service.JUDGE_PROMPT:
                    raise AnalysisServiceError("rate_limited", "Provider quota exhausted.", 429)
                return complete(prompt, payload, max_tokens)

            yield limited, model

    monkeypatch.setattr(clasp_service, "groq_completions", throttled)
    response = api[0].post("/api/v1/clasp/evaluate", json={
        "claim": ORIGINAL, "translations": {"ta": TAMIL, "hi": HINDI, "tanglish": TANGLISH},
        "perturbations": [], "include_evidence": False,
    })
    assert response.status_code == 200
    data = response.json()
    assert data["original"]["proposition"]
    assert all(row["issue"] == "semantic_assessment_rate_limited" for row in data["variants"])
    assert data["metrics"]["cross_lingual_semantic_consistency"]["value"] is None


def test_invalid_generation_keeps_supplied_translation(api, monkeypatch):
    underlying = clasp_service.groq_completions

    @contextmanager
    def malformed_generation(**kwargs):
        with underlying(**kwargs) as (complete, model):
            def respond(prompt, payload, max_tokens, **kwargs):
                if prompt == clasp_service.GENERATION_PROMPT:
                    return {}, 0
                return complete(prompt, payload, max_tokens)

            yield respond, model

    monkeypatch.setattr(clasp_service, "groq_completions", malformed_generation)
    response = api[0].post("/api/v1/clasp/evaluate", json={
        "claim": ORIGINAL, "translations": {"ta": TAMIL}, "perturbations": [], "include_evidence": False,
    })
    assert response.status_code == 200
    report = response.json()
    assert [(row["relationship"], row["issue"]) for row in report["variants"]] == [
        ("equivalent", None), ("ambiguous", "generation_failed"), ("ambiguous", "generation_failed"),
    ]
    assert report["metrics"]["cross_lingual_semantic_consistency"]["denominator"] == 1


def test_translations_are_judged_before_optional_probes(api, monkeypatch):
    underlying = clasp_service.groq_completions

    @contextmanager
    def throttled_after_translations(**kwargs):
        with underlying(**kwargs) as (complete, model):
            def respond(prompt, payload, max_tokens, **kwargs):
                if prompt == clasp_service.GENERATION_PROMPT and payload["requests"][0]["kind"] != "translation":
                    assert any(called == clasp_service.JUDGE_PROMPT for called, _ in api[1])
                    raise AnalysisServiceError("rate_limited", "Provider quota exhausted.", 429)
                return complete(prompt, payload, max_tokens)

            yield respond, model

    monkeypatch.setattr(clasp_service, "groq_completions", throttled_after_translations)
    response = api[0].post("/api/v1/clasp/evaluate", json={"claim": ORIGINAL, "include_evidence": False})
    assert response.status_code == 200
    report = response.json()
    assert report["metrics"]["cross_lingual_semantic_consistency"]["denominator"] == 3
    assert {row["issue"] for row in report["variants"] if row["kind"] != "translation"} == {"generation_rate_limited"}


@pytest.mark.parametrize(("payload", "status", "error"), [
    ({"claim": " "}, 422, "invalid_clasp_request"),
    ({"claim": ORIGINAL, "input_lang": "fr"}, 422, "invalid_clasp_request"),
    ({"claim": "Did Chandrayaan-3 land?"}, 422, "clasp_clarification_required"),
    ({"claim": ORIGINAL, "input_lang": "ta"}, 422, "clasp_language_mismatch"),
    ({"claim": ORIGINAL, "translations": {"en": NEGATION}}, 422, "clasp_original_translation"),
])
def test_clasp_validates_original(api, payload, status, error):
    result = api[0].post("/api/v1/clasp/evaluate", json=payload)
    assert result.status_code == status
    assert result.json()["error"]["code"] == error


def test_reference_dataset_uses_fixed_labels_and_all_languages():
    dataset = json.loads(DATASET.read_text(encoding="utf-8"))
    all_rows = []
    for case in dataset["cases"]:
        request, rows = design(case)
        assert set(case["representations"]) == {"en", "ta", "hi", "tanglish"}
        assert len(request.translations) == 3
        assert len(request.perturbations) == 4
        assert len({(row["language"], row["text"]) for row in rows}) == len(rows)
        all_rows.extend({"gold": row, "semantic_correct": None} for row in rows)
    assert len(dataset["cases"]) == 6
    scores = metrics(all_rows)
    assert scores["semantic_equivalence_accuracy"]["value"] is None
    assert scores["semantic_accuracy_all_eligible"]["denominator"] == 42
    assert any(row["gold"]["expected"] == "changed" and row["gold"]["evidence_relationship"] == "supports" for row in all_rows)


def test_evidence_comparison_marks_missing_assessments_inconclusive():
    original = ClaimView(text=ORIGINAL, language="en", script="Latin")
    variant = VariantResult(
        id="t1", text=TAMIL, language="ta", script="Tamil", kind="translation",
        origin="provided", expected="equivalent", relationship="equivalent",
    )
    assert clasp_service.align_evidence(original, variant).status == "inconclusive"
