"""Service layer for the per-client IFRS Financial Statements record.

Each client file owns at most one row. PUT performs an upsert + partial
update — only the statements present in the payload overwrite the
stored JSONB columns, the rest are preserved as-is.
"""
import logging
from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models.client_files import ClientFiles
from models.financial_statements import FinancialStatements

logger = logging.getLogger(__name__)


class FinancialStatementsService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def _assert_client_owned(self, client_id: int, user_id: str) -> bool:
        q = select(ClientFiles).where(
            ClientFiles.id == client_id, ClientFiles.user_id == user_id
        )
        return (await self.db.execute(q)).scalar_one_or_none() is not None

    async def get(
        self, user_id: str, client_id: int
    ) -> Optional[FinancialStatements]:
        if not await self._assert_client_owned(client_id, user_id):
            return None
        q = select(FinancialStatements).where(
            FinancialStatements.user_id == user_id,
            FinancialStatements.client_id == client_id,
        )
        return (await self.db.execute(q)).scalar_one_or_none()

    async def upsert(
        self,
        user_id: str,
        client_id: int,
        income_statement: Optional[Dict[str, Any]] = None,
        balance_sheet: Optional[Dict[str, Any]] = None,
        cash_flows: Optional[Dict[str, Any]] = None,
        equity: Optional[Dict[str, Any]] = None,
        notes: Optional[Dict[str, Any]] = None,
    ) -> Optional[FinancialStatements]:
        if not await self._assert_client_owned(client_id, user_id):
            return None
        existing = await self.get(user_id, client_id)
        if existing is None:
            obj = FinancialStatements(
                user_id=user_id,
                client_id=client_id,
                income_statement=income_statement or {},
                balance_sheet=balance_sheet or {},
                cash_flows=cash_flows or {},
                equity=equity or {},
                notes=notes or {},
            )
            self.db.add(obj)
            await self.db.commit()
            await self.db.refresh(obj)
            return obj

        # Partial update — only overwrite statements explicitly supplied.
        if income_statement is not None:
            existing.income_statement = income_statement
        if balance_sheet is not None:
            existing.balance_sheet = balance_sheet
        if cash_flows is not None:
            existing.cash_flows = cash_flows
        if equity is not None:
            existing.equity = equity
        if notes is not None:
            existing.notes = notes
        await self.db.commit()
        await self.db.refresh(existing)
        return existing