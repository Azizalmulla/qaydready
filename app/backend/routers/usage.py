"""User-facing and firm-wide usage endpoints."""
from __future__ import annotations

import logging
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from dependencies.auth import get_current_user
from models.auth import User
from models.firms import Firms
from models.user_profiles import User_profiles
from schemas.auth import UserResponse
from services.usage import (
    get_current_usage_snapshot,
    get_monthly_limit,
    normalize_tier,
    _ensure_firms_columns,
    _ensure_monthly_usage_table,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["usage"])


# ── Schemas ─────────────────────────────────────────────────────────────────


class MyUsageResponse(BaseModel):
    invoices_used: int
    monthly_limit: Optional[int] = None  # null = Unlimited
    tier: str
    percentage: float
    is_unlimited: bool = False


class FirmUsageRow(BaseModel):
    user_id: str
    user_email: str
    user_name: Optional[str] = None
    invoices_used: int
    monthly_limit: Optional[int] = None
    percentage: float
    is_unlimited: bool = False


class FirmUsageMember(BaseModel):
    user_id: str
    email: str
    full_name: Optional[str] = None
    role: str
    invoices_used: int


class FirmUsageResponse(BaseModel):
    firm_id: int
    firm_name: str
    tier: str
    # Legacy per-user fields
    monthly_limit_per_user: Optional[int] = None
    users: List[FirmUsageRow]
    # Firm-wide fields (new)
    monthly_limit: Optional[int] = None  # null = unlimited
    is_unlimited: bool = False
    total_used: int = 0
    percentage: float = 0.0
    seats_purchased: int = 0
    active_members: int = 0
    month: str = ""  # "YYYY-MM"
    members: List[FirmUsageMember] = []


# ── Endpoints ──────────────────────────────────────────────────────────────


@router.get("/usage/me", response_model=MyUsageResponse)
async def get_my_usage(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MyUsageResponse:
    """Return the logged-in user's current-month invoice usage."""
    snapshot = await get_current_usage_snapshot(db, str(current_user.id))
    return MyUsageResponse(
        invoices_used=snapshot.invoices_used,
        monthly_limit=snapshot.monthly_limit,
        tier=snapshot.tier,
        percentage=snapshot.percentage,
        is_unlimited=snapshot.monthly_limit is None,
    )


@router.get("/firm/usage", response_model=FirmUsageResponse)
async def get_firm_usage(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FirmUsageResponse:
    """Return current-month usage for every member of the caller's firm.

    Requires the caller to be an admin of a firm.
    """
    await _ensure_firms_columns(db)
    await _ensure_monthly_usage_table(db)

    # Resolve caller's firm + admin role
    profile_result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == str(current_user.id))
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profile = profile_result.scalars().first()
    if not profile or not profile.firm_id:
        raise HTTPException(status_code=403, detail="You are not associated with any firm")
    if profile.role != "admin" and not profile.is_super_admin:
        raise HTTPException(status_code=403, detail="Firm admin access required")

    firm_result = await db.execute(select(Firms).where(Firms.id == profile.firm_id))
    firm = firm_result.scalar_one_or_none()
    if not firm:
        raise HTTPException(status_code=404, detail="Firm not found")

    tier = normalize_tier(firm.invoice_tier or firm.subscription_tier)
    monthly_limit = get_monthly_limit(tier)
    is_unlimited = monthly_limit is None

    # Collect firm members
    members_result = await db.execute(
        select(User_profiles).where(User_profiles.firm_id == firm.id)
    )
    members = members_result.scalars().all()
    user_ids = [m.user_id for m in members]

    users_map: dict[str, User] = {}
    if user_ids:
        users_q = await db.execute(select(User).where(User.id.in_(user_ids)))
        users_map = {u.id: u for u in users_q.scalars().all()}

    # Current-month usage for these users
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    usage_map: dict[str, int] = {}
    if user_ids:
        usage_q = await db.execute(
            text(
                """
                SELECT user_id, invoices_used
                FROM monthly_usage
                WHERE user_id = ANY(:uids) AND year = :y AND month = :m
                """
            ),
            {"uids": user_ids, "y": now.year, "m": now.month},
        )
        usage_map = {r["user_id"]: int(r["invoices_used"]) for r in usage_q.mappings().all()}

    rows: List[FirmUsageRow] = []
    member_rows: List[FirmUsageMember] = []
    total_used = 0
    for m in members:
        u = users_map.get(m.user_id)
        used = usage_map.get(m.user_id, 0)
        total_used += used
        pct = 0.0
        if monthly_limit and monthly_limit > 0:
            pct = round((used / monthly_limit) * 100, 1)
        email = (u.email if u else "") or ""
        name = (u.name if u else m.full_name) or None
        rows.append(FirmUsageRow(
            user_id=m.user_id,
            user_email=email,
            user_name=name,
            invoices_used=used,
            monthly_limit=monthly_limit,
            percentage=pct,
            is_unlimited=is_unlimited,
        ))
        member_rows.append(FirmUsageMember(
            user_id=m.user_id,
            email=email,
            full_name=name,
            role=m.role or "member",
            invoices_used=used,
        ))

    # Sort by invoices_used desc so top users float to the top
    rows.sort(key=lambda r: r.invoices_used, reverse=True)
    member_rows.sort(key=lambda r: r.invoices_used, reverse=True)

    # Firm-wide percentage based on firm quota (per-user limit × seats). If any
    # seat is Unlimited, the firm is Unlimited.
    firm_quota: Optional[int] = None
    seats_purchased = int(firm.seats_purchased or firm.seats or 0) or len(members)
    if monthly_limit is not None and seats_purchased > 0:
        firm_quota = monthly_limit * seats_purchased

    firm_pct = 0.0
    if firm_quota and firm_quota > 0:
        firm_pct = round((total_used / firm_quota) * 100, 1)

    month_str = f"{now.year:04d}-{now.month:02d}"

    return FirmUsageResponse(
        firm_id=firm.id,
        firm_name=firm.firm_name,
        tier=tier,
        monthly_limit_per_user=monthly_limit,
        users=rows,
        monthly_limit=firm_quota,
        is_unlimited=is_unlimited,
        total_used=total_used,
        percentage=firm_pct,
        seats_purchased=seats_purchased,
        active_members=len(members),
        month=month_str,
        members=member_rows,
    )