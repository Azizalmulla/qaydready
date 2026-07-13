import asyncio
import base64 as _b64
import json
import logging
import os
import re as _re
from typing import Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from dependencies.auth import get_current_user
from schemas.auth import UserResponse
from services.compliance import (
    compute_compliance_score_async,
    compute_confidence_score,
)
from services.image_preprocess import preprocess_image
from services.usage import (
    get_current_usage_snapshot,
    increment_usage,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/invoices", tags=["invoice-extract"])


# ─────────────────────────────────────────────────────────────────────────────
# Mistral pipeline config
# ─────────────────────────────────────────────────────────────────────────────
MISTRAL_API_BASE = "https://api.mistral.ai/v1"
MISTRAL_OCR_MODEL = "mistral-ocr-latest"
MISTRAL_TEXT_MODEL = "mistral-small-latest"
MISTRAL_HTTP_TIMEOUT = 120.0


class ExtractRequest(BaseModel):
    file_base64: str
    original_filename: str


class LineItem(BaseModel):
    description: Optional[str] = None
    quantity: Optional[float] = None
    unit_price: Optional[float] = None
    total: Optional[float] = None


# Fields that should have confidence levels
CONFIDENCE_FIELDS = [
    "vendor_name",
    "vendor_address",
    "vendor_cr_number",
    "vendor_contact",
    "buyer_name",
    "buyer_address",
    "invoice_number",
    "invoice_date",
    "due_date",
    "payment_terms",
    "total_amount",
    "currency",
    "category",
    "payment_method",
    "purchase_order_number",
    "payment_status",
]


class ExtractResponse(BaseModel):
    vendor_name: Optional[str] = None
    vendor_address: Optional[str] = None
    vendor_cr_number: Optional[str] = None
    vendor_contact: Optional[str] = None
    buyer_name: Optional[str] = None
    buyer_address: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    delivery_date: Optional[str] = None
    payment_terms: Optional[str] = None
    subtotal_kwd: Optional[float] = None
    total_amount: Optional[float] = None
    currency: Optional[str] = "KWD"
    debit_credit: Optional[str] = "Debit"
    category: Optional[str] = None
    payment_method: Optional[str] = None
    purchase_order_number: Optional[str] = None
    payment_status: Optional[str] = "Pending"
    notes: Optional[str] = None
    line_items: Optional[List[LineItem]] = None
    has_bilingual: Optional[bool] = None
    has_arabic_primary: Optional[bool] = None
    items_have_descriptions: Optional[bool] = None
    field_confidences: Optional[Dict[str, str]] = None
    confidence_score: Optional[int] = None
    confidence_color: Optional[str] = None
    compliance_score: Optional[int] = None
    compliance_color: Optional[str] = None
    compliance_checks: Optional[List[Dict]] = None


def _normalize_confidence(val) -> str:
    """Normalize a confidence label to one of High / Medium / Low.
    Defaults to Low when unknown."""
    if not val:
        return "Low"
    s = str(val).strip().lower()
    if s.startswith("high"):
        return "High"
    if s.startswith("med"):
        return "Medium"
    if s.startswith("low"):
        return "Low"
    # Numeric 0-100 confidence score fallback
    try:
        n = float(s)
        if n >= 85:
            return "High"
        if n >= 60:
            return "Medium"
        return "Low"
    except (TypeError, ValueError):
        return "Low"


def _split_data_url(data_url: str):
    """Split a data URL into (mime_type, raw_bytes). Returns (None, None) if not a data URL."""
    m = _re.match(r"^data:([^;]+);base64,(.+)$", data_url or "", _re.DOTALL)
    if not m:
        return None, None
    try:
        return m.group(1), _b64.b64decode(m.group(2))
    except Exception:
        return None, None


async def _mistral_ocr(file_base64_data_url: str, filename: str, api_key: str) -> str:
    """Run Mistral OCR on a PDF or image data URL and return concatenated OCR text.

    Uses the `/ocr` endpoint with either `document_url` (for PDFs) or
    `image_url` (for images), both accepting base64 data URLs directly.
    """
    mime_type, _ = _split_data_url(file_base64_data_url)
    is_pdf = (mime_type or "").lower() == "application/pdf" or filename.lower().endswith(".pdf")

    if is_pdf:
        document_payload = {
            "type": "document_url",
            "document_url": file_base64_data_url,
        }
    else:
        document_payload = {
            "type": "image_url",
            "image_url": file_base64_data_url,
        }

    payload = {
        "model": MISTRAL_OCR_MODEL,
        "document": document_payload,
        "include_image_base64": False,
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=MISTRAL_HTTP_TIMEOUT) as client:
        resp = await client.post(f"{MISTRAL_API_BASE}/ocr", headers=headers, json=payload)
        if resp.status_code >= 400:
            logger.error("[MISTRAL OCR] %s - %s", resp.status_code, resp.text[:500])
            raise HTTPException(
                status_code=502,
                detail=f"Mistral OCR request failed ({resp.status_code}): {resp.text[:300]}",
            )
        data = resp.json()

    # Mistral OCR returns { "pages": [ { "markdown": "...", "index": 0, ... } ], ... }
    pages = data.get("pages") or []
    parts: List[str] = []
    for p in pages:
        if isinstance(p, dict):
            md = p.get("markdown") or p.get("text") or ""
            if md:
                parts.append(str(md))
    text = "\n\n---\n\n".join(parts).strip()
    if not text:
        # Last-resort: stringify whole response so the downstream LLM at least has something.
        text = json.dumps(data)[:20000]
    return text


def _build_structured_prompt() -> str:
    return """You are an expert invoice data extraction assistant. You are given OCR-extracted text from an invoice (Arabic, English, or bilingual). Your job is to return STRICT JSON with structured invoice fields, per-field confidence scores, and a MOCI compliance checklist.

===== CRITICAL ANTI-HALLUCINATION RULES =====
1. Only return values EXPLICITLY present in the OCR text.
2. If a field is ambiguous, unclear, or absent, return null (or "" for a blank string). DO NOT guess.
3. NEVER fabricate invoice_number, invoice_date, due_date, total_amount, vendor_name, buyer_name, or vendor_cr_number.
4. Do not derive fields from each other unless the value is explicitly printed.
5. Default fallback values (currency="KWD", debit_credit="Debit", payment_status="Pending") MUST be marked with confidence "Low" when not printed.

===== FIELDS TO EXTRACT =====
- vendor_name, vendor_address, vendor_cr_number, vendor_contact
- buyer_name, buyer_address
- invoice_number, invoice_date (YYYY-MM-DD), due_date (YYYY-MM-DD), delivery_date (YYYY-MM-DD)
- payment_terms, total_amount (number, no currency symbol), currency (default KWD only if printed)
- debit_credit ("Debit"/"Credit"), category, payment_method, purchase_order_number, payment_status
- line_items: array of { description, quantity, unit_price, total }
- has_bilingual (bool), has_arabic_primary (bool), items_have_descriptions (bool)

Kuwait has NO VAT. Do NOT extract tax fields.

vendor_cr_number labels to look for: 'CR No.', 'C.R. No.', 'Commercial Registration No.', 'Commercial Reg.', 'Reg. No.', 'رقم السجل التجاري', 'رقم التسجيل التجاري', 'السجل التجاري', 'رقم السجل'.

vendor_contact: combine phone/email into a single string, e.g. "Phone: +965 XXXX XXXX | Email: vendor@example.com". null if none.

===== PER-FIELD CONFIDENCE =====
Return a `field_confidences` object with one value per field in this list:
vendor_name, vendor_address, vendor_cr_number, vendor_contact, buyer_name, buyer_address, invoice_number, invoice_date, due_date, payment_terms, total_amount, currency, category, payment_method, purchase_order_number, payment_status.

Allowed values (EXACT strings): "High", "Medium", "Low".
- High: value is clearly and unambiguously present in the OCR text.
- Medium: present but slightly unclear or ambiguous; human review recommended.
- Low: uncertain, missing, blank, or derived from a default fallback.
If a field value is null/blank, its confidence MUST be "Low".

===== MOCI 10-POINT COMPLIANCE CHECKLIST =====
Also return a `moci_checklist` array with exactly 10 items. Each item MUST be an object:
{ "id": "<short_id>", "label": "<check name>", "status": "green" | "amber" | "red", "reason": "<short reason>" }

The 10 checks are:
1. vendor_cr_number_present
2. vendor_name_present
3. vendor_address_present
4. buyer_name_present
5. buyer_address_present
6. invoice_number_present
7. invoice_date_present
8. total_amount_present
9. line_items_have_descriptions
10. bilingual_or_arabic_primary

Status rules:
- green = fully compliant / field present and clear.
- amber = partially compliant / unclear / needs review.
- red = missing or non-compliant.

===== OUTPUT =====
Return ONLY a single valid JSON object. No prose, no markdown, no code fences.

Top-level keys:
vendor_name, vendor_address, vendor_cr_number, vendor_contact,
buyer_name, buyer_address,
invoice_number, invoice_date, due_date, delivery_date,
payment_terms, total_amount, currency, debit_credit,
category, payment_method, purchase_order_number, payment_status,
line_items, has_bilingual, has_arabic_primary, items_have_descriptions,
field_confidences, moci_checklist.
"""


async def _mistral_structured_extract(ocr_text: str, filename: str, api_key: str) -> dict:
    """Call Mistral Small (chat completions) with the OCR text and get structured JSON back."""
    system_prompt = _build_structured_prompt()
    user_msg = (
        f"Filename: {filename}\n\n"
        f"OCR TEXT:\n"
        f"\"\"\"\n{ocr_text}\n\"\"\"\n\n"
        "Return the structured JSON now."
    )

    payload = {
        "model": MISTRAL_TEXT_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_msg},
        ],
        "temperature": 0.0,
        "response_format": {"type": "json_object"},
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=MISTRAL_HTTP_TIMEOUT) as client:
        resp = await client.post(
            f"{MISTRAL_API_BASE}/chat/completions", headers=headers, json=payload
        )
        if resp.status_code >= 400:
            logger.error("[MISTRAL SMALL] %s - %s", resp.status_code, resp.text[:500])
            raise HTTPException(
                status_code=502,
                detail=f"Mistral Small request failed ({resp.status_code}): {resp.text[:300]}",
            )
        data = resp.json()

    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as e:
        logger.error("[MISTRAL SMALL] unexpected response shape: %s", data)
        raise HTTPException(status_code=502, detail=f"Unexpected Mistral response: {e}")

    # Strip any stray code fences, just in case.
    text = content.strip()
    if "```json" in text:
        text = text.split("```json", 1)[1]
        text = text.split("```", 1)[0]
    elif text.startswith("```"):
        text = text.strip("`")
        # Drop optional language tag on first line
        if "\n" in text:
            text = text.split("\n", 1)[1]

    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        logger.error("[MISTRAL SMALL] JSON decode error: %s\nRaw content: %s", e, content[:1000])
        raise HTTPException(status_code=502, detail="Mistral Small did not return valid JSON")


@router.post("/extract", response_model=ExtractResponse)
async def extract_invoice(
    data: ExtractRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Extract invoice data using a two-step Mistral pipeline:

    1. Mistral OCR (mistral-ocr-latest) → raw OCR text
    2. Mistral Small (mistral-small-latest) → structured JSON + confidences + MOCI checklist

    Also enforces the caller's monthly invoice quota (based on their firm's tier)
    and increments the usage counter on a successful extraction.
    """
    # ── Mistral API key ──
    mistral_key = os.environ.get("MISTRAL_API_KEY")
    if not mistral_key:
        raise HTTPException(
            status_code=503,
            detail=(
                "MISTRAL_API_KEY is not configured on the server. "
                "Ask the firm admin to set the Mistral API key in Secrets."
            ),
        )

    # ── Enforce monthly invoice cap before doing any expensive work ──
    try:
        snapshot = await get_current_usage_snapshot(db, str(current_user.id))
    except Exception as usage_err:  # pragma: no cover - defensive
        logger.warning("Usage snapshot failed, letting request proceed: %s", usage_err)
        snapshot = None

    if snapshot and snapshot.is_over_limit:
        raise HTTPException(
            status_code=403,
            detail=(
                f"Monthly invoice limit reached ({snapshot.invoices_used}/"
                f"{snapshot.monthly_limit}) for the {snapshot.tier} tier. "
                f"Ask your firm admin to upgrade the plan or wait until next month."
            ),
        )

    # ── Preprocess image for better OCR accuracy (grayscale/contrast/sharpen/resize) ──
    # Only applies to raster images; PDFs pass through untouched.
    file_base64_for_ocr = data.file_base64
    try:
        m = _re.match(r"^data:([^;]+);base64,(.+)$", data.file_base64 or "", _re.DOTALL)
        if m:
            mime_type = m.group(1)
            raw = _b64.b64decode(m.group(2))
            processed = preprocess_image(raw, mime_type)
            if processed is not raw and processed != raw:
                new_mime = "image/jpeg"
                encoded = _b64.b64encode(processed).decode("ascii")
                file_base64_for_ocr = f"data:{new_mime};base64,{encoded}"
                logger.info(
                    "[EXTRACT] Preprocessed image: %s bytes -> %s bytes",
                    len(raw), len(processed),
                )
    except Exception as pre_err:  # pragma: no cover - defensive
        logger.warning("Image preprocessing skipped: %s", pre_err)
        file_base64_for_ocr = data.file_base64

    try:
        # ── Step 1: Mistral OCR ──
        ocr_text = await _mistral_ocr(file_base64_for_ocr, data.original_filename, mistral_key)
        logger.info("[EXTRACT] Mistral OCR returned %s chars", len(ocr_text))

        # ── Step 2: Mistral Small structured extraction ──
        parsed = await _mistral_structured_extract(ocr_text, data.original_filename, mistral_key)

        # Parse line items
        raw_items = parsed.get("line_items") or []
        line_items: List[LineItem] = []
        for item in raw_items:
            if isinstance(item, dict):
                try:
                    line_items.append(LineItem(
                        description=item.get("description"),
                        quantity=float(item["quantity"]) if item.get("quantity") is not None else None,
                        unit_price=float(item["unit_price"]) if item.get("unit_price") is not None else None,
                        total=float(item["total"]) if item.get("total") is not None else None,
                    ))
                except (TypeError, ValueError):
                    # Skip malformed line item rather than failing the whole extraction
                    continue

        # Normalize confidence values & enforce rules
        raw_conf = parsed.get("field_confidences") or {}
        if not isinstance(raw_conf, dict):
            raw_conf = {}
        normalized_conf: Dict[str, str] = {}
        for field in CONFIDENCE_FIELDS:
            val = parsed.get(field)
            is_blank = val is None or (isinstance(val, str) and val.strip() == "")
            if is_blank:
                normalized_conf[field] = "Low"
            else:
                normalized_conf[field] = _normalize_confidence(raw_conf.get(field))

        # ── Parallel scoring ──
        compliance_input = {
            "vendor_cr_number": parsed.get("vendor_cr_number"),
            "vendor_name": parsed.get("vendor_name"),
            "vendor_address": parsed.get("vendor_address"),
            "buyer_name": parsed.get("buyer_name"),
            "buyer_address": parsed.get("buyer_address"),
            "invoice_date": parsed.get("invoice_date"),
            "invoice_number": parsed.get("invoice_number"),
            "total_amount": float(parsed["total_amount"]) if parsed.get("total_amount") is not None else None,
            "currency": parsed.get("currency"),
            "line_items": line_items if line_items else None,
            "has_bilingual": parsed.get("has_bilingual"),
            "has_arabic_primary": parsed.get("has_arabic_primary"),
            "items_have_descriptions": parsed.get("items_have_descriptions"),
            "delivery_date": parsed.get("delivery_date"),
            "due_date": parsed.get("due_date"),
        }

        async def _score_confidence():
            await asyncio.sleep(0)
            return compute_confidence_score(normalized_conf)

        compliance_result, confidence_result = await asyncio.gather(
            compute_compliance_score_async(compliance_input),
            _score_confidence(),
        )

        # Successful extraction — increment the monthly usage counter.
        try:
            new_used = await increment_usage(db, str(current_user.id))
            logger.info(
                "[USAGE] user=%s invoices_used=%s after successful extract",
                current_user.id, new_used,
            )
        except Exception as inc_err:  # pragma: no cover
            logger.warning("increment_usage failed (non-fatal): %s", inc_err)

        return ExtractResponse(
            vendor_name=parsed.get("vendor_name"),
            vendor_address=parsed.get("vendor_address"),
            vendor_cr_number=parsed.get("vendor_cr_number"),
            vendor_contact=parsed.get("vendor_contact"),
            buyer_name=parsed.get("buyer_name"),
            buyer_address=parsed.get("buyer_address"),
            invoice_number=parsed.get("invoice_number"),
            invoice_date=parsed.get("invoice_date"),
            due_date=parsed.get("due_date"),
            payment_terms=parsed.get("payment_terms"),
            subtotal_kwd=None,
            total_amount=float(parsed["total_amount"]) if parsed.get("total_amount") is not None else None,
            currency=parsed.get("currency") or "KWD",
            debit_credit=parsed.get("debit_credit") or "Debit",
            category=parsed.get("category"),
            payment_method=parsed.get("payment_method"),
            purchase_order_number=parsed.get("purchase_order_number"),
            payment_status=parsed.get("payment_status") or "Pending",
            notes=None,
            line_items=line_items if line_items else None,
            has_bilingual=bool(parsed.get("has_bilingual")) if parsed.get("has_bilingual") is not None else None,
            has_arabic_primary=bool(parsed.get("has_arabic_primary")) if parsed.get("has_arabic_primary") is not None else None,
            items_have_descriptions=bool(parsed.get("items_have_descriptions")) if parsed.get("items_have_descriptions") is not None else None,
            delivery_date=parsed.get("delivery_date"),
            field_confidences=normalized_conf,
            confidence_score=confidence_result["score"],
            confidence_color=confidence_result["color"],
            compliance_score=compliance_result["score"],
            compliance_color=compliance_result["color"],
            compliance_checks=compliance_result["checks"],
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Invoice extraction error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to extract invoice data: {str(e)}")