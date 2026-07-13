"""AI-assisted extraction endpoint for IFRS Financial Statements.

Given an uploaded document (PDF, image, or Excel file) and a target
statement (income | balance | cashflows | equity | notes), this endpoint
calls Mistral with a statement-specific prompt and returns structured
JSON keyed by IFRS-aligned tag with per-field confidence scores plus a
small summary describing how many fields were mapped successfully /
need review / could not be mapped.

The uploaded document is processed and discarded. No persistence.

Front-end contract:
    POST /api/v1/client-files/{client_id}/financial-statements/extract
        ?statement=income|balance|cashflows|equity|notes
    Body: { file_base64: <data url>, original_filename: str }
    Response:
      {
        "fields": { "<key>": { "value": <number|string>, "confidence": <0-100> } },
        "summary": { "success": int, "review": int, "unmapped": int },
        "raw": { ... },          # echo of all parsed entries (debug)
      }
"""
from __future__ import annotations

import base64 as _b64
import io
import json
import logging
import os
import re as _re
from typing import Any, Dict, List, Optional, Tuple

import httpx
from fastapi import APIRouter, Depends, HTTPException, Path, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from dependencies.auth import get_current_user
from schemas.auth import UserResponse

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/client-files",
    tags=["financial-statements-extract"],
)

# ─────────────────────────────────────────────────────────────────────────────
# Mistral pipeline config (mirrors invoice_extract.py)
# ─────────────────────────────────────────────────────────────────────────────
MISTRAL_API_BASE = "https://api.mistral.ai/v1"
MISTRAL_OCR_MODEL = "mistral-ocr-latest"
MISTRAL_TEXT_MODEL = "mistral-small-latest"
MISTRAL_HTTP_TIMEOUT = 120.0


# ─────────────────────────────────────────────────────────────────────────────
# Request / response schemas
# ─────────────────────────────────────────────────────────────────────────────
class ExtractRequest(BaseModel):
    file_base64: str
    original_filename: str


class FieldExtraction(BaseModel):
    value: Optional[Any] = None
    confidence: Optional[int] = None  # 0–100


class ExtractSummary(BaseModel):
    success: int = 0
    review: int = 0
    unmapped: int = 0


class ExtractResponse(BaseModel):
    fields: Dict[str, FieldExtraction] = {}
    summary: ExtractSummary = ExtractSummary()


# ─────────────────────────────────────────────────────────────────────────────
# IFRS field dictionaries — MUST mirror frontend FinancialStatements.tsx
# ─────────────────────────────────────────────────────────────────────────────
INCOME_FIELDS: List[Tuple[str, str, str]] = [
    ("revenue", "Revenue", "ifrs-full:Revenue"),
    ("other_income", "Other income", "ifrs-full:OtherIncome"),
    ("cost_of_sales", "Cost of sales", "ifrs-full:CostOfSales"),
    ("distribution_costs", "Distribution costs", "ifrs-full:DistributionCosts"),
    ("administrative_expenses", "Administrative expenses", "ifrs-full:AdministrativeExpense"),
    ("other_expenses", "Other expenses", "ifrs-full:OtherExpenseByFunction"),
    ("finance_income", "Finance income", "ifrs-full:FinanceIncome"),
    ("finance_costs", "Finance costs", "ifrs-full:FinanceCosts"),
    ("share_of_profit_associates", "Share of profit of associates", "ifrs-full:ShareOfProfitLossOfAssociates"),
    ("income_tax_expense", "Income tax expense", "ifrs-full:IncomeTaxExpense"),
    ("revaluation_surplus", "Revaluation surplus (OCI)", "ifrs-full:RevaluationSurplus"),
    ("remeasurement_dbp", "Remeasurement of defined benefit plans (OCI)", "ifrs-full:RemeasurementsOfDefinedBenefitPlan"),
]

BALANCE_FIELDS: List[Tuple[str, str, str]] = [
    ("ppe", "Property, plant and equipment", "ifrs-full:PropertyPlantAndEquipment"),
    ("investment_property", "Investment property", "ifrs-full:InvestmentProperty"),
    ("intangible_assets", "Intangible assets", "ifrs-full:IntangibleAssetsOtherThanGoodwill"),
    ("goodwill", "Goodwill", "ifrs-full:Goodwill"),
    ("investments_associates", "Investments in associates", "ifrs-full:InvestmentsInAssociates"),
    ("other_financial_assets_nc", "Other financial assets — non-current", "ifrs-full:NoncurrentFinancialAssets"),
    ("deferred_tax_assets", "Deferred tax assets", "ifrs-full:DeferredTaxAssets"),
    ("inventories", "Inventories", "ifrs-full:Inventories"),
    ("trade_receivables", "Trade and other receivables", "ifrs-full:TradeAndOtherCurrentReceivables"),
    ("cash", "Cash and cash equivalents", "ifrs-full:CashAndCashEquivalents"),
    ("other_current_assets", "Other current assets", "ifrs-full:OtherCurrentAssets"),
    ("financial_liab_nc", "Financial liabilities — non-current", "ifrs-full:NoncurrentFinancialLiabilities"),
    ("deferred_tax_liab", "Deferred tax liabilities", "ifrs-full:DeferredTaxLiabilities"),
    ("provisions_nc", "Provisions — non-current", "ifrs-full:NoncurrentProvisions"),
    ("trade_payables", "Trade and other payables", "ifrs-full:TradeAndOtherCurrentPayables"),
    ("financial_liab_c", "Financial liabilities — current", "ifrs-full:CurrentFinancialLiabilities"),
    ("current_tax_liab", "Current tax liabilities", "ifrs-full:CurrentTaxLiabilities"),
    ("provisions_c", "Provisions — current", "ifrs-full:CurrentProvisions"),
    ("issued_capital", "Issued capital", "ifrs-full:IssuedCapital"),
    ("retained_earnings", "Retained earnings", "ifrs-full:RetainedEarnings"),
    ("other_reserves", "Other reserves", "ifrs-full:OtherReserves"),
]

CASHFLOWS_FIELDS: List[Tuple[str, str, str]] = [
    ("cash_from_customers", "Cash receipts from customers", "ifrs-full:CashReceiptsFromCustomers"),
    ("cash_to_suppliers", "Cash paid to suppliers and employees", "ifrs-full:CashPaidToSuppliersAndEmployees"),
    ("taxes_paid", "Income taxes paid", "ifrs-full:IncomeTaxesPaid"),
    ("other_operating", "Other operating cash flows", "ifrs-full:OtherInflowsOutflowsOfCashClassifiedAsOperatingActivities"),
    ("purchase_ppe", "Purchase of property plant and equipment", "ifrs-full:PurchaseOfPropertyPlantAndEquipment"),
    ("proceeds_disposal", "Proceeds from disposal of assets", "ifrs-full:ProceedsFromDisposalOfPropertyPlantAndEquipment"),
    ("purchase_investments", "Purchase of investments", "ifrs-full:PurchaseOfInvestments"),
    ("proceeds_investments", "Proceeds from investments", "ifrs-full:ProceedsFromSalesOfInvestments"),
    ("proceeds_borrowings", "Proceeds from borrowings", "ifrs-full:ProceedsFromBorrowings"),
    ("repayment_borrowings", "Repayment of borrowings", "ifrs-full:RepaymentsOfBorrowings"),
    ("dividends_paid", "Dividends paid", "ifrs-full:DividendsPaid"),
    ("cash_beginning", "Cash at beginning of period", "ifrs-full:CashAndCashEquivalentsAtBeginningOfPeriod"),
]

# Equity is a matrix: opening / dividends / issuances × {share_capital, retained_earnings, other_reserves}.
EQUITY_COLS = ["share_capital", "retained_earnings", "other_reserves"]
EQUITY_ROWS = ["opening", "dividends", "issuances"]
EQUITY_FIELDS: List[Tuple[str, str, str]] = []
for row in EQUITY_ROWS:
    for col in EQUITY_COLS:
        key = f"{row}_{col}"
        label = f"{row.capitalize()} balance — {col.replace('_', ' ').title()}"
        EQUITY_FIELDS.append((key, label, ""))

NOTES_FIELDS: List[Tuple[str, str, str]] = [
    ("basis_of_preparation", "Basis of preparation", ""),
    ("going_concern", "Going concern statement", ""),
    ("ifrs_compliance", "IFRS compliance statement", ""),
    ("significant_policies", "Significant accounting policies", ""),
    ("related_party", "Related party transactions", ""),
    ("contingent_liabilities", "Contingent liabilities", ""),
    ("events_after", "Events after reporting period", ""),
]

STATEMENT_FIELDS: Dict[str, List[Tuple[str, str, str]]] = {
    "income": INCOME_FIELDS,
    "balance": BALANCE_FIELDS,
    "cashflows": CASHFLOWS_FIELDS,
    "equity": EQUITY_FIELDS,
    "notes": NOTES_FIELDS,
}

STATEMENT_FOCUS = {
    "income": (
        "the Statement of Profit or Loss and Other Comprehensive Income — "
        "revenue, expenses, finance items, tax, and OCI items"
    ),
    "balance": (
        "the Statement of Financial Position (Balance Sheet) — "
        "non-current and current assets, non-current and current liabilities, and equity line items"
    ),
    "cashflows": (
        "the Statement of Cash Flows — operating, investing, and financing cash movements, "
        "and opening cash balance"
    ),
    "equity": (
        "the Statement of Changes in Equity — opening balances, dividends paid, share issuances "
        "broken down by share capital / retained earnings / other reserves"
    ),
    "notes": (
        "the Notes to the Financial Statements — accounting policy text, going concern language, "
        "IFRS compliance language, related-party disclosures, contingent liabilities, and events after the reporting period"
    ),
}


# ─────────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────────
def _split_data_url(data_url: str) -> Tuple[Optional[str], Optional[bytes]]:
    m = _re.match(r"^data:([^;]+);base64,(.+)$", data_url or "", _re.DOTALL)
    if not m:
        return None, None
    try:
        return m.group(1), _b64.b64decode(m.group(2))
    except Exception:
        return None, None


def _excel_to_text(raw: bytes) -> str:
    """Convert an .xlsx workbook to a flat text dump suitable for LLM input.

    We deliberately use openpyxl here because it's a pure-Python dependency
    that's already widely available; if it's missing at runtime we fall back
    to a base64 dump and let the LLM do the best it can with the file name.
    """
    try:
        from openpyxl import load_workbook  # type: ignore
    except Exception:  # pragma: no cover
        return ""
    try:
        wb = load_workbook(io.BytesIO(raw), data_only=True, read_only=True)
    except Exception as e:
        logger.warning("openpyxl failed to open workbook: %s", e)
        return ""

    parts: List[str] = []
    for ws in wb.worksheets:
        parts.append(f"=== Sheet: {ws.title} ===")
        for row in ws.iter_rows(values_only=True):
            cells = [
                "" if v is None else (str(v).strip() if not isinstance(v, float) else f"{v:.6g}")
                for v in row
            ]
            if any(c for c in cells):
                parts.append("\t".join(cells))
    return "\n".join(parts).strip()


async def _mistral_ocr(file_base64_data_url: str, filename: str, api_key: str) -> str:
    """Run Mistral OCR on a PDF or image data URL → concatenated OCR text."""
    mime_type, _ = _split_data_url(file_base64_data_url)
    is_pdf = (mime_type or "").lower() == "application/pdf" or filename.lower().endswith(".pdf")

    document_payload = (
        {"type": "document_url", "document_url": file_base64_data_url}
        if is_pdf
        else {"type": "image_url", "image_url": file_base64_data_url}
    )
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
            logger.error("[FS-EXTRACT OCR] %s - %s", resp.status_code, resp.text[:500])
            raise HTTPException(
                status_code=502,
                detail=f"Mistral OCR request failed ({resp.status_code}): {resp.text[:300]}",
            )
        data = resp.json()

    pages = data.get("pages") or []
    parts: List[str] = []
    for p in pages:
        if isinstance(p, dict):
            md = p.get("markdown") or p.get("text") or ""
            if md:
                parts.append(str(md))
    text = "\n\n---\n\n".join(parts).strip()
    if not text:
        text = json.dumps(data)[:20000]
    return text


def _build_prompt(statement: str) -> str:
    fields = STATEMENT_FIELDS[statement]
    focus = STATEMENT_FOCUS[statement]

    lines = []
    for key, label, tag in fields:
        if statement == "notes":
            lines.append(f'  - "{key}" — {label} (free text, English or Arabic)')
        elif statement == "equity":
            lines.append(f'  - "{key}" — {label} (number, KWD)')
        else:
            lines.append(f'  - "{key}" — {label} ({tag}) (number, KWD)')
    field_block = "\n".join(lines)

    if statement == "notes":
        type_rule = (
            "Each value MUST be a STRING containing the policy/disclosure text "
            "extracted from the document, or null if not found. Preserve the "
            "original wording as much as possible."
        )
    else:
        type_rule = (
            "Each value MUST be a NUMBER (KWD, no currency symbols, no thousand separators). "
            "Use null if the figure is not present. Negative values keep their sign."
        )

    return f"""You are an IFRS financial-statement extraction assistant.

The accountant uploaded a document (trial balance, financial statement PDF, Excel schedule, or image) and you are asked to populate {focus}.

===== ALLOWED OUTPUT FIELDS =====
You MUST only emit values for the keys below. Ignore any line item that does not map cleanly to one of these keys.

{field_block}

===== TYPE RULES =====
{type_rule}

===== ANTI-HALLUCINATION RULES =====
1. Only emit a value if it is explicitly present (or unambiguously derivable) from the document.
2. If a value is missing, ambiguous, or you are unsure, return null and use confidence "low".
3. Do NOT invent figures, do NOT carry numbers across statements.
4. Negative figures must keep their sign (e.g. -1234.567).
5. For Notes, copy the wording from the document where possible; do not paraphrase boilerplate.

===== CONFIDENCE =====
For every field you emit (including null), provide a confidence score on a 0–100 scale:
  - 86–100  = clearly present, unambiguous (≈ "high")
  - 60–85   = present but slightly ambiguous, partial label match, or rounded
  - 0–59    = uncertain or absent (≈ "low")

===== OUTPUT FORMAT =====
Return STRICT JSON ONLY (no prose, no code fences) with this shape:

{{
  "fields": {{
    "<field_key>": {{ "value": <number|string|null>, "confidence": <0-100> }}
  }}
}}

Only include keys from the allowed list. Omit keys you have no information for at all.
"""


async def _mistral_structured(prompt: str, ocr_text: str, filename: str, api_key: str) -> dict:
    user_msg = (
        f"Filename: {filename}\n\n"
        f"DOCUMENT TEXT:\n\"\"\"\n{ocr_text}\n\"\"\"\n\n"
        "Return the structured JSON now."
    )
    payload = {
        "model": MISTRAL_TEXT_MODEL,
        "messages": [
            {"role": "system", "content": prompt},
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
            logger.error("[FS-EXTRACT LLM] %s - %s", resp.status_code, resp.text[:500])
            raise HTTPException(
                status_code=502,
                detail=f"Mistral request failed ({resp.status_code}): {resp.text[:300]}",
            )
        data = resp.json()

    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as e:
        logger.error("[FS-EXTRACT LLM] unexpected response shape: %s", data)
        raise HTTPException(status_code=502, detail=f"Unexpected Mistral response: {e}")

    text = content.strip()
    if "```json" in text:
        text = text.split("```json", 1)[1].split("```", 1)[0]
    elif text.startswith("```"):
        text = text.strip("`")
        if "\n" in text:
            text = text.split("\n", 1)[1]
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        logger.error("[FS-EXTRACT LLM] JSON decode error: %s\nRaw: %s", e, content[:1000])
        raise HTTPException(status_code=502, detail="Mistral did not return valid JSON")


def _coerce_value(statement: str, raw: Any) -> Any:
    """Coerce a single field value to the expected type for its statement."""
    if raw is None:
        return None
    if statement == "notes":
        if isinstance(raw, str):
            s = raw.strip()
            return s if s else None
        return None
    # Numeric statements
    if isinstance(raw, (int, float)):
        return float(raw) if isinstance(raw, float) else int(raw)
    if isinstance(raw, str):
        s = raw.strip()
        if not s:
            return None
        # Strip currency-ish chars but keep sign and decimals
        cleaned = _re.sub(r"[^0-9eE+\-.,]", "", s)
        # If both ',' and '.' appear assume ',' is thousand sep; otherwise treat ',' as decimal
        if "," in cleaned and "." in cleaned:
            cleaned = cleaned.replace(",", "")
        elif "," in cleaned:
            cleaned = cleaned.replace(",", ".")
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


def _classify_confidence(score: Optional[int]) -> str:
    if score is None:
        return "unmapped"
    try:
        n = int(score)
    except (TypeError, ValueError):
        return "unmapped"
    if n >= 86:
        return "success"
    if n >= 60:
        return "review"
    return "review" if n > 0 else "unmapped"


# ─────────────────────────────────────────────────────────────────────────────
# Endpoint
# ─────────────────────────────────────────────────────────────────────────────
@router.post(
    "/{client_id}/financial-statements/extract",
    response_model=ExtractResponse,
)
async def extract_financial_statement(
    payload: ExtractRequest,
    client_id: int = Path(..., ge=1),
    statement: str = Query(..., regex="^(income|balance|cashflows|equity|notes)$"),
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Extract IFRS-mapped values from an uploaded document for a single
    statement tab. The document is processed and discarded.

    Returns:
        {
          "fields": { "<key>": { "value": ..., "confidence": 0-100 } },
          "summary": { "success": int, "review": int, "unmapped": int }
        }
    """
    # ── Mistral key ──
    mistral_key = os.environ.get("MISTRAL_API_KEY")
    if not mistral_key:
        raise HTTPException(
            status_code=503,
            detail=(
                "MISTRAL_API_KEY is not configured on the server. "
                "Ask the firm admin to set the Mistral API key in Secrets."
            ),
        )

    if statement not in STATEMENT_FIELDS:
        raise HTTPException(status_code=400, detail=f"Unknown statement '{statement}'")

    # ── Decode the upload ──
    mime, raw_bytes = _split_data_url(payload.file_base64)
    filename = payload.original_filename or ""
    is_excel = (
        (mime or "").lower()
        in (
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.ms-excel",
        )
        or filename.lower().endswith((".xlsx", ".xlsm"))
    )

    # ── Step 1: get document text ──
    if is_excel and raw_bytes:
        document_text = _excel_to_text(raw_bytes)
        if not document_text:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Could not read the Excel workbook. "
                    "Save it as .xlsx (Open Office XML) and try again."
                ),
            )
    else:
        # PDF / image — go through Mistral OCR.
        try:
            document_text = await _mistral_ocr(
                payload.file_base64, filename, mistral_key
            )
            logger.info("[FS-EXTRACT] OCR returned %s chars", len(document_text))
        except HTTPException:
            raise
        except Exception as e:
            logger.error("[FS-EXTRACT] OCR error: %s", e, exc_info=True)
            raise HTTPException(status_code=500, detail=f"OCR failed: {e}")

    # ── Step 2: structured extraction ──
    prompt = _build_prompt(statement)
    try:
        parsed = await _mistral_structured(prompt, document_text, filename, mistral_key)
    except HTTPException:
        raise
    except Exception as e:
        logger.error("[FS-EXTRACT] LLM error: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail=f"Extraction failed: {e}")

    raw_fields = parsed.get("fields") or {}
    if not isinstance(raw_fields, dict):
        raw_fields = {}

    allowed_keys = {key for key, _label, _tag in STATEMENT_FIELDS[statement]}
    out_fields: Dict[str, FieldExtraction] = {}
    success = review = unmapped = 0

    for key, payload_for_key in raw_fields.items():
        if key not in allowed_keys:
            continue
        if not isinstance(payload_for_key, dict):
            # Allow the model to be sloppy and just return a bare value.
            value = _coerce_value(statement, payload_for_key)
            confidence = 50 if value is not None else 0
        else:
            value = _coerce_value(statement, payload_for_key.get("value"))
            try:
                confidence = int(payload_for_key.get("confidence") or 0)
            except (TypeError, ValueError):
                confidence = 0
            confidence = max(0, min(100, confidence))

        # If value missing, force unmapped semantics.
        if value is None:
            confidence = min(confidence, 30)

        out_fields[key] = FieldExtraction(value=value, confidence=confidence)

        bucket = _classify_confidence(confidence if value is not None else None)
        if bucket == "success":
            success += 1
        elif bucket == "review":
            review += 1
        else:
            unmapped += 1

    return ExtractResponse(
        fields=out_fields,
        summary=ExtractSummary(success=success, review=review, unmapped=unmapped),
    )