"""Shared usage-tracking helpers.

Encapsulates:
- Tier → monthly invoice limit mapping
- Fetching / upserting the `monthly_usage` row for the current billing month
- Resolving a user's firm + effective limit
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional, Tuple

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from models.firms import Firms
from models.user_profiles import User_profiles

logger = logging.getLogger(__name__)


# ── Tier → monthly invoice limit ──────────────────────────────────────────
# Per product spec:
#   Starter      → 500 invoices / month
#   Professional → 800 invoices / month
#   Heavy        → 2000 invoices / month
#   Unlimited    → no cap
TIER_LIMITS: dict[str, Optional[int]] = {
    "Starter": 500,
    "Professional": 800,
    "Heavy": 2000,
    "Unlimited": None,  # None = no cap
}

# Lower-case aliases so we can tolerate any casing the DB has historically stored.
_TIER_ALIASES: dict[str, str] = {k.lower(): k for k in TIER_LIMITS}


def normalize_tier(tier: Optional[str]) -> str:
    """Map whatever is stored in the DB to one of the 4 canonical tier names."""
    if not tier:
        return "Starter"
    return _TIER_ALIASES.get(tier.strip().lower(), "Starter")


def get_monthly_limit(tier: Optional[str]) -> Optional[int]:
    """Return the monthly invoice cap for a tier, or None for Unlimited."""
    return TIER_LIMITS.get(normalize_tier(tier))


@dataclass
class UsageSnapshot:
    user_id: str
    firm_id: Optional[int]
    tier: str
    monthly_limit: Optional[int]  # None = Unlimited
    invoices_used: int
    year: int
    month: int

    @property
    def percentage(self) -> float:
        if self.monthly_limit is None or self.monthly_limit <= 0:
            return 0.0
        return round((self.invoices_used / self.monthly_limit) * 100, 1)

    @property
    def is_over_limit(self) -> bool:
        if self.monthly_limit is None:
            return False
        return self.invoices_used >= self.monthly_limit


async def _ensure_monthly_usage_table(db: AsyncSession) -> None:
    """Create monthly_usage table if the alembic migration hasn't run yet.

    Defensive — lets the endpoints work on freshly-deployed environments.
    """
    try:
        await db.execute(text(
            """
            CREATE TABLE IF NOT EXISTS monthly_usage (
                id SERIAL PRIMARY KEY,
                user_id VARCHAR(128) NOT NULL,
                firm_id INTEGER,
                year INTEGER NOT NULL,
                month INTEGER NOT NULL,
                invoices_used INTEGER NOT NULL DEFAULT 0,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT uq_monthly_usage_user_month UNIQUE (user_id, year, month)
            )
            """
        ))
        await db.execute(text(
            "CREATE INDEX IF NOT EXISTS ix_monthly_usage_firm_year_month "
            "ON monthly_usage (firm_id, year, month)"
        ))
        await db.commit()
    except Exception:
        await db.rollback()


async def _ensure_firms_columns(db: AsyncSession) -> None:
    """Add seats_purchased / invoice_tier columns if they don't exist yet."""
    try:
        await db.execute(text(
            "ALTER TABLE firms ADD COLUMN IF NOT EXISTS seats_purchased INTEGER NOT NULL DEFAULT 1"
        ))
        await db.execute(text(
            "ALTER TABLE firms ADD COLUMN IF NOT EXISTS invoice_tier VARCHAR(64) NOT NULL DEFAULT 'Starter'"
        ))
        # Backfill seats_purchased from legacy seats column when it's clearly unset.
        await db.execute(text(
            """
            UPDATE firms
            SET seats_purchased = COALESCE(NULLIF(seats, 0), 1)
            WHERE seats_purchased = 1 AND seats IS NOT NULL AND seats > 1
            """
        ))
        await db.commit()
    except Exception:
        await db.rollback()


async def get_firm_for_user(
    db: AsyncSession, user_id: str
) -> Tuple[Optional[Firms], Optional[User_profiles]]:
    """Return the (firm, profile) pair for a user, tolerating duplicate profiles."""
    result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == user_id)
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profiles = result.scalars().all()
    profile = profiles[0] if profiles else None
    if not profile or not profile.firm_id:
        return None, profile

    firm_result = await db.execute(select(Firms).where(Firms.id == profile.firm_id))
    firm = firm_result.scalar_one_or_none()
    return firm, profile


async def get_current_usage_snapshot(
    db: AsyncSession, user_id: str
) -> UsageSnapshot:
    """Return the current month's usage snapshot for a user."""
    await _ensure_firms_columns(db)
    await _ensure_monthly_usage_table(db)

    firm, _profile = await get_firm_for_user(db, user_id)
    tier = normalize_tier(firm.invoice_tier if firm and firm.invoice_tier else (
        firm.subscription_tier if firm else None
    ))
    monthly_limit = get_monthly_limit(tier)

    now = datetime.now(timezone.utc)
    year, month = now.year, now.month

    row_result = await db.execute(
        text(
            """
            SELECT invoices_used
            FROM monthly_usage
            WHERE user_id = :uid AND year = :y AND month = :m
            LIMIT 1
            """
        ),
        {"uid": user_id, "y": year, "m": month},
    )
    row = row_result.mappings().first()
    invoices_used = int(row["invoices_used"]) if row else 0

    return UsageSnapshot(
        user_id=user_id,
        firm_id=firm.id if firm else None,
        tier=tier,
        monthly_limit=monthly_limit,
        invoices_used=invoices_used,
        year=year,
        month=month,
    )


async def check_usage_allowed(db: AsyncSession, user_id: str) -> UsageSnapshot:
    """Return the current snapshot. Caller decides whether to 403 on is_over_limit."""
    return await get_current_usage_snapshot(db, user_id)


async def increment_usage(db: AsyncSession, user_id: str) -> int:
    """Atomically increment the current month's invoice counter for the user.

    Returns the new `invoices_used` value. Commits within this call.
    """
    await _ensure_monthly_usage_table(db)

    firm, _profile = await get_firm_for_user(db, user_id)
    firm_id = firm.id if firm else None

    now = datetime.now(timezone.utc)
    year, month = now.year, now.month

    try:
        result = await db.execute(
            text(
                """
                INSERT INTO monthly_usage (user_id, firm_id, year, month, invoices_used, updated_at)
                VALUES (:uid, :fid, :y, :m, 1, NOW())
                ON CONFLICT (user_id, year, month)
                DO UPDATE SET
                    invoices_used = monthly_usage.invoices_used + 1,
                    firm_id = COALESCE(EXCLUDED.firm_id, monthly_usage.firm_id),
                    updated_at = NOW()
                RETURNING invoices_used
                """
            ),
            {"uid": user_id, "fid": firm_id, "y": year, "m": month},
        )
        new_val = result.scalar_one()
        await db.commit()
        return int(new_val)
    except Exception as e:
        await db.rollback()
        logger.exception("increment_usage failed for user=%s: %s", user_id, e)
        # Don't block the user — return 0 as a safe fallback
        return 0