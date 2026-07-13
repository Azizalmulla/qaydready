"""MOCI compliance scoring service.

Implements a 10-point rubric aligned with Kuwait Ministry of Commerce
and Industry (MOCI) invoice requirements. The checks mirror the frontend
`src/lib/compliance.ts` implementation so client-side and server-side
scores always agree.

Thresholds (compliance_score is stored on a 0-10 scale):
  * >= 8  -> green  (fully compliant)
  * 5-7   -> amber  (partially compliant)
  * < 5   -> red    (non-compliant)

Rubric (in order):
  1. Arabic present as primary language
  2. Seller MOCI registration number present
  3. Buyer full name present
  4. Buyer address present
  5. Invoice date present
  6. Itemized product descriptions present
  7. Quantity present
  8. Price per item and total in KWD present
  9. Unique invoice number present
 10. Delivery date present

NOTE: MOCI registration number validity is NOT verified against the
official registry. The invoice detail UI displays this disclaimer.
"""
from __future__ import annotations

import asyncio
import json
from typing import Any, Dict, List, Optional


# ----------------- Helpers -----------------

def _has_value(val: Any) -> bool:
    if val is None:
        return False
    if isinstance(val, str):
        return val.strip() != ""
    return True


def _parse_line_items(line_items: Any) -> List[Dict[str, Any]]:
    """Normalize line_items (list of dicts, list of pydantic models, or JSON str) to list of dicts."""
    if not line_items:
        return []
    if isinstance(line_items, str):
        try:
            parsed = json.loads(line_items)
            if isinstance(parsed, list):
                return [p for p in parsed if isinstance(p, dict)]
        except Exception:
            return []
        return []
    if isinstance(line_items, list):
        out: List[Dict[str, Any]] = []
        for item in line_items:
            if isinstance(item, dict):
                out.append(item)
            elif hasattr(item, "model_dump"):
                out.append(item.model_dump())
            elif hasattr(item, "dict"):
                out.append(item.dict())
        return out
    return []


def _line_items_have_descriptions(items: List[Dict[str, Any]]) -> bool:
    if not items:
        return False
    # Require every line item to have a non-empty description (itemized).
    for it in items:
        if not _has_value(it.get("description")):
            return False
    return True


def _line_items_have_quantity(items: List[Dict[str, Any]]) -> bool:
    if not items:
        return False
    for it in items:
        q = it.get("quantity")
        if q is None:
            return False
        try:
            if float(q) <= 0:
                # Zero/negative quantity is treated as missing.
                return False
        except (TypeError, ValueError):
            return False
    return True


def _line_items_have_unit_price(items: List[Dict[str, Any]]) -> bool:
    if not items:
        return False
    for it in items:
        up = it.get("unit_price")
        if up is None:
            return False
        try:
            float(up)
        except (TypeError, ValueError):
            return False
    return True


def _is_kwd_currency(currency: Any) -> bool:
    if not _has_value(currency):
        # If not explicitly set, treat as KWD-compliant only when total_amount > 0
        # is separately verified. Caller handles defaulting.
        return False
    return str(currency).strip().upper() == "KWD"


# ----------------- Core scoring -----------------

def compute_compliance_score(invoice: Dict[str, Any]) -> Dict[str, Any]:
    """Compute the 10-point MOCI compliance rubric for an invoice dict.

    The invoice dict may contain optional AI-extracted MOCI flags:
      - has_arabic_primary: bool — Arabic present as primary language
      - items_have_descriptions: bool — every line item has a description
      - delivery_date: str — delivery date (YYYY-MM-DD) or truthy value
    When those flags are missing, safe heuristics are used so legacy
    invoices still get a reasonable score.
    """
    items = _parse_line_items(invoice.get("line_items"))

    # 1. Arabic present as primary language.
    # Prefer explicit AI flag; otherwise fall back to the historical
    # `has_bilingual` signal which guarantees Arabic is present.
    arabic_primary = invoice.get("has_arabic_primary")
    if arabic_primary is None:
        arabic_primary = bool(invoice.get("has_bilingual"))
    arabic_primary = bool(arabic_primary)

    # 2. Seller MOCI registration number present.
    seller_moci = _has_value(invoice.get("vendor_cr_number"))

    # 3. Buyer full name present.
    buyer_name_ok = _has_value(invoice.get("buyer_name"))

    # 4. Buyer address present.
    buyer_address_ok = _has_value(invoice.get("buyer_address"))

    # 5. Invoice date present.
    invoice_date_ok = _has_value(invoice.get("invoice_date"))

    # 6. Itemized product descriptions present.
    desc_flag = invoice.get("items_have_descriptions")
    if desc_flag is None:
        items_have_desc = _line_items_have_descriptions(items)
    else:
        items_have_desc = bool(desc_flag) and len(items) > 0

    # 7. Quantity present (per line item).
    qty_ok = _line_items_have_quantity(items)

    # 8. Price per item and total in KWD present.
    unit_price_ok = _line_items_have_unit_price(items)
    total_ok = (
        invoice.get("total_amount") is not None
        and (invoice.get("total_amount") or 0) > 0
    )
    # Accept KWD either when currency explicitly says KWD OR when the
    # caller didn't store a currency but the total is present (default
    # KWD is widely assumed for Kuwait deployments).
    currency_val = invoice.get("currency")
    currency_kwd_ok = _is_kwd_currency(currency_val) or (
        not _has_value(currency_val) and total_ok
    )
    price_and_total_kwd = unit_price_ok and total_ok and currency_kwd_ok

    # 9. Unique invoice number present.
    invoice_number_ok = _has_value(invoice.get("invoice_number"))

    # 10. Delivery date present. Prefer explicit delivery_date field;
    # fall back to due_date when delivery_date is not extracted.
    delivery_date_ok = _has_value(invoice.get("delivery_date")) or _has_value(
        invoice.get("due_date")
    )

    checks: List[Dict[str, Any]] = [
        {"id": 1, "name": "Arabic present as primary language", "passed": arabic_primary},
        {"id": 2, "name": "Seller MOCI registration number present", "passed": seller_moci},
        {"id": 3, "name": "Buyer full name present", "passed": buyer_name_ok},
        {"id": 4, "name": "Buyer address present", "passed": buyer_address_ok},
        {"id": 5, "name": "Invoice date present", "passed": invoice_date_ok},
        {"id": 6, "name": "Itemized product descriptions present", "passed": items_have_desc},
        {"id": 7, "name": "Quantity present", "passed": qty_ok},
        {"id": 8, "name": "Price per item and total in KWD present", "passed": price_and_total_kwd},
        {"id": 9, "name": "Unique invoice number present", "passed": invoice_number_ok},
        {"id": 10, "name": "Delivery date present", "passed": delivery_date_ok},
    ]

    score = sum(1 for c in checks if c["passed"])
    if score >= 8:
        color = "green"
    elif score >= 5:
        color = "amber"
    else:
        color = "red"

    return {"score": score, "total": 10, "checks": checks, "color": color}


async def compute_compliance_score_async(invoice: Dict[str, Any]) -> Dict[str, Any]:
    """Async wrapper so compliance can be scheduled via asyncio.gather()
    alongside the LLM extraction / confidence call.
    """
    # Yield to the event loop so gather can actually parallelize.
    await asyncio.sleep(0)
    return compute_compliance_score(invoice)


# ------------------ Confidence scoring ------------------
# Weights per spec: vendor_name 25, invoice_number 25, invoice_date 20,
# total_amount 20, vendor_cr_number 10. High=100, Medium=70, Low=40.
CONFIDENCE_WEIGHTS = {
    "vendor_name": 25,
    "invoice_number": 25,
    "invoice_date": 20,
    "total_amount": 20,
    "vendor_cr_number": 10,
}

CONFIDENCE_LEVEL_SCORE = {"High": 100, "Medium": 70, "Low": 40}


def compute_confidence_score(field_confidences: Optional[Dict[str, str]]) -> Dict[str, Any]:
    """Compute a weighted 0-100 confidence score.

    Returns {"score": int, "color": "green"|"amber"|"red"}.
    Thresholds: >=90 green, 70-89 amber, <70 red.
    """
    conf = field_confidences or {}
    total_weight = sum(CONFIDENCE_WEIGHTS.values())  # 100
    total = 0.0
    for field, weight in CONFIDENCE_WEIGHTS.items():
        level = conf.get(field) or "Low"
        level_score = CONFIDENCE_LEVEL_SCORE.get(level, 40)
        total += (level_score * weight) / total_weight

    score = int(round(total))
    if score >= 90:
        color = "green"
    elif score >= 70:
        color = "amber"
    else:
        color = "red"
    return {"score": score, "color": color}