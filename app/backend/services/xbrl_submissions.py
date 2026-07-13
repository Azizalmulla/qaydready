"""Service layer for XBRL submission history entries."""
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.client_files import ClientFiles
from models.xbrl_submissions import XbrlSubmissions

logger = logging.getLogger(__name__)


class XbrlSubmissionsService:
    """Record + query XBRL file-generation events per client file."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def _assert_client_owned(self, client_id: int, user_id: str) -> bool:
        """Return True only when `client_id` exists and is owned by `user_id`."""
        q = select(ClientFiles).where(
            ClientFiles.id == client_id, ClientFiles.user_id == user_id
        )
        return (await self.db.execute(q)).scalar_one_or_none() is not None

    async def count_for_client_by_fye(
        self,
        user_id: str,
        client_id: int,
        fiscal_year_end: Optional[str],
    ) -> int:
        """Count existing submissions for (client, fiscal_year_end).

        Used to derive the next incremental version number for a generated
        filename. Returns 0 when the client is not owned by the user.
        """
        if not await self._assert_client_owned(client_id, user_id):
            return 0
        q = select(func.count(XbrlSubmissions.id)).where(
            XbrlSubmissions.user_id == user_id,
            XbrlSubmissions.client_id == client_id,
            XbrlSubmissions.fiscal_year_end.is_(fiscal_year_end)
            if fiscal_year_end is None
            else XbrlSubmissions.fiscal_year_end == fiscal_year_end,
        )
        return int((await self.db.execute(q)).scalar() or 0)

    async def create(
        self,
        user_id: str,
        client_id: int,
        filename: str,
        fiscal_year_start: Optional[str],
        fiscal_year_end: Optional[str],
        readiness_score: int,
        xml_content: Optional[str] = None,
    ) -> Optional[XbrlSubmissions]:
        if not await self._assert_client_owned(client_id, user_id):
            return None
        obj = XbrlSubmissions(
            user_id=user_id,
            client_id=client_id,
            filename=filename,
            fiscal_year_start=fiscal_year_start,
            fiscal_year_end=fiscal_year_end,
            readiness_score=int(readiness_score or 0),
            generated_at=datetime.now(timezone.utc),
            xml_content=xml_content,
        )
        self.db.add(obj)
        await self.db.commit()
        await self.db.refresh(obj)
        return obj

    async def list_for_client(
        self, user_id: str, client_id: int
    ) -> List[Dict[str, Any]]:
        """Return submissions for a client, newest first. Empty list if the
        client file doesn't belong to the user (treated as no history).

        Note: `xml_content` is intentionally omitted from the list response
        to keep the payload small — clients fetch the XML on demand via the
        per-row detail endpoint.
        """
        if not await self._assert_client_owned(client_id, user_id):
            return []
        q = (
            select(XbrlSubmissions)
            .where(
                XbrlSubmissions.user_id == user_id,
                XbrlSubmissions.client_id == client_id,
            )
            .order_by(XbrlSubmissions.generated_at.desc(), XbrlSubmissions.id.desc())
        )
        rows = (await self.db.execute(q)).scalars().all()
        return [
            {
                "id": r.id,
                "client_id": r.client_id,
                "filename": r.filename,
                "fiscal_year_start": r.fiscal_year_start,
                "fiscal_year_end": r.fiscal_year_end,
                "readiness_score": int(r.readiness_score or 0),
                "generated_at": r.generated_at.isoformat() if r.generated_at else None,
            }
            for r in rows
        ]

    async def get_xml(
        self, user_id: str, submission_id: int
    ) -> Optional[Dict[str, Any]]:
        """Return the stored XML payload for a single submission row owned
        by this user. `None` when the row doesn't exist or isn't owned."""
        q = select(XbrlSubmissions).where(
            XbrlSubmissions.id == submission_id,
            XbrlSubmissions.user_id == user_id,
        )
        row = (await self.db.execute(q)).scalar_one_or_none()
        if row is None:
            return None
        return {
            "id": row.id,
            "filename": row.filename,
            "xml_content": row.xml_content or "",
        }

    async def delete(self, user_id: str, submission_id: int) -> bool:
        """Delete a submission row by id for the given user. Returns True
        when a row was removed, False when nothing matched (wrong owner or
        missing id)."""
        stmt = (
            delete(XbrlSubmissions)
            .where(
                XbrlSubmissions.id == submission_id,
                XbrlSubmissions.user_id == user_id,
            )
            .returning(XbrlSubmissions.id)
        )
        result = await self.db.execute(stmt)
        removed = result.scalar_one_or_none()
        await self.db.commit()
        return removed is not None