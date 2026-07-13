"""Service layer for ClientFiles (accountant's per-client buckets)."""
import logging
from typing import Any, Dict, List, Optional

from sqlalchemy import select, func, case
from sqlalchemy.ext.asyncio import AsyncSession

from models.client_files import ClientFiles
from models.invoices import Invoices

logger = logging.getLogger(__name__)


class ClientFilesService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, data: Dict[str, Any], user_id: str) -> ClientFiles:
        payload = dict(data)
        payload["user_id"] = user_id
        # Newly-created cards should appear on top: give them the smallest
        # sort_order = (current min) - 1, defaulting to 0 when the user has no
        # existing clients.
        min_q = select(func.min(ClientFiles.sort_order)).where(
            ClientFiles.user_id == user_id
        )
        current_min = (await self.db.execute(min_q)).scalar()
        payload["sort_order"] = (current_min if current_min is not None else 1) - 1
        obj = ClientFiles(**payload)
        self.db.add(obj)
        await self.db.commit()
        await self.db.refresh(obj)
        return obj

    async def get_by_id(self, client_id: int, user_id: str) -> Optional[ClientFiles]:
        q = select(ClientFiles).where(
            ClientFiles.id == client_id, ClientFiles.user_id == user_id
        )
        result = await self.db.execute(q)
        return result.scalar_one_or_none()

    async def update(self, client_id: int, user_id: str, data: Dict[str, Any]) -> Optional[ClientFiles]:
        obj = await self.get_by_id(client_id, user_id)
        if not obj:
            return None
        for k, v in data.items():
            if v is not None and hasattr(obj, k):
                setattr(obj, k, v)
        await self.db.commit()
        await self.db.refresh(obj)
        return obj

    async def delete(self, client_id: int, user_id: str) -> bool:
        obj = await self.get_by_id(client_id, user_id)
        if not obj:
            return False
        # Unassign any invoices currently pointing at this client.
        await self.db.execute(
            Invoices.__table__.update()
            .where(Invoices.client_id == client_id, Invoices.user_id == user_id)
            .values(client_id=None)
        )
        await self.db.delete(obj)
        await self.db.commit()
        return True

    async def set_complete(
        self, client_id: int, user_id: str, is_complete: bool
    ) -> Optional[ClientFiles]:
        """Toggle the is_complete flag for a client file."""
        obj = await self.get_by_id(client_id, user_id)
        if not obj:
            return None
        obj.is_complete = bool(is_complete)
        await self.db.commit()
        await self.db.refresh(obj)
        return obj

    async def reorder(self, user_id: str, ordered_ids: List[int]) -> bool:
        """Persist a new card ordering. ordered_ids[0] becomes sort_order=0, etc.

        Only ids that belong to the given user are updated; unknown ids are
        silently skipped so a stale client-side id cannot corrupt the state.
        """
        if not ordered_ids:
            return True
        # Load all client files owned by the user once.
        q = select(ClientFiles).where(ClientFiles.user_id == user_id)
        owned = (await self.db.execute(q)).scalars().all()
        owned_by_id: Dict[int, ClientFiles] = {c.id: c for c in owned}
        for index, cid in enumerate(ordered_ids):
            obj = owned_by_id.get(int(cid))
            if obj is not None:
                obj.sort_order = index
        await self.db.commit()
        return True

    async def list_with_stats(self, user_id: str) -> List[Dict[str, Any]]:
        """Return each client file with aggregated invoice counts + debit/credit/net."""
        # Pull all clients first, respecting the user's preferred ordering.
        cq = (
            select(ClientFiles)
            .where(ClientFiles.user_id == user_id)
            .order_by(ClientFiles.sort_order.asc(), ClientFiles.id.desc())
        )
        clients = (await self.db.execute(cq)).scalars().all()

        # Aggregated stats per client in a single query.
        debit_expr = func.coalesce(
            func.sum(
                case(
                    (Invoices.debit_credit == "Credit", 0.0),
                    else_=func.coalesce(Invoices.total_amount, 0.0),
                )
            ),
            0.0,
        ).label("debit_total")
        credit_expr = func.coalesce(
            func.sum(
                case(
                    (Invoices.debit_credit == "Credit", func.coalesce(Invoices.total_amount, 0.0)),
                    else_=0.0,
                )
            ),
            0.0,
        ).label("credit_total")
        count_expr = func.count(Invoices.id).label("invoice_count")

        sq = (
            select(Invoices.client_id, count_expr, debit_expr, credit_expr)
            .where(Invoices.user_id == user_id, Invoices.client_id.is_not(None))
            .group_by(Invoices.client_id)
        )
        stats_rows = (await self.db.execute(sq)).all()
        stats_map: Dict[int, Dict[str, float]] = {}
        for row in stats_rows:
            stats_map[row.client_id] = {
                "invoice_count": int(row.invoice_count or 0),
                "debit_total": float(row.debit_total or 0.0),
                "credit_total": float(row.credit_total or 0.0),
            }

        out: List[Dict[str, Any]] = []
        for c in clients:
            s = stats_map.get(c.id, {"invoice_count": 0, "debit_total": 0.0, "credit_total": 0.0})
            out.append({
                "id": c.id,
                "user_id": c.user_id,
                "firm_id": c.firm_id,
                "name": c.name,
                "notes": c.notes,
                "sort_order": int(c.sort_order or 0),
                "is_complete": bool(c.is_complete),
                "created_at": c.created_at.isoformat() if c.created_at else None,
                "invoice_count": s["invoice_count"],
                "debit_total": s["debit_total"],
                "credit_total": s["credit_total"],
                "net_total": s["credit_total"] - s["debit_total"],
            })
        return out

    async def move_invoice(self, invoice_id: int, user_id: str, new_client_id: Optional[int]) -> bool:
        # Verify invoice ownership.
        iq = select(Invoices).where(Invoices.id == invoice_id, Invoices.user_id == user_id)
        inv = (await self.db.execute(iq)).scalar_one_or_none()
        if not inv:
            return False
        # Verify target client (if set) belongs to user.
        if new_client_id is not None:
            cq = select(ClientFiles).where(
                ClientFiles.id == new_client_id, ClientFiles.user_id == user_id
            )
            if (await self.db.execute(cq)).scalar_one_or_none() is None:
                return False
        inv.client_id = new_client_id
        await self.db.commit()
        return True