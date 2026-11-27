# VERITAS — Verification and Evidence-based Real-time Information Trust Assessment System

> Independent news verification. No assumptions.

For the full architecture, API, configuration, privacy, and deployment guide, see [PROJECT.md](PROJECT.md).

## Quick Start

### Backend (FastAPI + Python)

```bash
cd backend
py -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
# Edit .env — set your LLM_API_KEY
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
| `EVIDENCE_SEARCH_PROVIDER` | No | `brave` for broad web coverage or `wikipedia` for encyclopedia extracts. A Brave key selects Brave when this setting is omitted. |
| `BRAVE_SEARCH_API_KEY` | Brave only | Server-side key with access to the Brave Search LLM Context API. |

### Evidence retrieval

Text, URL, Image and Audio investigations all submit text to the existing analysis endpoint. Groq extracts factual claims in the original language. The configured search provider retrieves passages and attribution for those claims, and Groq assesses each retrieved source separately. Tamil and Hindi searches can also use an English query to broaden coverage.

Set `EVIDENCE_SEARCH_PROVIDER=wikipedia` in `backend/.env` to use Wikimedia without a separate key. Its encyclopedia extracts provide secondary context. Use Brave for broader coverage, including first-hand sources. If retrieval is unconfigured or fails, the report shows the corresponding state and unresolved claims stay uncertain. Search providers receive claim-derived queries, and Groq receives the retrieved passages for assessment.

The analysis response retains its existing fields and adds `evidence_report`, `evidence_status`, and `evidence_items`. A decisive verdict requires a strong, directly relevant first-hand passage in a completed review. Conflicting passages leave the claim uncertain. The overall percentage measures the share of claims supported and is available only when every claim has a decisive verdict. Clients should check `credibility_score_available` and `confidence_available` before displaying the legacy numeric fields. Publication dates are included when the provider supplies them. Retrieved passages are saved in the browser with each report.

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
.venv\Scripts\python.exe -m pytest tests/ -v
```
