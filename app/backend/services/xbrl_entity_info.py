"""Service layer for persisted XBRL Entity Information per client file."""
import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models.client_files import ClientFiles
from models.xbrl_entity_info import XbrlEntityInfo

logger = logging.getLogger(__name__)


def _serialize(row: XbrlEntityInfo) -> Dict[str, Any]:
    """Convert an ORM row into the JSON-safe shape returned by the API."""
    return {
        "id": row.id,
        "client_id": row.client_id,
        "reporting_entity_name": row.reporting_entity_name or "",
        "commercial_registration_number": row.commercial_registration_number or "",
        "fiscal_year_start_date": row.fiscal_year_start_date or "",
        "fiscal_year_end_date": row.fiscal_year_end_date or "",
        "audit_firm_name": row.audit_firm_name or "",
        "auditor_name": row.auditor_name or "",
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


class XbrlEntityInfoService:
    """Read + upsert XBRL entity-info rows scoped per client file."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def _assert_client_owned(self, client_id: int, user_id: str) -> bool:
        q = select(ClientFiles).where(
            ClientFiles.id == client_id, ClientFiles.user_id == user_id
        )
        return (await self.db.execute(q)).scalar_one_or_none() is not None

    async def get_for_client(
        self, user_id: str, client_id: int
    ) -> Optional[Dict[str, Any]]:
        """Return the persisted entity-info for a client file, or None when
        nothing has been saved yet (or the client isn't owned by this user)."""
        if not await self._assert_client_owned(client_id, user_id):
            return None
        q = select(XbrlEntityInfo).where(
            XbrlEntityInfo.user_id == user_id,
            XbrlEntityInfo.client_id == client_id,
        )
        row = (await self.db.execute(q)).scalar_one_or_none()
        if row is None:
            return None
        return _serialize(row)

    async def upsert_for_client(
        self,
        user_id: str,
        client_id: int,
        data: Dict[str, Optional[str]],
    ) -> Optional[Dict[str, Any]]:
        """Insert or update the entity-info row for a client file. Returns
        the serialized row, or None when the client isn't owned by the user."""
        if not await self._assert_client_owned(client_id, user_id):
            return None

        q = select(XbrlEntityInfo).where(
            XbrlEntityInfo.user_id == user_id,
            XbrlEntityInfo.client_id == client_id,
        )
        row = (await self.db.execute(q)).scalar_one_or_none()
        now = datetime.now(timezone.utc)

        if row is None:
            row = XbrlEntityInfo(
                user_id=user_id,
                client_id=client_id,
                reporting_entity_name=data.get("reporting_entity_name") or None,
                commercial_registration_number=(
                    data.get("commercial_registration_number") or None
                ),
                fiscal_year_start_date=data.get("fiscal_year_start_date") or None,
                fiscal_year_end_date=data.get("fiscal_year_end_date") or None,
                audit_firm_name=data.get("audit_firm_name") or None,
                auditor_name=data.get("auditor_name") or None,
                created_at=now,
                updated_at=now,
            )
            self.db.add(row)
        else:
            row.reporting_entity_name = data.get("reporting_entity_name") or None
            row.commercial_registration_number = (
                data.get("commercial_registration_number") or None
            )
            row.fiscal_year_start_date = data.get("fiscal_year_start_date") or None
            row.fiscal_year_end_date = data.get("fiscal_year_end_date") or None
            row.audit_firm_name = data.get("audit_firm_name") or None
            row.auditor_name = data.get("auditor_name") or None
            row.updated_at = now

        await self.db.commit()
        await self.db.refresh(row)
        return _serialize(row)