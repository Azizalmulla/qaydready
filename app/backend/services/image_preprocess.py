"""Image preprocessing for invoice OCR extraction.

Applies grayscale, contrast enhancement, sharpen, and resizing
(longest side <= 1500px) to improve AI extraction accuracy on
low-quality scans/photos. PDFs and other non-image payloads pass
through unchanged.
"""
from __future__ import annotations

import io
import logging

logger = logging.getLogger(__name__)

# Longest-side pixel cap for preprocessed images.
MAX_DIMENSION = 1500


def _is_image_mime(mime_type: str) -> bool:
    """Return True if the mime type looks like a supported raster image."""
    if not mime_type:
        return False
    mt = mime_type.lower().strip()
    if mt == "application/pdf":
        return False
    if mt.startswith("image/"):
        return True
    return False


def preprocess_image(data: bytes, mime_type: str) -> bytes:
    """Enhance an image payload to improve OCR/AI extraction accuracy.

    Pipeline:
      1. Convert to grayscale ("L" mode).
      2. Boost contrast via ImageEnhance.Contrast(1.5).
      3. Apply ImageFilter.SHARPEN.
      4. Downscale so the longest side <= 1500px (never upscales).
      5. Re-encode as JPEG (quality 90).

    PDFs are returned unchanged. If Pillow/pillow-heif is unavailable or any
    step fails, we return the original bytes so extraction never breaks.
    """
    if not data:
        return data

    # Skip PDFs — they're handled downstream by the multimodal model directly.
    if not _is_image_mime(mime_type):
        return data

    try:
        # Local imports so missing deps don't crash the whole app on startup.
        from PIL import Image, ImageEnhance, ImageFilter  # type: ignore

        # Enable HEIC/HEIF support if available (iPhone photos).
        try:
            import pillow_heif  # type: ignore

            pillow_heif.register_heif_opener()
        except Exception:  # pragma: no cover - optional
            pass

        img = Image.open(io.BytesIO(data))
        img.load()

        # 1. Grayscale
        img = img.convert("L")

        # 2. Contrast boost
        img = ImageEnhance.Contrast(img).enhance(1.5)

        # 3. Sharpen
        img = img.filter(ImageFilter.SHARPEN)

        # 4. Resize — longest side <= MAX_DIMENSION, preserve aspect ratio
        w, h = img.size
        longest = max(w, h)
        if longest > MAX_DIMENSION:
            scale = MAX_DIMENSION / float(longest)
            new_size = (max(1, int(w * scale)), max(1, int(h * scale)))
            img = img.resize(new_size, Image.LANCZOS)

        # 5. Re-encode as JPEG
        out = io.BytesIO()
        img.save(out, format="JPEG", quality=90, optimize=True)
        return out.getvalue()
    except Exception as e:  # pragma: no cover - defensive
        logger.warning(
            "Image preprocessing failed (%s); falling back to original bytes.",
            e,
        )
        return data