import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import groq
import httpx
import pytest
from fastapi.testclient import TestClient

from main import create_app
from src.services.groq_service import EXTRACTION_PROMPT
from src.services.lang_utils import detect_language, may_be_tanglish
from src.services.tanglish_normalizer import NORMALIZATION_PROMPT


CASES = json.loads((Path(__file__).parent / "data" / "tanglish_evaluation.json").read_text(encoding="utf-8"))


def completion(payload):
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(payload, ensure_ascii=False)))],
        usage=SimpleNamespace(total_tokens=15),
    )


def interpretation(normalized_text, *, language="tanglish", clarify=False):
    return completion({
        "detected_language": language, "normalized_text": normalized_text,
        "needs_clarification": clarify, "confidence": 0.83,
    })


@pytest.fixture
def api(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "fixture-key")
    monkeypatch.setenv("GROQ_MODEL", "qwen/qwen3.8-27b")
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "off")
    sdk = Mock()
    monkeypatch.setattr(groq, "Groq", Mock(return_value=sdk))
    with TestClient(create_app()) as client:
        yield client, sdk.chat.completions.create
    if sdk.chat.completions.create.called:
        assert sdk.close.call_count == 1


@pytest.mark.parametrize("case", CASES, ids=[case["id"] for case in CASES])
def test_evaluation_examples_through_analyze_endpoint(api, case):
    client, complete = api
    text = case["input"]
    source = f"  {text}\n"
    expected_language = case["detected_language"]
    tanglish = expected_language == "tanglish"
    screen = tanglish or case["id"] == "english-name-homograph"
    assert may_be_tanglish(text) == screen

    normalized = case["expected_normalized_text"]
    clarify = case["needs_clarification"]
    answers = [interpretation(normalized, clarify=clarify)] if tanglish else []
    if screen and not tanglish:
        answers.append(interpretation(None, language="non_tanglish"))
    if not clarify:
        answers.append(completion({"claims": [{"text": claim} for claim in case["expected_claims"]]}))
    complete.side_effect = answers

    response = client.post("/api/v1/analyze-text", json={"text": source})
    data = response.json()
    assert response.status_code == (422 if clarify else 200), data
    assert complete.call_count == len(answers)
    for call in complete.call_args_list:
        assert call.kwargs["model"] == "qwen/qwen3.8-27b"
    if screen:
        messages = complete.call_args_list[0].kwargs["messages"]
        assert messages[0]["content"] == NORMALIZATION_PROMPT
        assert json.loads(messages[1]["content"]) == {"text": text, "input_language_hint": "auto"}

    if tanglish:
        assert data["tanglish"] == {
            "detected_language": expected_language, "original_text": source, "normalized_text": normalized,
            "confidence": 0.83, "needs_clarification": clarify,
        }
    else:
        assert "tanglish" not in data
        assert detect_language(text) == expected_language
    if clarify:
        assert data["error"]["code"] == "tanglish_clarification_required"
        assert data["original_text"] == source
        assert "claims" not in data
    else:
        extraction_messages = complete.call_args.kwargs["messages"]
        assert extraction_messages[0]["content"].startswith(EXTRACTION_PROMPT)
        assert json.loads(extraction_messages[1]["content"]) == {"text": normalized or text}
        assert data["language"] == ("en" if tanglish else expected_language)
        assert [claim["text"] for claim in data["claims"]] == case["expected_claims"]
        assert data["tokens_used"] == len(answers) * 15


@pytest.mark.parametrize(("source", "bad_translation"), [
    ("India moon la land aagala", "India landed on the Moon."),
    ("India moon la land aachu", "India did not land on the Moon."),
    ("Government announcement pannala", "The government made an announcement."),
    ("Avan varala", "He came."),
    ("Indha news unmai illa", "This news is true."),
    ("Government announcement illai", "There was a government announcement."),
    ("Chandrayaan-3 23 August 2023 la moon la land aachu", "Chandrayaan-3 landed on 23 August 2022."),
    ("Chandrayaan successful ah land aacha?", "Chandrayaan landed successfully."),
])
def test_semantic_loss_requests_clarification_without_extracting(api, source, bad_translation):
    client, complete = api
    complete.return_value = interpretation(bad_translation)
    response = client.post("/api/v1/analyze-text", json={"text": source, "input_lang": "tanglish"})
    assert response.status_code == 422
    assert response.json()["tanglish"] == {
        "detected_language": "tanglish", "original_text": source, "normalized_text": None,
        "confidence": 0.83, "needs_clarification": True,
    }
    complete.assert_called_once()


def test_question_cannot_be_promoted_to_asserted_claim(api):
    client, complete = api
    question = "Did Chandrayaan land successfully?"
    complete.side_effect = [interpretation(question), completion({"claims": [{"text": question}]})]
    response = client.post("/api/v1/analyze-text", json={"text": "Chandrayaan successful ah land aacha?"})
    assert response.status_code == 200
    assert response.json()["tanglish"]["normalized_text"] == question
    assert response.json()["claims"] == []


def test_unreferenced_truth_question_requires_clarification_even_when_model_misses_it(api):
    client, complete = api
    complete.return_value = interpretation("Is this fake news or real?")
    text = "Idhu fake news ah illa real ah?"
    response = client.post("/api/v1/analyze-text", json={"text": text})

    assert response.status_code == 422
    assert response.json()["tanglish"]["normalized_text"] == "Is this fake news or real?"
    assert response.json()["tanglish"]["needs_clarification"] is True
    complete.assert_called_once()


def test_tanglish_extraction_keeps_attribution_and_skips_unnamed_subjects(api):
    client, complete = api
    attributed = "ISRO said Chandrayaan-3 landed on the Moon."
    normalized = f"{attributed} He did not come. Did the rover move?"
    complete.side_effect = [interpretation(normalized), completion({"claims": [
        {"text": "Chandrayaan-3 landed on the Moon."}, {"text": attributed},
        {"text": "He did not come."}, {"text": "Did the rover move?"},
    ]})]
    response = client.post("/api/v1/analyze-text", json={
        "text": "ISRO Chandrayaan-3 moon la land aachu nu sonnanga. Avan varala. Rover move aacha?",
    })

    assert response.status_code == 200, response.json()
    assert [claim["text"] for claim in response.json()["claims"]] == [attributed]


def test_explicit_tanglish_and_separate_report_language(api):
    client, complete = api
    complete.side_effect = [interpretation("I am well."), completion({"claims": []})]
    response = client.post("/api/v1/analyze-text", json={
        "text": "Nalla iruken", "input_lang": "tanglish", "output_lang": "hi",
    })
    assert response.status_code == 200
    assert response.json()["language"] == "hi"
    assert response.json()["tanglish"]["normalized_text"] == "I am well."
    messages = complete.call_args_list[0].kwargs["messages"]
    assert json.loads(messages[1]["content"])["input_language_hint"] == "tanglish"


def test_explicit_non_tanglish_input_bypasses_a_false_positive_cue(api):
    client, complete = api
    complete.return_value = completion({"claims": []})
    response = client.post("/api/v1/analyze-text", json={
        "text": "Aachu published a report in Chennai.", "input_lang": "en",
    })
    assert response.status_code == 200
    assert "tanglish" not in response.json()
    complete.assert_called_once()
    assert complete.call_args.kwargs["messages"][0]["content"] == EXTRACTION_PROMPT


def test_non_tanglish_with_explicit_tanglish_selection_returns_input_error(api):
    client, complete = api
    complete.return_value = interpretation(None, language="non_tanglish")
    text = "The announcement took place in Chennai."
    response = client.post("/api/v1/analyze-text", json={"text": text, "input_lang": "tanglish"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "tanglish_input_mismatch"
    assert response.json()["original_text"] == text
    complete.assert_called_once()


def test_tanglish_rate_limit_preserves_input_and_does_not_retry(api):
    client, complete = api
    complete.side_effect = groq.RateLimitError(
        "Too many requests", response=httpx.Response(429, request=httpx.Request("POST", "https://api.groq.com")),
        body=None,
    )
    text = "India moon la land aachu"
    response = client.post("/api/v1/analyze-text", json={"text": text})
    assert response.status_code == 429
    assert response.json()["error"]["code"] == "rate_limited"
    assert response.json()["original_text"] == text
    complete.assert_called_once()


def test_tanglish_malformed_completion_is_not_an_english_fallback(api):
    client, complete = api
    complete.return_value = completion({"detected_language": "tanglish"})
    text = "India moon la land aagala"
    response = client.post("/api/v1/analyze-text", json={"text": text})
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "tanglish_invalid_response"
    assert response.json()["original_text"] == text
    complete.assert_called_once()


@pytest.mark.parametrize("evidence_language", ["en", "ta", "hi"])
def test_tanglish_uses_existing_multilingual_evidence_pipeline(api, monkeypatch, evidence_language):
    client, complete = api
    monkeypatch.setenv("EVIDENCE_SEARCH_PROVIDER", "wikipedia")
    normalized = "Chandrayaan-3 landed on the Moon on 23 August 2023."
    queries = {"en": "Chandrayaan-3", "ta": "சந்திரயான்-3", "hi": "चंद्रयान-3"}
    passages = {"en": normalized,
                "ta": "சந்திரயான்-3 ஆகஸ்ட் 23, 2023 அன்று நிலவில் தரையிறங்கியது.",
                "hi": "चंद्रयान-3 ने 23 अगस्त 2023 को चंद्रमा पर लैंडिंग की।"}
    lookups = []

    def payload(url, params):
        language = url.split("//", 1)[1].split(".", 1)[0]
        assert params["gsrsearch"] == queries[language]
        lookups.append(language)
        if language != evidence_language:
            return {}
        return {"query": {"pages": [{
            "fullurl": f"https://{language}.wikipedia.org/wiki/Chandrayaan-3",
            "title": queries[language], "extract": passages[language],
        }]}}

    monkeypatch.setattr("src.services.evidence_retrieval._get_payload", payload)
    complete.side_effect = [
        interpretation(normalized),
        completion({"claims": [{"text": normalized, "query": queries["en"],
                                "tamil_query": queries["ta"], "hindi_query": queries["hi"]}]}),
        completion({"items": [{"id": "1.1", "passage": 0, "relationship": "supports", "source_role": "secondary",
                               "directness": "strong", "quote": passages[evidence_language],
                               "explanation": "The passage records the landing on that date."}]}),
    ]
    response = client.post("/api/v1/analyze-text", json={"text": "Chandrayaan-3 23 August 2023 la moon la land aachu"})
    assert response.status_code == 200, response.json()
    assert lookups == ["en", "ta", "hi"][:["en", "ta", "hi"].index(evidence_language) + 1]
    data = response.json()
    assert data["claims"][0]["verdict"] == "supported"
    assert data["claims"][0]["evidence_items"][0]["language"] == evidence_language
    classifier_input = json.loads(complete.call_args.kwargs["messages"][1]["content"])
    assert classifier_input["claims"][0]["claim"] == normalized
    assert classifier_input["claims"][0]["sources"][0]["passages"] == [passages[evidence_language]]
