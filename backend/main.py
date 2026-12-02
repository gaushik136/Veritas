"""VERITAS - Verification and Evidence-based Real-time Information Trust Assessment System.

FastAPI backend providing news analysis via Groq, ML classification, local OCR, and article extraction.
"""
from __future__ import annotations
import os
from pathlib import Path, PurePosixPath
from email import policy
from email.parser import BytesParser
from typing import Any
import re

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from starlette.concurrency import run_in_threadpool

from src.inference.engine import InferenceEngine, InferenceInputError, get_default_engine, SUPPORTED_TASKS
from src.input_processing.image_ocr import ImageOCRError, MAX_UPLOAD_BYTES, extract_image
from src.input_processing.url_extractor import URLExtractionError, extract_article
from src.services.analysis_schemas import AnalysisServiceError, ClaimAnalysisResult, load_env_fallback
from src.services.ai_detection_service import detect_ai_content
from src.services.audio_transcription import AudioTranscript, MAX_AUDIO_BYTES, transcribe_audio
from src.services.clasp_schemas import ClaspReport, ClaspRequest
from src.services.clasp_service import evaluate_clasp
from src.services.provider_manager import analyze_text as provider_analyze_text, provider_status
from src.services.lang_utils import InputLanguage
from src.services.tanglish_normalizer import TanglishInterpretationError

# Ensure environment is loaded on import
load_env_fallback()

DEVELOPMENT_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
MAX_MULTIPART_BYTES = MAX_UPLOAD_BYTES + 64 * 1024
MAX_TEXT_REQUEST_BYTES = 48 * 1024
MAX_CLASP_REQUEST_BYTES = 32 * 1024


class TextRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    text: str = Field(min_length=1, max_length=10_000)


class AnalyzeTextRequest(TextRequest):
    output_lang: str | None = Field(default=None, max_length=10)
    input_lang: InputLanguage = "auto"


class PredictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    task: str = Field(min_length=1, max_length=64)
    text: str = Field(min_length=1, max_length=10_000)


class URLExtractionRequest(BaseModel):
    url: str = Field(min_length=1, max_length=2048)


async def _read_limited(request: Request, limit: int) -> bytes:
    length = request.headers.get("content-length")
    if length:
        try:
            if int(length) > limit:
                raise ValueError("request_too_large")
        except ValueError as exc:
            if str(exc) == "request_too_large":
                raise
            raise ValueError("invalid_content_length") from None
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > limit:
            raise ValueError("request_too_large")
    return bytes(body)


def _err(code: str, msg: str, status: int, **details: Any) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": msg}, **details})


def _service_error(error: AnalysisServiceError, **details: Any) -> JSONResponse:
    if error.provider_operations:
        details["provider_operations"] = [operation.model_dump(mode="json") for operation in error.provider_operations]
    return _err(error.code, str(error), error.status_code, **details)


def create_app(engine_provider=get_default_engine) -> FastAPI:
    app = FastAPI(
        title="VERITAS API",
        version="1.0.0",
        description="Verification and Evidence-based Real-time Information Trust Assessment System",
    )
    app.state.engine_provider = engine_provider

    # Build CORS origins list
    allowed_origins = list(DEVELOPMENT_ORIGINS)
    custom_origins = os.environ.get("ALLOWED_ORIGINS", "")
    if custom_origins:
        if custom_origins.strip() == "*":
            allowed_origins = ["*"]
        else:
            allowed_origins.extend([o.strip() for o in custom_origins.split(",") if o.strip()])

    # If in cloud/production and no specific restriction, allow credentials-safe wildcards or render.com subdomains
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins if allowed_origins != ["*"] else ["*"],
        allow_origin_regex=r"https://.*\.onrender\.com" if allowed_origins != ["*"] else None,
        allow_credentials=True if allowed_origins != ["*"] else False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        too_long = any(e.get("type") == "string_too_long" for e in exc.errors())
        return JSONResponse(
            status_code=413 if too_long else 422,
            content={"error": {"code": "text_too_long" if too_long else "invalid_request",
                               "message": "Text must be non-empty and ≤10,000 characters."}},
        )

    @app.get("/health")
    async def health() -> dict:
        return {"status": "ok", "service": "VERITAS API"}

    @app.get("/ready")
    async def ready(request: Request) -> JSONResponse:
        try:
            engine = request.app.state.engine_provider()
            loaded = list(engine.loaded_tasks)
        except Exception:
            loaded = []
        status = provider_status()
        return JSONResponse(status_code=200, content={
            "status": "ready",
            "ml_tasks": loaded,
            **status,
        })

    @app.post("/api/v1/analyze-text")
    async def analyze_text(request: Request) -> Any:
        if "application/json" not in (request.headers.get("content-type") or "").lower():
            return _err("invalid_content_type", "Send a JSON body with a 'text' field.", 415)
        try:
            raw = await _read_limited(request, MAX_TEXT_REQUEST_BYTES)
        except ValueError:
            return _err("request_too_large", "Request exceeds size limit.", 413)
        try:
            payload = AnalyzeTextRequest.model_validate_json(raw)
        except ValidationError as exc:
            if any(error["loc"] == ("input_lang",) for error in exc.errors()):
                return _err("invalid_input_language", "Choose auto, en, ta, hi, or tanglish as the input language.", 422)
            too_long = any(e.get("type") == "string_too_long" for e in exc.errors())
            return _err("text_too_long" if too_long else "invalid_text",
                        "Text must be non-empty and ≤10,000 characters.", 413 if too_long else 422)
        try:
            result, used_provider = await run_in_threadpool(
                provider_analyze_text, payload.text, payload.output_lang, input_lang=payload.input_lang,
            )
        except TanglishInterpretationError as exc:
            details = {"tanglish": exc.interpretation.model_dump(mode="json")} if exc.interpretation else {}
            return _service_error(exc, original_text=exc.original_text, **details)
        except AnalysisServiceError as exc:
            return _service_error(exc)
        except Exception:
            return _err("analysis_error", "Text analysis could not be completed.", 500)
        data = result.model_dump(mode="json", exclude={"tanglish"} if result.tanglish is None else None)
        data["provider_used"] = used_provider
        return data

    @app.post("/api/v1/clasp/evaluate", response_model=ClaspReport)
    async def clasp_route(request: Request) -> Any:
        if (request.headers.get("content-type") or "").split(";", 1)[0].strip().lower() != "application/json":
            return _err("invalid_content_type", "Send a JSON body with a claim field.", 415)
        try:
            raw = await _read_limited(request, MAX_CLASP_REQUEST_BYTES)
        except ValueError as exc:
            if str(exc) == "invalid_content_length":
                return _err("invalid_content_length", "Invalid request size.", 400)
            return _err("request_too_large", "CLASP request exceeds 32 KiB.", 413)
        try:
            payload = ClaspRequest.model_validate_json(raw)
        except ValidationError:
            return _err("invalid_clasp_request", "Enter one claim of up to 420 characters and valid language options.", 422)
        try:
            return await run_in_threadpool(evaluate_clasp, payload)
        except AnalysisServiceError as exc:
            return _service_error(exc)

    @app.post("/api/v1/detect-ai")
    async def detect_ai_route(request: Request) -> Any:
        if "application/json" not in (request.headers.get("content-type") or "").lower():
            return _err("invalid_content_type", "Send a JSON body with a 'text' field.", 415)
        try:
            raw = await _read_limited(request, MAX_TEXT_REQUEST_BYTES)
        except ValueError:
            return _err("request_too_large", "Request exceeds size limit.", 413)
        try:
            payload = TextRequest.model_validate_json(raw)
        except ValidationError as exc:
            too_long = any(e.get("type") == "string_too_long" for e in exc.errors())
            return _err("text_too_long" if too_long else "invalid_text",
                        "Text must be non-empty and ≤10,000 characters.", 413 if too_long else 422)
        try:
            result = await run_in_threadpool(detect_ai_content, payload.text)
        except AnalysisServiceError as exc:
            return _service_error(exc)
        except Exception:
            return _err("detection_error", "AI detection could not be completed.", 500)
        return result.model_dump()

    @app.post("/api/v1/transcribe-audio", response_model=AudioTranscript)
    async def transcribe_audio_route(request: Request) -> Any:
        content_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if content_type != "application/octet-stream" and not content_type.startswith("audio/"):
            return _err("invalid_content_type", "Send the audio file as the request body.", 415)
        try:
            data = await _read_limited(request, MAX_AUDIO_BYTES)
        except ValueError as exc:
            if str(exc) == "invalid_content_length":
                return _err("invalid_content_length", "Invalid audio upload size.", 400)
            return _err("audio_too_large", "Audio must be 20 MiB or smaller.", 413)
        try:
            return await run_in_threadpool(
                transcribe_audio, data, request.query_params.get("format", ""), request.query_params.get("language", "")
            )
        except AnalysisServiceError as exc:
            return _service_error(exc)

    @app.post("/api/v1/predict")
    async def predict(request: Request) -> Any:
        if "application/json" not in (request.headers.get("content-type") or "").lower():
            return _err("invalid_content_type", "Send a JSON body with task and text.", 415)
        try:
            raw = await _read_limited(request, MAX_TEXT_REQUEST_BYTES)
        except ValueError:
            return _err("request_too_large", "Request exceeds size limit.", 413)
        try:
            payload = PredictRequest.model_validate_json(raw)
        except ValidationError as exc:
            too_long = any(e.get("type") == "string_too_long" for e in exc.errors())
            return _err("text_too_long" if too_long else "invalid_request",
                        "Text must be non-empty and ≤10,000 characters.", 413 if too_long else 422)
        if payload.task not in SUPPORTED_TASKS:
            return _err("unsupported_task", f"Supported tasks: {', '.join(SUPPORTED_TASKS)}", 422)
        try:
            engine = request.app.state.engine_provider()
        except Exception:
            return _err("model_unavailable", "Classification models are currently unavailable.", 503)
        try:
            result = engine.predict(payload.task, payload.text)
        except InferenceInputError as exc:
            status = 413 if exc.code == "text_too_long" else 422
            return _err(exc.code, str(exc), status)
        except Exception:
            return _err("inference_error", "Prediction could not be completed.", 500)
        return JSONResponse(status_code=200, content=result.as_dict())

    @app.post("/api/v1/extract-url")
    async def extract_url(request: Request) -> Any:
        if "application/json" not in (request.headers.get("content-type") or "").lower():
            return _err("invalid_content_type", "Send a JSON body with a 'url' field.", 415)
        try:
            raw = await _read_limited(request, 32 * 1024)
        except ValueError as exc:
            if str(exc) == "invalid_content_length":
                return _err("invalid_content_length", "Invalid request size.", 400)
            return _err("request_too_large", "Request too large.", 413)
        try:
            payload = URLExtractionRequest.model_validate_json(raw)
        except ValidationError:
            return _err("invalid_request", "Request must include a valid URL.", 422)
        try:
            result = await run_in_threadpool(extract_article, payload.url)
        except URLExtractionError as exc:
            return _err(exc.code, str(exc), exc.status_code)
        except Exception:
            return _err("extraction_error", "Article could not be extracted.", 500)
        return {
            "extraction_status": result.status,
            "original_url": result.original_url,
            "canonical_url": result.canonical_url,
            "article_title": result.title,
            "publisher": result.publisher,
            "published_date": result.published_date,
            "extracted_text": result.text,
            "detected_language": result.language,
            "warnings": [w for w in result.warnings if w],
        }

    @app.post("/api/v1/extract-image")
    async def extract_image_route(request: Request) -> Any:
        ct = request.headers.get("content-type") or ""
        if not ct.lower().startswith("multipart/form-data") or "boundary=" not in ct.lower():
            return _err("invalid_content_type", "Upload image as multipart/form-data.", 415)
        try:
            body = await _read_limited(request, MAX_MULTIPART_BYTES)
        except ValueError:
            return _err("image_too_large", "Image exceeds upload limit.", 413)
        try:
            header = f"Content-Type: {ct}\r\nMIME-Version: 1.0\r\n\r\n".encode("latin-1")
            message = BytesParser(policy=policy.default).parsebytes(header + body)
            if not message.is_multipart():
                raise ValueError
            files = []
            for part in message.iter_parts():
                if part.get_content_disposition() != "form-data":
                    continue
                name = part.get_param("name", header="content-disposition")
                filename = part.get_filename()
                if filename is not None and name in {"file", "image"}:
                    files.append((filename, part.get_payload(decode=True) or b""))
            if len(files) != 1:
                raise ValueError
        except Exception:
            return _err("invalid_upload", "Provide exactly one image in the 'file' field.", 422)
        raw_filename = files[0][0].replace("\\", "/")
        filename = PurePosixPath(raw_filename).name
        filename = re.sub(r"[\x00-\x1f\x7f]", "_", filename)[:180] or "upload"
        try:
            result = await run_in_threadpool(extract_image, files[0][1])
        except ImageOCRError as exc:
            return _err(exc.code, str(exc), exc.status_code)
        except Exception:
            return _err("ocr_failed", "Image text could not be extracted.", 500)
        return {
            "extraction_status": result.status,
            "filename": filename,
            "extracted_text": result.text,
            "detected_language": result.language,
            "ocr_confidence": result.confidence,
            "ocr_engine": result.engine,
            "warnings": result.warnings,
        }

    # Optional Unified Deployment: Mount React Frontend Build if present
    frontend_dist_candidates = [
        Path(__file__).resolve().parent.parent / "frontend" / "dist",
        Path.cwd() / "frontend" / "dist",
        Path.cwd() / "dist",
    ]
    dist_path = next((p for p in frontend_dist_candidates if p.is_dir()), None)
    if dist_path:
        dist_path = dist_path.resolve()
        assets_dir = dist_path / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}")
        async def serve_spa(full_path: str):
            if full_path.startswith("api/") or full_path in ("health", "ready"):
                return JSONResponse(status_code=404, content={"error": "not_found"})
            try:
                file_candidate = (dist_path / full_path).resolve()
            except (OSError, RuntimeError, ValueError):
                return JSONResponse(status_code=404, content={"error": "not_found"})
            if not file_candidate.is_relative_to(dist_path):
                return JSONResponse(status_code=404, content={"error": "not_found"})
            if file_candidate.is_file():
                return FileResponse(file_candidate)
            return FileResponse(dist_path / "index.html")

    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", "8000"))
    host = os.environ.get("HOST", "0.0.0.0")
    uvicorn.run("main:app", host=host, port=port, reload=False)
