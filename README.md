# VERITAS — Verification and Evidence-based Real-time Information Trust Assessment System

> Independent news verification. No assumptions.

For the full architecture, API, configuration, privacy, and deployment guide, see [PROJECT.md](PROJECT.md).

## Quick Start

### Backend (FastAPI + Python)

On Windows, run the backend from a regular PowerShell window with outbound HTTPS access to Groq.

```bash
cd backend
py -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
# Edit .env and set GROQ_API_KEY
py start.py
```

Backend runs on http://127.0.0.1:8000

### Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on http://localhost:5173

---

## Project Structure

```
Veritas/
├── backend/
│   ├── main.py                          # FastAPI app (all routes)
│   ├── start.py                         # Startup script (loads .env)
│   ├── requirements.txt
│   ├── .env                             # GROQ_API_KEY (never commit)
│   ├── models/                          # ML model files (not included)
│   │   └── {task}_model.joblib          # Place trained sklearn models here
│   │   └── {task}_vectorizer.joblib
│   └── src/
│       ├── services/
│       │   ├── groq_service.py          # Groq API integration
│       │   ├── ai_detection_service.py  # Groq AI-origin detection
│       │   ├── ocr_service.py           # Local Tesseract OCR
│       │   ├── provider_manager.py      # Groq provider & language routing
│       │   └── analysis_schemas.py      # Shared Pydantic schemas
│       ├── inference/engine.py          # ML classifier (sklearn)
│       └── input_processing/
│           ├── url_extractor.py         # Safe URL fetching (SSRF-protected)
│           └── image_ocr.py             # Image validation & OCR wrapper
└── frontend/
    ├── src/
    │   ├── pages/
    │   │   ├── LandingPage.jsx          # Input (text/URL/image)
    │   │   ├── WorkspacePage.jsx        # Pipeline progress
    │   │   └── ResultsPage.jsx          # Full results display
    │   ├── components/
    │   │   ├── Navbar.jsx
    │   │   ├── CredibilityMeter.jsx     # Animated score ring
    │   │   ├── ClaimCard.jsx
    │   │   ├── SourceCard.jsx
    │   │   ├── PipelineSteps.jsx
    │   │   ├── VerdictBadge.jsx
    │   │   └── Notice.jsx
    │   └── services/
    │       ├── api.js                   # API client
    │       └── history.js               # localStorage history
    └── dist/                            # Production build
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Liveness check |
| GET | `/ready` | Model readiness status |
| POST | `/api/v1/analyze-text` | Groq claim analysis |
| POST | `/api/v1/predict` | ML classification |
| POST | `/api/v1/extract-url` | Fetch article from URL |
| POST | `/api/v1/extract-image` | OCR image upload |
| POST | `/api/v1/transcribe-audio` | Transcribe an audio upload in English, Tamil or Hindi |
| POST | `/api/v1/clasp/evaluate` | Compare a factual claim across four languages and controlled perturbations |

### CLASP Evaluation Lab

Open **CLASP Evaluation Lab** in the workspace sidebar to compare one claim in English, Tamil, Hindi, and Tanglish. The lab can generate missing translations and controlled perturbations and independently check each claim using configured evidence retrieval. See the [CLASP implementation and evaluation report](research/clasp/REPORT.md) for the API, metric formulas, benchmark results, and local commands.

### Audio Investigation

Open **New Investigation → Audio Investigation** to drop an audio file or record with your microphone. Recording requires browser permission on HTTPS or localhost. WAV, MP3, M4A, OGG and WebM are accepted up to 20 MiB and five minutes.

The backend uses PyAV (installed with `backend/requirements.txt`) to decode and check the clip before sending it to Groq's Whisper Large V3 speech-to-text endpoint. Transcription uses the server's existing `GROQ_API_KEY`. The reviewed transcript goes through the existing claim-analysis endpoint. Browser history stores only the reviewed transcript, report, and audio metadata.

Clients can send raw audio bytes as `application/octet-stream` to `POST /api/v1/transcribe-audio?format=wav&language=en`. A successful response contains `transcript`, `language`, and `duration_seconds`.

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `GROQ_API_KEY` | ✅ Yes | Groq API key |
| `GROQ_MODEL` | No | Default: `qwen/qwen3.8-27b` |
| `OPENROUTER_API_KEY` | For fallback | Server-side OpenRouter key |
| `OPENROUTER_MODEL` | For fallback | Specific OpenRouter chat model ID that supports JSON object responses |
| `OPENROUTER_BASE_URL` | No | Defaults to `https://openrouter.ai/api/v1` |
| `LLM_PRIMARY_PROVIDER` | No | Defaults to `groq` |
| `LLM_FALLBACK_ENABLED` | No | Defaults to `true` when both OpenRouter settings are present |
| `EVIDENCE_SEARCH_PROVIDER` | No | `brave` for broad web coverage or `wikipedia` for encyclopedia extracts. A Brave key selects Brave when this setting is omitted. |
| `BRAVE_SEARCH_API_KEY` | Brave only | Server-side key with access to the Brave Search LLM Context API. |

### Chat provider fallback

Each chat operation starts with Groq. A rate limit, temporary service error, dropped connection, or timeout can send that operation to the configured OpenRouter model. The next operation starts with Groq again. Both providers use JSON object responses, and VERITAS checks the configured OpenRouter model for response formatting support before sending chat data. OpenRouter can still reject a completion because of account permissions, quota, or endpoint availability. [OpenRouter model metadata](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties) · [OpenRouter provider routing](https://openrouter.ai/docs/guides/routing/provider-selection)

The API includes `provider_operations` with the provider, model, fallback flag, and primary failure category for each chat operation. A failed operation also reports an error code. Groq Whisper remains the audio transcription provider. Reviewed audio transcripts can use chat fallback during claim analysis.

CLASP API requests can set `pinned_provider` to `groq` or `openrouter`. The benchmark pins both its baseline and CLASP to one provider. Use `clasp_benchmark.py --provider openrouter` to select OpenRouter explicitly. The benchmark defaults to Groq.

OpenRouter `:free` variants have per-minute and daily caps. Check the current limits for the selected model and account. [OpenRouter free-model limits](https://openrouter.ai/collections/free-models)

### Evidence retrieval

Text, URL, Image and Audio investigations all submit text to the existing analysis endpoint. The chat model extracts factual claims in the original language. The configured search provider retrieves passages and attribution for those claims, and the chat model assesses each retrieved source separately. Tamil and Hindi searches can also use an English query to broaden coverage.

Set `EVIDENCE_SEARCH_PROVIDER=wikipedia` in `backend/.env` to use Wikimedia without a separate key. Its encyclopedia extracts are attributed as secondary sources. Use Brave for broader coverage, including first-hand sources. If retrieval is unconfigured or fails, the report shows the corresponding state and unresolved claims stay uncertain. Search providers receive claim-derived queries, and the chat provider receives the retrieved passages for assessment.

The analysis response includes `evidence_report`, `evidence_status`, and `evidence_items`. Direct evidence from qualifying first-hand sources or Wikipedia can support or refute a claim. Empty search results, limited or conflicting evidence, and failed retrieval all leave a claim Unverified. The evidence status identifies which condition occurred. The overall percentage measures the share of claims supported and is available when every claim is supported or refuted. Clients should check `credibility_score_available` and `confidence_available` before displaying the legacy numeric fields. Publication dates are included when the provider supplies them. Retrieved passages are saved in the browser with each report.

### Tanglish input

In Text Investigation, choose **Tanglish** under **Input language** for Tamil written using English letters. **Auto Detect** screens for Latin-script Tamil cues and uses Groq to interpret likely Tanglish. **Report Language** controls the report separately and supports English, Tamil, and Hindi. The report and its saved history entry include the original Tanglish text and its English interpretation.

`POST /api/v1/analyze-text` accepts optional `input_lang` values `auto`, `en`, `ta`, `hi`, or `tanglish`. Tanglish responses add a `tanglish` object with `detected_language`, `original_text`, `normalized_text`, estimated `confidence`, and `needs_clarification`. A clarification response uses HTTP 422 and `tanglish_clarification_required`. It includes the original text and any English interpretation available. An English query goes to the existing evidence retriever, with Tamil and Hindi queries available when that search yields no usable passages. Translation supplies the text to check. Retrieved evidence determines the verdict.

---

## Security

- **API key**: Read server-side only from env. Never exposed to frontend.
- **SSRF protection**: URL fetcher blocks private IPs (127.x, 10.x, 192.168.x, etc.)
- **Prompt injection**: Input sanitized (control chars stripped) before LLM analysis
- **File uploads**: MIME validated, 10MB max, no path traversal
- **Error responses**: No stack traces, file paths, or internal details exposed
- **Request limits**: 48KB text, 10MB image max

---

## ML Models

Place trained sklearn models in `backend/models/`:
- `fever_claim_model.joblib` + `fever_claim_vectorizer.joblib`
- `liar_statement_model.joblib` + `liar_statement_vectorizer.joblib`  
- `tamil_xfact_model.joblib` + `tamil_xfact_vectorizer.joblib`

If models are absent, the API reports `model_unavailable` (not fake results).

---

## Running Tests

```bash
cd backend
.venv\Scripts\python.exe -m pip install pytest
.venv\Scripts\python.exe -m pytest tests/ -v
```

Run the Groq integration tests with `-m live`. Set `RUN_WIKIPEDIA_LIVE=1` to include the Wikipedia integration tests.
