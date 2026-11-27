# VERITAS Project Guide

VERITAS (Verification and Evidence-based Real-time Information Trust Assessment System) is a web application for reviewing news text and claims. Users can paste text, submit an article URL, or upload an image containing text. The application extracts text when needed, requests a Gemini analysis, optionally runs local scikit-learn classifiers, and saves the resulting report in browser storage.

This guide documents the project as it is implemented in this repository. Model-generated fact checks and authorship assessments are signals for review, not authoritative determinations.

## Contents

- [What the application does](#what-the-application-does)
- [Architecture](#architecture)
- [Analysis flow](#analysis-flow)
- [Repository layout](#repository-layout)
- [Requirements and setup](#requirements-and-setup)
- [Configuration](#configuration)
- [HTTP API](#http-api)
- [Local classifiers](#local-classifiers)
- [Storage and privacy](#storage-and-privacy)
- [Security and limits](#security-and-limits)
- [Deployment](#deployment)
- [Tests and troubleshooting](#tests-and-troubleshooting)
- [Known limitations](#known-limitations)

## What the application does

- Accepts article text directly, extracts readable text from a URL, or transcribes text from a PNG, JPEG, or WebP image.
- Sends extracted or submitted text to Google's Gemini API for a structured claim review, summary, credibility score, and suggested sources.
- Requests a separate Gemini-based linguistic assessment of whether the input may be AI-generated.
- Can run optional local sklearn classifiers for the FEVER, LIAR, and Tamil X-Fact task identifiers when their model artifacts are installed.
- Displays claims, verdicts, sources, scores, and analysis history in a React interface.

## Architecture

```text
Browser (React + React Router)
  ├── text / URL / image input
  ├── analysis results and history in localStorage
  └── JSON and multipart requests
          │
          ▼
FastAPI backend
  ├── URL fetch and HTML parsing
  ├── image validation and Gemini Vision transcription
  ├── Gemini claim analysis and AI-origin assessment
  ├── optional local sklearn inference
  └── optional serving of frontend/dist for a unified deployment
          │
          ├── Google Gemini API (requires server-side key)
          └── Local joblib model/vectorizer files (optional)
```

The frontend is a Vite-built single-page React app. In development, Vite proxies `/api`, `/health`, and `/ready` to `http://127.0.0.1:8000`. In production, `VITE_API_BASE_URL` can point the browser to a separately hosted backend. FastAPI also serves `frontend/dist` if that directory exists at startup, which supports a combined service.

## Analysis flow

1. The landing page validates the selected input. Text is limited in the UI to 10,000 characters.
2. For a URL, the backend fetches and parses the page. For an image, it validates the image and asks Gemini Vision to transcribe it. The browser requires extracted text before continuing.
3. The frontend calls `POST /api/v1/analyze-text` and `POST /api/v1/detect-ai` for the same text.
4. It requests predictions for all three classifier tasks using up to the first 5,000 characters. Missing model files produce per-task errors; they do not generate fallback labels.
5. The frontend stores a report, including successful results and errors, in localStorage, then opens the results page.

Gemini analysis asks the model to produce 2–5 claims, supported/refuted/unverified verdicts, evidence, source links, a summary, and a credibility score. The server checks the response shape and that source URLs begin with `http://` or `https://`; it does not fetch or independently verify those cited sources. URL extraction fetches the user-supplied article page; that is separate from source verification.

## Repository layout

```text
.
├── PROJECT.md                     # This project guide
├── README.md                      # Short setup and feature summary
├── DEPLOYMENT_RENDER.md           # Render deployment walkthrough
├── render.yaml                    # Render Blueprint configuration
├── start-backend.bat              # Windows backend launcher
├── start-frontend.bat             # Windows frontend launcher
├── backend/
│   ├── main.py                    # FastAPI app, routes, CORS, static SPA serving
│   ├── start.py                   # Loads backend/.env and starts local Uvicorn
│   ├── requirements.txt            # Python dependencies
│   ├── trace_verification.py       # Manual end-to-end trace script
│   ├── tests/test_api.py           # API tests
│   └── src/
│       ├── inference/engine.py     # Optional joblib sklearn inference
│       ├── input_processing/
│       │   ├── url_extractor.py    # URL validation, fetch, HTML extraction
│       │   └── image_ocr.py        # Pillow validation and Gemini Vision OCR
│       └── services/
│           ├── gemini_service.py   # Gemini fact-check request and parsing
│           └── ai_detection_service.py # Gemini-based AI-origin assessment
└── frontend/
    ├── package.json               # Vite scripts and React dependencies
    ├── vite.config.js              # Dev server and backend proxies
    ├── public/                    # Public static assets
    └── src/
        ├── App.jsx                 # Client routes
        ├── pages/                  # Landing, workspace, results, history
        ├── components/             # Result cards, charts, navigation, notices
        ├── services/api.js         # Backend API client
        ├── services/history.js     # localStorage report history
        └── styles/global.css       # Application styling
```

`frontend/dist` is generated by the Vite production build and is not the source of truth for frontend code.

## Requirements and setup

Prerequisites: Python 3.11 is the documented deployment target; Node.js 20 is documented for the frontend build. npm and pip are needed to install dependencies. Gemini-backed features also require network access and a Google Gemini API key.

### Windows quick start

From the repository root, run `start-backend.bat` and `start-frontend.bat` in separate terminals. The backend launcher creates `backend/.venv` and installs Python requirements on first run. The frontend launcher runs `npm install` if `frontend/node_modules` is missing.

Or run the steps manually:

```powershell
# Terminal 1
cd backend
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
# Create backend/.env and set LLM_API_KEY (see Configuration)
.venv\Scripts\python.exe start.py

# Terminal 2
cd frontend
npm install
npm run dev
```

The backend listens on `http://127.0.0.1:8000`; the frontend listens on `http://localhost:5173`.

### Production frontend build

```bash
cd frontend
npm install
npm run build
```

The generated site is written to `frontend/dist`.

## Configuration

Create `backend/.env` for local backend secrets. Do not commit API keys.

| Variable | Required | Purpose |
|---|---:|---|
| `LLM_API_KEY` | For Gemini features | Google Gemini API key. The code also accepts `GEMINI_API_KEY`. This key stays on the backend. |
| `LLM_PROVIDER` | No | Present in deployment examples; the implementation currently calls Gemini directly and does not use this setting to select providers. |
| `ALLOWED_ORIGINS` | No | Comma-separated browser origins to add to the built-in development origins; `*` enables wildcard CORS without credentials. |
| `VITE_API_BASE_URL` | Only for separate frontend hosting | Backend base URL compiled into the frontend build. Leave unset for same-origin hosting or local Vite proxy use. |
| `PORT` | Hosting platform | Port used by `main.py` when run directly; Render's Uvicorn command also uses `$PORT`. |
| `HOST` | No | Host used by `main.py` when run directly; defaults to `0.0.0.0`. |

The backend loads environment variables from the process environment and has a small `.env` fallback loader. Keep production secrets in the hosting provider's secret/environment settings.

## HTTP API

All application endpoints are served by FastAPI. JSON errors generally use `{"error":{"code":"...","message":"..."}}`.

| Method and path | Input | Success response / purpose |
|---|---|---|
| `GET /health` | — | Liveness: `{"status":"ok","service":"VERITAS API"}`. |
| `GET /ready` | — | Readiness fields: `status`, loaded `ml_tasks`, and `gemini_configured`. Returns 503 if the classifier engine cannot initialize. It does not prove the Gemini key works. |
| `POST /api/v1/analyze-text` | JSON `{ "text": "..." }` | Claim analysis object: `claims`, `sources`, `summary`, `credibility_score`, `language`, `model_used`, `tokens_used`, `analysis_time_ms`. |
| `POST /api/v1/detect-ai` | JSON `{ "text": "..." }` | `verdict`, `ai_probability`, `confidence`, `indicators`, `explanation`, `model_used`, `analysis_time_ms`. |
| `POST /api/v1/predict` | JSON `{ "task": "fever_claim", "text": "..." }` | Prediction: `task`, `label`, `confidence`, `all_scores`, and `model_version`; requires model files for that task. |
| `POST /api/v1/extract-url` | JSON `{ "url": "https://..." }` | `extraction_status`, `original_url`, `canonical_url`, `article_title`, `publisher`, `extracted_text`, `detected_language`, and `warnings`. |
| `POST /api/v1/extract-image` | multipart form with one `file` (or `image`) | `extraction_status`, sanitized `filename`, `extracted_text`, `detected_language`, and `warnings`. |

Text request bodies are capped at 48 KiB and text fields at 10,000 characters. URL strings are limited to 2,048 characters. Image uploads accept PNG, JPEG, and WebP up to 10 MiB. See `backend/main.py` and the input-processing modules for current response handling and error codes.

Example:

```bash
curl -X POST http://127.0.0.1:8000/api/v1/analyze-text \
  -H "Content-Type: application/json" \
  -d '{"text":"Paste a news article or claim here."}'
```

## Local classifiers

The inference engine looks in `backend/models/` for a model and vectorizer pair per task:

| Task | Model file | Vectorizer file |
|---|---|---|
| `fever_claim` | `fever_claim_model.joblib` | `fever_claim_vectorizer.joblib` |
| `liar_statement` | `liar_statement_model.joblib` | `liar_statement_vectorizer.joblib` |
| `tamil_xfact` | `tamil_xfact_model.joblib` | `tamil_xfact_vectorizer.joblib` |

Both files must be present and loadable. The engine transforms the text, calls `predict_proba`, and returns the predicted class and per-class scores. No trained artifacts are included in this repository, so `/ready` can report an empty `ml_tasks` list and `/predict` returns `model_unavailable` until files are supplied. Only use trusted joblib artifacts, because loading serialized Python objects can execute code.

## Storage and privacy

Analysis history is stored in the browser's localStorage under `veritas:history`, with a maximum of 50 entries. Each entry can include the submitted text (inside report metadata), Gemini claims and sources, classifier results, AI-origin assessment, and errors. Clearing site data or using the History page's clear action removes the local history. There is no server-side user account or database in this repository.

URL and image inputs are sent to the VERITAS backend. The backend sends text to Gemini for analysis and sends image bytes to Gemini Vision for transcription. Review Google's API terms and your deployment's privacy requirements before submitting sensitive content.

## Security and limits

- URL fetching validates URLs and blocks private/local network destinations to mitigate server-side request forgery (SSRF). Use the URL extractor's current validation behavior as the source of truth.
- Uploaded image bytes are decoded and format-checked with Pillow; the filename is reduced to a basename and control characters are sanitized.
- Gemini credentials are read server-side. Frontend configuration should contain only the backend URL, never the API key.
- Input text is stripped of control characters before Gemini requests. Request sizes and field lengths are bounded.
- The API returns structured error objects and avoids returning Python tracebacks in ordinary error paths.
- AI-origin classification is an LLM judgment based on linguistic patterns, not a dependable way to establish authorship. It returns `uncertain` for short text or service failures.
- Credibility scores, claim verdicts, evidence, and citation links are model-generated. Treat them as leads to check, especially for high-impact decisions.

## Deployment

`DEPLOYMENT_RENDER.md` describes a combined Render web service and separate frontend/backend services. `render.yaml` currently defines a Python web service that installs `backend/requirements.txt` and starts Uvicorn from `backend`. It does not build the frontend; the combined deployment requires building `frontend/dist` as part of its build command. For separate hosting, set `VITE_API_BASE_URL` at frontend build time and configure backend CORS with the frontend origin. Confirm the Render settings against the checked-in Blueprint before deploying, because the walkthrough and Blueprint have different build configurations.

## Tests and troubleshooting

Run the API tests from `backend` after installing requirements and a test client dependency if it is not already installed:

```bash
python -m pytest tests/ -v
```

`backend/trace_verification.py` is a manual integration trace. It makes live Gemini and URL-fetch requests, so it requires a working Gemini key and network access; it also contains assumptions about model readiness that may not hold in every environment.

Common checks:

- **Gemini says key missing:** set `LLM_API_KEY` in `backend/.env` or in the backend process environment, then restart the backend.
- **Frontend cannot connect:** confirm the backend is on port 8000, or set `VITE_API_BASE_URL` and rebuild the frontend for separate hosting.
- **`model_unavailable`:** install the matching model/vectorizer files under `backend/models/`; Gemini analysis is independent of those classifiers.
- **URL extraction fails:** some publishers block automated requests or render article text with JavaScript/paywalls; paste the article text instead.
- **Image extraction returns no text:** upload a clear PNG, JPEG, or WebP with legible text and ensure Gemini credentials/network access are configured.

## Known limitations

- No backend persistence, authentication, or multi-user history is implemented; history is local to one browser profile.
- The Gemini analysis prompt requests source URLs, but the implementation does not independently retrieve those links or establish that the cited page supports a verdict.
- Article extraction relies on HTTP retrieval and HTML metadata/content heuristics; it may not work for paywalled or JavaScript-only pages.
- OCR and AI-origin assessment depend on Gemini availability and quota.
- No trained classifier artifacts or model-training pipeline are included.
- CORS has built-in development origins and permits HTTPS `*.onrender.com` origins unless wildcard mode is selected; set explicit origins for other production hosting arrangements.
