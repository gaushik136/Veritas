# CLASP Evaluation Lab

CLASP measures whether factual meaning and evidence assessments remain consistent when the same claim is expressed in English, Tamil, Hindi, or Tanglish. It also tests whether controlled changes to the proposition are detected.

## Architecture

1. The React lab submits one claim to `POST /api/v1/clasp/evaluate`. The FastAPI route bounds the JSON body at 32 KiB. Claim and variant text are limited to 420 characters.
2. The backend identifies the language and script, reuses the Tanglish normalizer when applicable, and asks the configured Groq model to identify one checkable proposition. The representation records subject, predicate, object, polarity and scope, dates, quantities, location, attribution, and uncertainty.
3. CLASP accepts translations and fills missing languages. By default it requests two paraphrases and one controlled change per applicable target. The targets cover negation, subject, location, date, quantity, and predicate. An API client can supply up to eight perturbations through the `perturbations` array. Each entry has `text`, `language`, `kind` (`preserving` or `changing`), and optional `target`.
4. A separate model call classifies each candidate using mutual entailment. The candidate order is shuffled and its family, expected label, and target are withheld. The judge returns a semantic relation, its own representation of the candidate, and changed fields. Wrong-script, duplicate, missing, and unassessable candidates are visible in the report.
5. The existing evidence verifier retrieves and assesses passages independently for each interpretable wording. It searches in the supplied language, or English after Tanglish interpretation. Tamil and Hindi claims can also supply independently derived English keywords to broaden source coverage. CLASP compares relationships on shared canonical source URLs for equivalent pairs. A changed proposition gets its own evidence assessment.
6. The lab displays the original and variants, semantic drift, evidence and source links, a relationship graph, a perturbation chart, and metrics with coverage counts. The UI displays results returned by the backend.

The Groq client, model configuration, Tanglish interpretation, retrieval providers, source assessment, and verification rules are shared with VERITAS. The feature adds no model dependency or training step. Lab submissions are separate from investigation history and the research dataset.

## Metrics

Every rate is `numerator / denominator`. The denominator counts eligible pairs with the required observations. `eligible − denominator` is the number omitted, and an empty denominator yields `null`. Runtime targets are the submitted or intended relationships. The benchmark grades fixed, manually assigned relationships and uses those labels to select its evidence and stability pairs.

| Measure | Numerator | Denominator |
| --- | --- | --- |
| Cross-lingual semantic consistency | Translations classified as equivalent | All original–translation pairs classified as equivalent or changed |
| Meaning-preserving stability | Equivalent-intent translation or paraphrase pairs with the same supported or refuted verdict | Equivalent-intent pairs with two resolved verdicts and, in the lab, a model judgement of equivalence |
| Meaning-changing sensitivity | Changed-intent pairs classified as changed | Changed-intent pairs classified as equivalent or changed |
| Evidence alignment consistency | Equivalent pairs where every comparable shared source has the same relationship | Equivalent pairs with at least one comparable shared canonical URL. The lab uses model equivalence and the benchmark uses the reference label |
| Negation preservation | Lab pairs that retain polarity for a translation or paraphrase or flip it for a negation probe. The benchmark requires both absolute polarity labels to match | Translation, paraphrase, and explicit negation-probe pairs with affirmative or negative polarity on both sides |
| Semantic-equivalence accuracy | Benchmark predictions matching the label | Pairs with an equivalent or changed prediction. A second rate uses all eligible pairs and counts abstentions as misses |
| Target slot detection | Changed probe predictions whose drift includes the annotated target | Annotated changed probes with a determinate prediction |
| Reference evidence accuracy | Predicted relationship agreeing with the annotated relationship to the named reference URL | Eligible variants for which that URL was retrieved and assessed |

Resolved verdicts require supported or refuted with retrieval status `retrieved`. Partial, unavailable, conflicting, and no-support assessments therefore cannot inflate verdict agreement. In the lab, the verifier's legacy `fake` verdict for a completed search with no supporting evidence appears as unresolved with its evidence status. Shared source comparisons exclude incomplete assessments and source pairs where both relationships are insufficient. A usable search with different returned URLs records a coverage gap. Agreement on a shared URL measures consistency of the relationship labels, which can include neutral. Label correctness and exact passage equivalence require separate scoring.

## Dataset and experiment

The dataset contains six original claims, one each for science, space research, government announcements, public health, technology, and general news. Every record stores the original language and four representations, two paraphrases, two controlled changes, polarity, and a reference source. The variant families supply the semantic label. Equivalent variants inherit the original polarity and reference relationship. Changed examples carry individual labels, including a date perturbation whose changed claim is still supported by the same source.

There are 42 labelled comparisons across 18 translations, 12 paraphrases, and 12 changes. Originals appear in all four languages. The labels were hand-authored and the reference evidence was checked against NIST, ISRO, India's Press Information Bureau, WHO, Python.org, and Nobel Prize records. Independent native-speaker and annotator review remains pending. [Dataset and reference links](../../backend/tests/data/clasp_evaluation.json)

The runner first analyzes each original through the ordinary VERITAS text investigation. It then sends the original and fixed variants through CLASP and reports all three comparison arms. It records the model, evidence provider, per-language and per-arm rates, baseline verdicts, abstentions, and failure reasons. This design measures the semantic classifier on supplied probes. The lab's generated probes need a separate human-labelled experiment to measure generation quality.

### Live benchmark results

All six cases completed with `qwen/qwen3.8-27b` and the Wikipedia evidence adapter. The run used 12 seconds between experiment stages and at least nine seconds between CLASP completions, with bounded retries for provider throttling.

| Measure | Correct or agreeing / comparable | Eligible |
| --- | ---: | ---: |
| Semantic-equivalence accuracy on determinate predictions | 41 / 41 | 42 |
| Semantic-equivalence accuracy with abstentions counted as misses | 41 / 42 (97.6%) | 42 |
| Cross-lingual semantic consistency | 18 / 18 | 18 |
| Meaning-preserving stability | 6 / 6 | 30 |
| Meaning-changing sensitivity | 11 / 11 | 12 |
| Target slot detection | 9 / 11 (81.8%) | 12 |
| Evidence alignment consistency | 8 / 8 | 30 |
| Negation preservation | 27 / 33 (81.8%) | 34 |
| Reference evidence accuracy | — | 41 |

The paraphrase arm classified 12 of 12 variants as equivalent. Two translation pairs and four paraphrase pairs had resolved verdicts on both sides, and all six agreed. Eight equivalent pairs had comparable shared-source assessments, four had no shared URL, and 18 were inconclusive. The Wikipedia adapter returns Wikipedia URLs, so none of the benchmark's 41 labelled reference relationships to external URLs could be graded in this run.

The ordinary investigation baseline produced one directly resolved original verdict, supporting the speed-of-light claim. CLASP agreed on that verdict and also supported the Chandrayaan-3 original. Three baseline evidence reviews were rate-limited, the Python case had no supporting passage in the completed review, and the Nobel Prize case yielded no extracted claim. Only one original had a directly resolved verdict in both pipelines.

| Variant language | Semantic accuracy | Verdict stability | Change sensitivity | Negation | Evidence alignment |
| --- | ---: | ---: | ---: | ---: | ---: |
| English | 13/13 (13) | 3/3 (9) | 4/4 (4) | 8/10 (10) | 5/5 (9) |
| Tamil | 11/11 (11) | — (9) | 3/3 (3) | 7/9 (9) | — (9) |
| Hindi | 9/9 (9) | 1/1 (7) | 2/2 (2) | 7/8 (8) | — (7) |
| Tanglish | 8/8 (9) | 2/2 (6) | 2/2 (3) | 5/6 (7) | 3/3 (6) |

The language table shows successes over comparable pairs, with eligible counts in parentheses. A dash denotes zero comparable pairs. The [raw benchmark results](results.json) include individual predictions and evidence statuses.

### Observed failure cases

- The Tanglish negation of the speed-of-light claim required clarification. Its semantic and polarity comparisons abstained. The Tamil and Hindi translations were semantically equivalent, but their searches returned no usable passages.
- The Hindi Chandrayaan-3 translation was semantically equivalent and produced conflicting evidence. Its retrieved sources had no URL in common with the original Tanglish search. The ordinary VERITAS baseline for the Tanglish original also reported a rate-limited evidence assessment.
- Qwen detected the change from the Indian government to the Canadian government and labelled it as attribution. The reference label was subject. It detected the WHO emergency-status polarity change and labelled it as object. The reference label was negation.
- The model assigned affirmative polarity to the WHO original, whose label was negative because the attributed assertion says COVID-19 was no longer an international public health emergency. The scope error affected six scored pairs even though their semantic-equivalence decisions matched their labels.
- The weaker Python release-date statement was correctly classified as semantically changed. The reference release page also supports it. The configured Wikipedia search failed to establish that support.

## Frontend screenshots

- [Claim input and optional translations](lab-input.png)
- [Metrics, relationship graph, perturbation chart, and comparison panels](lab-results.png)
- [Expanded proposition and evidence view](lab-evidence.png)

The result and evidence screenshots replay the recorded live `vacuum-light` benchmark response in the lab. The displayed rates apply to that single claim and show their comparable and omitted pairs.

## Verification

- The backend suite passed 115 non-live tests, including 12 CLASP regression tests for generated and supplied variants, blind judging, independent evidence checks, rate-limit handling, and denominators.
- The three live Wikipedia retrieval tests passed in English, Tamil, and Hindi.
- The three live Groq integration tests passed across two runs. The Hindi test passed on an isolated rerun after HTTP 429 in the combined run.
- A live HTTP generation check returned 200 for the claim that Earth orbits the Sun. CLASP classified a generated paraphrase as equivalent, identified two factual changes, and requested changes only to applicable fields. It reported one duplicate and three rate-limited comparisons as inconclusive.
- The Vite production build succeeded. Vite reported that the main application chunk exceeds its 500 kB warning threshold. The lab loads as its own chunk.
- A browser smoke test rendered all eight claim cards from the recorded response. The local Vite proxy reached FastAPI and returned HTTP 422 for a blank CLASP claim.

## Known limitations

- The generator and judge share Qwen. Related errors can create a misleading impression of stability. The fixed corpus gives the judge labelled inputs but still covers only six originals and four language varieties.
- Script detection is heuristic. English and Tanglish share Latin script, and the existing normalizer can abstain when transliteration, negation, or number formatting is unclear.
- Search index coverage, available snippets, and provider throttling affect evidence coverage. Distinct publishers or language editions can contain substantively equivalent evidence at different URLs. The shared-source metric needs a common URL to compare them.
- Classification is stochastic and retrieval is live. Repeat runs can change retrieval results, abstentions, and scores. Estimating an accuracy improvement over the production investigation would require a larger benchmark with comparable evidence coverage.

## Running locally

Follow the backend and frontend setup in the [VERITAS quick start](../../README.md#quick-start). Set `GROQ_API_KEY` in `backend/.env` and use the existing model setting. Set `EVIDENCE_SEARCH_PROVIDER=wikipedia` for the benchmark's retrieval provider. With both servers running, sign in to the local workspace and open **CLASP Evaluation Lab** at `/research/clasp`.

Run from `backend` in PowerShell.

```powershell
.\.venv\Scripts\python.exe -B -m pytest -p no:cacheprovider -m 'not live'
.\.venv\Scripts\python.exe -B clasp_benchmark.py --delay 12 --completion-delay 9 --output clasp-results.json
```

The benchmark writes results after each case. Use repeatable `--case` flags to run a subset. Budget Groq calls according to the configured model's quotas.

Run the production build from `frontend`.

```powershell
npm.cmd run build
```

The API accepts the same claim without opening the lab.

```powershell
$request = @{
    claim = 'Chandrayaan-3 soft-landed on the Moon on 23 August 2023.'
    input_lang = 'en'
    include_evidence = $true
} | ConvertTo-Json
Invoke-RestMethod http://127.0.0.1:8000/api/v1/clasp/evaluate -Method Post -ContentType application/json -Body $request
```

## Files

| Area | Files |
| --- | --- |
| API and shared client | `backend/main.py`, `backend/src/services/groq_service.py` |
| CLASP service | `backend/src/services/clasp_service.py`, `clasp_schemas.py`, `clasp_metrics.py` |
| Regression and benchmark | `backend/tests/test_clasp.py`, `backend/tests/data/clasp_evaluation.json`, `backend/clasp_benchmark.py` |
| Frontend | `frontend/src/pages/ClaspPage.jsx`, `frontend/src/styles/clasp.css`, `frontend/src/App.jsx`, `frontend/src/components/AppShell.jsx`, `frontend/src/services/api.js`, `frontend/src/services/i18n.js` |
| Documentation and artifacts | `README.md`, `research/clasp/REPORT.md`, `research/clasp/results.json`, screenshots in `research/clasp` |
