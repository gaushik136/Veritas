"""Local OCR service for VERITAS supporting English, Tamil, and Hindi via Tesseract OCR.

Evaluated engines:
  - Tesseract OCR (5.x + pytesseract): Supported on Python 3.14, supports eng, tam, hin.
  - PaddleOCR / PaddlePaddle: Not supported on Python 3.14 (no paddlepaddle wheel).
"""
from __future__ import annotations
import io
import os
import shutil
import time
from dataclasses import dataclass, field
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

from src.services.lang_utils import detect_language


class OCRServiceError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 422):
        super().__init__(message)
        self.code = code
        self.status_code = status_code


@dataclass
class OCRServiceResult:
    text: str
    language: str = "en"
    confidence: float | None = None
    engine: str = "tesseract"
    warnings: list[str] = field(default_factory=list)
    processing_time_ms: int = 0


_LANG_TO_TESS = {
    "en": "eng",
    "ta": "tam",
    "hi": "hin",
}


def _find_tesseract_cmd() -> str | None:
    env_cmd = os.environ.get("TESSERACT_CMD", "").strip()
    if env_cmd and Path(env_cmd).is_file():
        return env_cmd
    which_cmd = shutil.which("tesseract")
    if which_cmd:
        return which_cmd
    win_default = Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe")
    if win_default.is_file():
        return str(win_default)
    return None


def _find_tessdata_dir() -> Path | None:
    env_dir = os.environ.get("TESSDATA_DIR", "").strip()
    if env_dir and Path(env_dir).is_dir():
        return Path(env_dir)
    # Resolve relative to this source file (backend/src/services/ocr_service.py)
    # parents[2] = backend/
    local_dir = Path(__file__).resolve().parents[2] / "tessdata"
    if local_dir.is_dir():
        return local_dir
    # Hardcoded Windows fallback for the VERITAS deployment
    win_fallback = Path(r"C:\Veritas\backend\tessdata")
    if win_fallback.is_dir():
        return win_fallback
    return None


def _available_tess_langs(tessdata_dir: Path | None) -> set[str]:
    langs: set[str] = set()
    if tessdata_dir and tessdata_dir.is_dir():
        for p in tessdata_dir.glob("*.traineddata"):
            langs.add(p.stem)
    sys_tess = Path(r"C:\Program Files\Tesseract-OCR\tessdata")
    if sys_tess.is_dir():
        for p in sys_tess.glob("*.traineddata"):
            langs.add(p.stem)
    return langs


def _preprocess_image(img: Image.Image) -> Image.Image:
    """Normalize orientation, convert to grayscale, and upscale small screenshots."""
    img = ImageOps.exif_transpose(img)
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    gray = img.convert("L")
    w, h = gray.size
    if w < 1000:
        scale = min(2.0, 1200.0 / max(w, 1))
        gray = gray.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)
    gray = ImageOps.autocontrast(gray, cutoff=1)
    gray = gray.filter(ImageFilter.SHARPEN)
    return gray


def extract_text_from_image(
    image_bytes: bytes,
    lang_hint: str | None = None,
) -> OCRServiceResult:
    """Extract text from image bytes using local Tesseract OCR."""
    start = time.time()

    try:
        import pytesseract
    except ImportError:
        raise OCRServiceError(
            "ocr_dependency_missing",
            "pytesseract is not installed in the backend environment.",
            503,
        )

    cmd = _find_tesseract_cmd()
    if not cmd:
        raise OCRServiceError(
            "ocr_engine_missing",
            "Tesseract OCR binary was not found on the system.",
            503,
        )
    pytesseract.pytesseract.tesseract_cmd = cmd

    tessdata_dir = _find_tessdata_dir()
    avail = _available_tess_langs(tessdata_dir)

    if lang_hint and lang_hint in _LANG_TO_TESS:
        req_tess = _LANG_TO_TESS[lang_hint]
        tess_lang = req_tess if req_tess in avail else "eng"
    else:
        # Auto mode: use all available supported packs
        packs = [code for code in ("eng", "tam", "hin") if code in avail]
        tess_lang = "+".join(packs) if packs else "eng"

    config_parts = ["--oem 3", "--psm 6"]
    if tessdata_dir:
        # Set TESSDATA_PREFIX env var — most reliable on Windows.
        # Do NOT quote the path in --tessdata-dir; Tesseract parses it literally
        # and quoting causes the quote char to be appended to the path itself.
        tessdata_str = str(tessdata_dir).replace("\\", "/")
        import os as _os
        _os.environ["TESSDATA_PREFIX"] = tessdata_str
        config_parts.append(f"--tessdata-dir {tessdata_str}")
    config = " ".join(config_parts)

    try:
        with Image.open(io.BytesIO(image_bytes)) as raw_img:
            raw_img.load()
            processed = _preprocess_image(raw_img)
    except Exception as exc:
        raise OCRServiceError("invalid_image", f"Could not decode image: {str(exc)[:100]}", 422)

    try:
        data = pytesseract.image_to_data(
            processed,
            lang=tess_lang,
            config=config,
            output_type=pytesseract.Output.DICT,
        )
        text = pytesseract.image_to_string(processed, lang=tess_lang, config=config).strip()
    except Exception as exc:
        raise OCRServiceError("ocr_failed", f"Local OCR extraction failed: {str(exc)[:120]}", 500)

    confs = []
    for c in data.get("conf", []):
        try:
            val = float(c)
            if val >= 0:
                confs.append(val)
        except Exception:
            pass
    avg_conf = round(sum(confs) / len(confs) / 100.0, 3) if confs else None

    detected = detect_language(text) if text else "en"
    if detected not in ("en", "ta", "hi"):
        detected = "en"

    elapsed_ms = int((time.time() - start) * 1000)
    warnings: list[str] = []
    if avg_conf is not None and avg_conf < 0.45 and text:
        warnings.append("Low OCR confidence — image may be blurry or low resolution.")

    return OCRServiceResult(
        text=text[:8000],
        language=detected,
        confidence=avg_conf,
        engine=f"tesseract ({tess_lang})",
        warnings=warnings,
        processing_time_ms=elapsed_ms,
    )
