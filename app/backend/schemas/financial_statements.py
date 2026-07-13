"""Pydantic schemas for the financial-statements endpoints."""
from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field


class FinancialStatementsBase(BaseModel):
    """Free-form JSON containers — the frontend is the source of truth for
    line-item shape, the backend just persists/returns the dictionaries.

    All five fields default to empty dicts so the UI can PUT a partial
    payload without nulling out untouched statements server-side."""

    income_statement: Dict[str, Any] = Field(default_factory=dict)
    balance_sheet: Dict[str, Any] = Field(default_factory=dict)
    cash_flows: Dict[str, Any] = Field(default_factory=dict)
    equity: Dict[str, Any] = Field(default_factory=dict)
    notes: Dict[str, Any] = Field(default_factory=dict)


class FinancialStatementsUpdate(BaseModel):
    """Partial-update payload — only the supplied statements are written."""

    income_statement: Optional[Dict[str, Any]] = None
    balance_sheet: Optional[Dict[str, Any]] = None
    cash_flows: Optional[Dict[str, Any]] = None
    equity: Optional[Dict[str, Any]] = None
    notes: Optional[Dict[str, Any]] = None


class FinancialStatementsResponse(FinancialStatementsBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    client_id: int