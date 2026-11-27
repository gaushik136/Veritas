"""Image text extraction using Pillow validation and local Tesseract OCR."""
from __future__ import annotations
from dataclasses import dataclass, field
import io
from PIL import Image

from src.services.ocr_service import OCRServiceError, extract_text_from_image

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10MB
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "BMP", "TIFF"}


class ImageOCRError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 422):
        super().__init__(message)
        self.code = code
        self.status_code = status_code


@dataclass
class OCRResult:
    status: str
    text: str
    language: str | None = None
    warnings: list[str] = field(default_factory=list)
    confidence: float | None = None
    engine: str = "tesseract"


def extract_image(image_bytes: bytes, lang_hint: str | None = None) -> OCRResult:
    """Validate uploaded image bytes and extract readable text via local OCR."""
    if len(image_bytes) > MAX_UPLOAD_BYTES:
        raise ImageOCRError("image_too_large", f"Image exceeds {MAX_UPLOAD_BYTES // 1024 // 1024}MB limit.", 413)

    if not image_bytes:
        raise ImageOCRError("empty_file", "Uploaded image file is empty.", 422)

    try:
        img = Image.open(io.BytesIO(image_bytes))
        img_format = (img.format or "").upper()
        if img_format not in ALLOWED_FORMATS:
            raise ImageOCRError(
                "unsupported_format",
                f"Unsupported image format ({img_format or 'unknown'}). Please upload a PNG, JPEG, or WebP image.",
                415,
            )
        img.load()
    except ImageOCRError:
        raise
    except Exception as exc:
        raise ImageOCRError("invalid_image", f"Could not decode image file: {str(exc)[:100]}", 422)

    try:
        res = extract_text_from_image(image_bytes, lang_hint=lang_hint)
    except OCRServiceError as exc:
        raise ImageOCRError(exc.code, str(exc), exc.status_code)

    if not res.text or len(res.text.strip()) < 3:
        return OCRResult(
            status="no_text",
            text="",
            language=res.language,
            warnings=["No readable text was found in the uploaded image."],
            confidence=res.confidence,
            engine=res.engine,
        )

    return OCRResult(
        status="success",
        text=res.text,
        language=res.language,
        warnings=res.warnings,
        confidence=res.confidence,
        engine=res.engine,
    )
