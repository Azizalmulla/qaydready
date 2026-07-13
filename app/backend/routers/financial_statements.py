"""HTTP router for the per-client IFRS Financial Statements record."""
import logging

from core.database import get_db
from dependencies.auth import get_current_user
from fastapi import APIRouter, Depends, HTTPException, Path
from schemas.auth import UserResponse
from schemas.financial_statements import (
    FinancialStatementsResponse,
    FinancialStatementsUpdate,
)
from services.financial_statements import FinancialStatementsService
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/v1/client-files",
    tags=["financial-statements"],
)


def _serialize(row) -> dict:
    return {
        "id": row.id,
        "client_id": row.client_id,
        "income_statement": row.income_statement or {},
        "balance_sheet": row.balance_sheet or {},
        "cash_flows": row.cash_flows or {},
        "equity": row.equity or {},
        "notes": row.notes or {},
    }


@router.get(
    "/{client_id}/financial-statements",
    response_model=Optional[FinancialStatementsResponse],
)
async def get_financial_statements(
    client_id: int = Path(..., ge=1),
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the saved financial statements for a client file, or null
    when nothing has been saved yet."""
    svc = FinancialStatementsService(db)
    row = await svc.get(user_id=str(current_user.id), client_id=client_id)
    if row is None:
        return None
    return _serialize(row)


@router.put(
    "/{client_id}/financial-statements",
    response_model=FinancialStatementsResponse,
)
async def upsert_financial_statements(
    payload: FinancialStatementsUpdate,
    client_id: int = Path(..., ge=1),
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create or partially update the financial statements for a client.

    Only statements explicitly supplied in the payload are written; the
    others retain whatever value is already stored. Returns the full
    persisted record.
    """
    svc = FinancialStatementsService(db)
    row = await svc.upsert(
        user_id=str(current_user.id),
        client_id=client_id,
        income_statement=payload.income_statement,
        balance_sheet=payload.balance_sheet,
        cash_flows=payload.cash_flows,
        equity=payload.equity,
        notes=payload.notes,
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Client file not found")
    return _serialize(row)