import json
import logging
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, func, and_, extract, text
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from dependencies.auth import get_current_user
from models.invoices import Invoices
from models.user_profiles import User_profiles
from models.firms import Firms
from models.auth import User
from schemas.auth import UserResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/firm-admin", tags=["firm-admin"])


class FirmOverview(BaseModel):
    total_invoices_this_month: int = 0
    active_users_this_month: int = 0
    avg_invoices_per_user: float = 0.0
    # Firm-wide average MOCI compliance score (0-10) across all invoices
    # processed this month. null when there are zero scored invoices.
    avg_moci_this_month: Optional[float] = None
    # Firm-wide XBRL readiness percentage (0-100). Represents the share of
    # this month's invoices that are XBRL-ready (compliance_score >= 7/10).
    # null when there are zero scored invoices this month.
    xbrl_readiness_this_month: Optional[float] = None


class UserActivity(BaseModel):
    user_id: str
    user_name: str
    user_email: str
    invoice_count: int = 0


class FirmInvoice(BaseModel):
    id: int
    user_id: str
    user_name: Optional[str] = None
    vendor_name: Optional[str] = None
    vendor_address: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    total_amount: Optional[float] = None
    vendor_cr_number: Optional[str] = None
    buyer_name: Optional[str] = None
    buyer_address: Optional[str] = None
    payment_method: Optional[str] = None
    line_items: Optional[str] = None
    has_bilingual: Optional[bool] = None
    file_key: Optional[str] = None
    payment_status: Optional[str] = None
    status: str

    class Config:
        from_attributes = True


class FirmInvoiceListResponse(BaseModel):
    items: List[FirmInvoice]
    total: int
    skip: int
    limit: int


class TeamMember(BaseModel):
    user_id: str
    name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    invoice_count_this_month: int = 0
    # Average MOCI compliance score (0-10) for invoices the member processed
    # this month. null when the member has no scored invoices this month.
    avg_moci_this_month: Optional[float] = None
    last_active: Optional[str] = None
    # Absolute timestamp (UTC ISO) of last login. Frontend converts to AST.
    last_login_at: Optional[str] = None


class FirmDashboardResponse(BaseModel):
    overview: FirmOverview
    user_activity: List[UserActivity]
    team_members: List[TeamMember]
    # Firm tier + per-user monthly invoice quota for this firm.
    tier: str = "Starter"
    per_user_limit: Optional[int] = None  # null = Unlimited


class MonthlyInvoicePoint(BaseModel):
    month: str  # "YYYY-MM"
    label: str  # "Feb", "Mar", "Apr"
    count: int


class TeamPerformanceRow(BaseModel):
    user_id: str
    name: str
    invoice_count: int = 0  # current month count (used for sorting)
    monthly: List[MonthlyInvoicePoint] = []


class TeamPerformanceResponse(BaseModel):
    period: str
    items: List[TeamPerformanceRow]


async def get_user_firm_id(db: AsyncSession, user_id: str) -> Optional[int]:
    """Get the firm_id for a user from their profile."""
    result = await db.execute(
        select(User_profiles.firm_id).where(User_profiles.user_id == user_id)
    )
    row = result.scalar_one_or_none()
    return row


async def verify_firm_admin(db: AsyncSession, user_id: str) -> int:
    """Verify user is a firm admin and return firm_id."""
    result = await db.execute(
        select(User_profiles).where(User_profiles.user_id == user_id)
    )
    profile = result.scalar_one_or_none()

    if not profile or not profile.firm_id:
        raise HTTPException(status_code=403, detail="User is not associated with any firm")

    if profile.role != "admin":
        raise HTTPException(status_code=403, detail="User does not have admin role for this firm")

    return profile.firm_id


class FirmSetupResponse(BaseModel):
    firm_id: int
    firm_name: str
    message: str
    # True when the firm was just auto-provisioned with a placeholder name
    # (or the admin has never explicitly chosen one), so the frontend should
    # prompt for a real firm name via the onboarding dialog.
    needs_onboarding: bool = False


# Placeholder firm names produced by auto-provisioning. When the firm is
# still using one of these, the frontend onboarding flow should prompt the
# admin for a real firm name on their next login.
_PLACEHOLDER_FIRM_NAMES = {"my firm"}


def _is_placeholder_firm_name(name: Optional[str], user_name: Optional[str]) -> bool:
    """Return True when `name` is a system-generated placeholder (either the
    default "My Firm" or the auto-suffixed "<User>'s Firm")."""
    if not name:
        return True
    lowered = name.strip().lower()
    if lowered in _PLACEHOLDER_FIRM_NAMES:
        return True
    if user_name and lowered == f"{user_name.strip().lower()}'s firm":
        return True
    return False


@router.post("/setup", response_model=FirmSetupResponse)
async def setup_firm(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Auto-provision a firm for the current user if they don't have one.
    Creates a new firm using the user's company_name (or a default),
    then associates the user as admin of that firm.

    Returns `needs_onboarding=True` when the firm is still using a
    system-generated placeholder name so the frontend can prompt the admin
    to pick a real firm name.
    """
    user_id = str(current_user.id)

    # Check if user already has a firm
    result = await db.execute(
        select(User_profiles).where(User_profiles.user_id == user_id)
    )
    profile = result.scalar_one_or_none()

    if profile and profile.firm_id:
        # Already has a firm — just ensure admin role
        if profile.role != "admin":
            profile.role = "admin"
            await db.commit()
            await db.refresh(profile)

        # Fetch firm name
        firm_result = await db.execute(
            select(Firms).where(Firms.id == profile.firm_id)
        )
        firm = firm_result.scalar_one_or_none()
        firm_name = firm.firm_name if firm else "My Firm"

        return FirmSetupResponse(
            firm_id=profile.firm_id,
            firm_name=firm_name,
            message="Firm already associated",
            needs_onboarding=_is_placeholder_firm_name(
                firm_name, current_user.name
            ),
        )

    # Determine firm name from profile or user info
    firm_name = "My Firm"
    if profile and profile.company_name and profile.company_name.strip():
        firm_name = profile.company_name.strip()
    elif current_user.name:
        firm_name = f"{current_user.name}'s Firm"

    # Create a new firm
    now = datetime.now(timezone.utc)
    new_firm = Firms(
        firm_name=firm_name,
        seats=10,
        subscription_tier="professional",
        created_at=now,
        updated_at=now,
    )
    db.add(new_firm)
    await db.flush()  # Get the firm id

    if profile:
        # Update existing profile with firm association
        profile.firm_id = new_firm.id
        profile.role = "admin"
    else:
        # Create a new profile for the user
        new_profile = User_profiles(
            user_id=user_id,
            full_name=current_user.name or "Admin",
            company_name=firm_name,
            firm_id=new_firm.id,
            role="admin",
        )
        db.add(new_profile)

    await db.commit()

    logger.info(f"Auto-provisioned firm '{firm_name}' (id={new_firm.id}) for user {user_id}")

    return FirmSetupResponse(
        firm_id=new_firm.id,
        firm_name=firm_name,
        message="Firm created and user set as admin",
        # A freshly-provisioned firm always needs onboarding unless the
        # admin's profile supplied a real company_name upstream.
        needs_onboarding=_is_placeholder_firm_name(firm_name, current_user.name),
    )


# ── Firm details (get / update) ──────────────────────────────────────────


class FirmDetailsResponse(BaseModel):
    firm_id: int
    firm_name: str
    tier: str
    per_user_limit: Optional[int] = None
    seats: Optional[int] = None
    created_at: Optional[str] = None


class UpdateFirmRequest(BaseModel):
    firm_name: Optional[str] = None


@router.get("/firm", response_model=FirmDetailsResponse)
async def get_firm_details(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return current firm details for the logged-in firm admin."""
    firm_id = await verify_firm_admin(db, str(current_user.id))

    firm_row = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm_obj = firm_row.scalar_one_or_none()
    if not firm_obj:
        raise HTTPException(status_code=404, detail="Firm not found")

    try:
        from services.usage import normalize_tier, get_monthly_limit
        raw_tier = (
            getattr(firm_obj, "invoice_tier", None)
            or getattr(firm_obj, "subscription_tier", None)
        )
        tier = normalize_tier(raw_tier)
        per_user_limit = get_monthly_limit(tier)
    except Exception:
        tier = "Starter"
        per_user_limit = 500

    created_at_iso: Optional[str] = None
    if getattr(firm_obj, "created_at", None):
        try:
            created_at_iso = firm_obj.created_at.astimezone(timezone.utc).isoformat()
        except (AttributeError, ValueError):
            created_at_iso = None

    return FirmDetailsResponse(
        firm_id=firm_id,
        firm_name=firm_obj.firm_name,
        tier=tier,
        per_user_limit=per_user_limit,
        seats=getattr(firm_obj, "seats", None),
        created_at=created_at_iso,
    )


@router.patch("/firm", response_model=FirmDetailsResponse)
async def update_firm_details(
    payload: UpdateFirmRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update the current firm's name. Firm admin only."""
    firm_id = await verify_firm_admin(db, str(current_user.id))

    firm_row = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm_obj = firm_row.scalar_one_or_none()
    if not firm_obj:
        raise HTTPException(status_code=404, detail="Firm not found")

    if payload.firm_name is not None:
        new_name = payload.firm_name.strip()
        if not new_name:
            raise HTTPException(
                status_code=400, detail="Firm name cannot be empty"
            )
        if len(new_name) > 255:
            raise HTTPException(
                status_code=400,
                detail="Firm name must be 255 characters or fewer",
            )
        firm_obj.firm_name = new_name
        firm_obj.updated_at = datetime.now(timezone.utc)

    try:
        await db.commit()
        await db.refresh(firm_obj)
    except Exception as exc:
        await db.rollback()
        logger.error(f"Failed to update firm {firm_id}: {exc}")
        raise HTTPException(
            status_code=500, detail="Failed to update firm"
        ) from exc

    try:
        from services.usage import normalize_tier, get_monthly_limit
        raw_tier = (
            getattr(firm_obj, "invoice_tier", None)
            or getattr(firm_obj, "subscription_tier", None)
        )
        tier = normalize_tier(raw_tier)
        per_user_limit = get_monthly_limit(tier)
    except Exception:
        tier = "Starter"
        per_user_limit = 500

    created_at_iso: Optional[str] = None
    if getattr(firm_obj, "created_at", None):
        try:
            created_at_iso = firm_obj.created_at.astimezone(timezone.utc).isoformat()
        except (AttributeError, ValueError):
            created_at_iso = None

    logger.info(f"Firm {firm_id} updated by user {current_user.id}")
    return FirmDetailsResponse(
        firm_id=firm_id,
        firm_name=firm_obj.firm_name,
        tier=tier,
        per_user_limit=per_user_limit,
        seats=getattr(firm_obj, "seats", None),
        created_at=created_at_iso,
    )


@router.get("/dashboard", response_model=FirmDashboardResponse)
async def get_firm_dashboard(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get firm-level admin dashboard data."""
    firm_id = await verify_firm_admin(db, str(current_user.id))

    now = datetime.now(timezone.utc)
    current_month = now.month
    current_year = now.year

    # Get all user_ids in this firm
    firm_users_result = await db.execute(
        select(User_profiles).where(User_profiles.firm_id == firm_id)
    )
    firm_profiles = firm_users_result.scalars().all()
    firm_user_ids = [p.user_id for p in firm_profiles]

    if not firm_user_ids:
        return FirmDashboardResponse(
            overview=FirmOverview(),
            user_activity=[],
            team_members=[],
        )

    # Get all firm invoices (no compliance/KWD aggregations fetched for admin page)
    all_invoices_result = await db.execute(
        select(Invoices).where(Invoices.user_id.in_(firm_user_ids))
    )
    all_invoices = all_invoices_result.scalars().all()

    # Filter this month's invoices
    month_invoices = []
    for inv in all_invoices:
        if inv.invoice_date:
            try:
                inv_date = datetime.strptime(inv.invoice_date[:10], "%Y-%m-%d")
                if inv_date.month == current_month and inv_date.year == current_year:
                    month_invoices.append(inv)
            except (ValueError, TypeError):
                pass

    # Overview (supervisory metrics only — no KWD/compliance aggregations)
    total_invoices_this_month = len(month_invoices)
    active_user_ids = set(inv.user_id for inv in month_invoices)
    active_users_this_month = len(active_user_ids)
    avg_invoices_per_user = (
        round(total_invoices_this_month / active_users_this_month, 1)
        if active_users_this_month > 0
        else 0.0
    )

    # Firm-wide avg MOCI compliance score this month (0-10 scale)
    scored_month = [
        inv.compliance_score for inv in month_invoices
        if inv.compliance_score is not None
    ]
    avg_moci_firm: Optional[float] = (
        round(sum(scored_month) / len(scored_month), 1)
        if scored_month else None
    )

    # Firm-wide XBRL readiness (0-100%). Driven by the Financial Statements
    # module: % of clients whose FS readiness score is ≥ 80/100. We reuse the
    # shared `_compute_xbrl_readiness` helper so the stat card and modal stay
    # in lock-step. Falls back to None when the firm has no client files yet.
    try:
        _xbrl_summary = await _compute_xbrl_readiness(db, firm_id)
        xbrl_readiness_firm: Optional[float] = _xbrl_summary.readiness_pct
    except Exception:
        # Defensive: never fail the dashboard overview because of readiness aggregation.
        xbrl_readiness_firm = None

    overview = FirmOverview(
        total_invoices_this_month=total_invoices_this_month,
        active_users_this_month=active_users_this_month,
        avg_invoices_per_user=avg_invoices_per_user,
        avg_moci_this_month=avg_moci_firm,
        xbrl_readiness_this_month=xbrl_readiness_firm,
    )

    # Get user info for mapping
    users_result = await db.execute(
        select(User).where(User.id.in_(firm_user_ids))
    )
    users_map = {u.id: u for u in users_result.scalars().all()}

    # Per-user activity (this month)
    user_invoice_counts: dict[str, int] = {}
    for inv in month_invoices:
        user_invoice_counts[inv.user_id] = user_invoice_counts.get(inv.user_id, 0) + 1

    user_activity = []
    for uid in firm_user_ids:
        u = users_map.get(uid)
        user_activity.append(UserActivity(
            user_id=uid,
            user_name=u.name if u else uid[:8],
            user_email=u.email if u else "",
            invoice_count=user_invoice_counts.get(uid, 0),
        ))

    # Sort by invoice count descending
    user_activity.sort(key=lambda x: x.invoice_count, reverse=True)

    # Team members
    # Get last invoice date per user as "last active"
    user_last_active: dict[str, str] = {}
    for inv in all_invoices:
        if inv.invoice_date:
            current_last = user_last_active.get(inv.user_id, "")
            if inv.invoice_date > current_last:
                user_last_active[inv.user_id] = inv.invoice_date

    # Count this month's invoices per user
    user_month_counts: dict[str, int] = {}
    # Accumulate scored invoices per user for avg MOCI computation
    user_month_moci_scores: dict[str, List[int]] = {}
    for inv in month_invoices:
        user_month_counts[inv.user_id] = user_month_counts.get(inv.user_id, 0) + 1
        if inv.compliance_score is not None:
            user_month_moci_scores.setdefault(inv.user_id, []).append(inv.compliance_score)

    team_members = []
    for profile in firm_profiles:
        u = users_map.get(profile.user_id)
        last_login_iso = None
        if u and getattr(u, "last_login", None):
            try:
                last_login_iso = u.last_login.astimezone(timezone.utc).isoformat()
            except (AttributeError, ValueError):
                last_login_iso = None

        scores = user_month_moci_scores.get(profile.user_id, [])
        avg_moci_member: Optional[float] = (
            round(sum(scores) / len(scores), 1) if scores else None
        )

        team_members.append(TeamMember(
            user_id=profile.user_id,
            name=u.name if u else profile.full_name,
            email=u.email if u else None,
            role=profile.role or "member",
            invoice_count_this_month=user_month_counts.get(profile.user_id, 0),
            avg_moci_this_month=avg_moci_member,
            last_active=user_last_active.get(profile.user_id),
            last_login_at=last_login_iso,
        ))

    # Resolve firm tier + per-user monthly quota
    try:
        from services.usage import normalize_tier, get_monthly_limit
        firm_row = await db.execute(select(Firms).where(Firms.id == firm_id))
        firm_obj = firm_row.scalar_one_or_none()
        raw_tier = (
            getattr(firm_obj, "invoice_tier", None)
            or getattr(firm_obj, "subscription_tier", None)
        ) if firm_obj else None
        tier = normalize_tier(raw_tier)
        per_user_limit = get_monthly_limit(tier)
    except Exception:
        tier = "Starter"
        per_user_limit = 500

    return FirmDashboardResponse(
        overview=overview,
        user_activity=user_activity,
        team_members=team_members,
        tier=tier,
        per_user_limit=per_user_limit,
    )


# ── Period-window helpers (shared by team-performance & moci-by-member) ──
def _resolve_period_window(
    period: str, now: datetime
) -> Tuple[str, datetime, datetime, str]:
    """Return (normalized_period, start_dt, end_dt, label) for a period.

    Windows use UTC-naive boundaries at day granularity since Invoices.invoice_date
    is stored as a "YYYY-MM-DD" string. `end_dt` is exclusive.
    """
    p = (period or "monthly").lower()
    if p not in ("daily", "weekly", "monthly"):
        p = "monthly"

    today = datetime(now.year, now.month, now.day)
    month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                   "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

    if p == "daily":
        start = today
        end = today + timedelta(days=1)
        label = f"Today ({month_names[today.month - 1]} {today.day})"
    elif p == "weekly":
        # ISO week: Monday = weekday 0
        start = today - timedelta(days=today.weekday())
        end = today + timedelta(days=1)
        label = (
            f"This Week ({month_names[start.month - 1]} {start.day} – "
            f"{month_names[today.month - 1]} {today.day})"
        )
    else:  # monthly
        start = datetime(today.year, today.month, 1)
        # First day of next month
        if today.month == 12:
            end = datetime(today.year + 1, 1, 1)
        else:
            end = datetime(today.year, today.month + 1, 1)
        label = f"This Month ({month_names[today.month - 1]} {today.year})"

    return p, start, end, label


def _invoice_date_in_window(
    inv_date: Optional[str], start: datetime, end: datetime
) -> bool:
    """Return True if `inv_date` (YYYY-MM-DD string) falls inside [start, end)."""
    if not inv_date:
        return False
    try:
        d = datetime.strptime(inv_date[:10], "%Y-%m-%d")
    except (ValueError, TypeError):
        return False
    return start <= d < end


@router.get("/team-performance", response_model=TeamPerformanceResponse)
async def get_team_performance(
    period: str = "monthly",
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return invoice volume per user for the selected period window.

    ``period`` is one of ``daily``, ``weekly``, ``monthly`` (default ``monthly``).
    The response bucket is a single point (the window) per user — the legacy
    ``monthly`` list is kept for backward compatibility but now contains at
    most one entry describing the current window.
    """
    firm_id = await verify_firm_admin(db, str(current_user.id))

    now = datetime.now(timezone.utc)
    norm_period, win_start, win_end, win_label = _resolve_period_window(period, now)

    # Get firm users
    firm_users_result = await db.execute(
        select(User_profiles).where(User_profiles.firm_id == firm_id)
    )
    firm_profiles = firm_users_result.scalars().all()
    firm_user_ids = [p.user_id for p in firm_profiles]

    if not firm_user_ids:
        return TeamPerformanceResponse(period=norm_period, items=[])

    # Fetch invoices for firm users
    invoices_result = await db.execute(
        select(Invoices.user_id, Invoices.invoice_date).where(
            Invoices.user_id.in_(firm_user_ids)
        )
    )
    rows = invoices_result.fetchall()

    # Per-user count inside the window
    per_user_count: dict[str, int] = {uid: 0 for uid in firm_user_ids}
    for uid, inv_date in rows:
        if _invoice_date_in_window(inv_date, win_start, win_end):
            per_user_count[uid] = per_user_count.get(uid, 0) + 1

    # Map user_id → display name
    users_result = await db.execute(
        select(User).where(User.id.in_(firm_user_ids))
    )
    users_map = {u.id: u for u in users_result.scalars().all()}
    profile_name_map = {p.user_id: p.full_name for p in firm_profiles}

    # Synthetic single-bucket key for compatibility with existing frontend
    # grouped-bar rendering (it treats `monthly[].month` as the series key).
    bucket_key = f"{norm_period}:{win_start.strftime('%Y-%m-%d')}"
    bucket_label = win_label

    items: List[TeamPerformanceRow] = []
    for uid in firm_user_ids:
        u = users_map.get(uid)
        display_name = (
            (u.name if u else None)
            or profile_name_map.get(uid)
            or (u.email if u else None)
            or uid[:8]
        )
        count = per_user_count.get(uid, 0)
        monthly_points: List[MonthlyInvoicePoint] = []
        if count > 0:
            monthly_points.append(
                MonthlyInvoicePoint(
                    month=bucket_key,
                    label=bucket_label,
                    count=count,
                )
            )
        items.append(
            TeamPerformanceRow(
                user_id=uid,
                name=display_name,
                invoice_count=count,
                monthly=monthly_points,
            )
        )

    # Sort by window count descending
    items.sort(key=lambda x: x.invoice_count, reverse=True)

    return TeamPerformanceResponse(period=norm_period, items=items)


class MociMemberRow(BaseModel):
    user_id: str
    name: str
    avg_moci: Optional[float] = None
    invoices_count: int = 0


class MociByMemberResponse(BaseModel):
    period: str
    period_label: str
    members: List[MociMemberRow]


@router.get(
    "/moci-compliance-by-member", response_model=MociByMemberResponse
)
async def get_moci_compliance_by_member(
    period: str = "monthly",
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return avg MOCI score per team member for the selected period window.

    ``period`` is one of ``daily``, ``weekly``, ``monthly`` (default ``monthly``).
    Members with no invoices in the window are still included, with
    ``avg_moci=null`` and ``invoices_count=0`` — the frontend filters them out
    when building the chart.
    """
    firm_id = await verify_firm_admin(db, str(current_user.id))

    now = datetime.now(timezone.utc)
    norm_period, win_start, win_end, win_label = _resolve_period_window(period, now)

    firm_users_result = await db.execute(
        select(User_profiles).where(User_profiles.firm_id == firm_id)
    )
    firm_profiles = firm_users_result.scalars().all()
    firm_user_ids = [p.user_id for p in firm_profiles]

    if not firm_user_ids:
        return MociByMemberResponse(
            period=norm_period, period_label=win_label, members=[]
        )

    invoices_result = await db.execute(
        select(Invoices).where(Invoices.user_id.in_(firm_user_ids))
    )
    all_invoices = invoices_result.scalars().all()

    per_user_scores: dict[str, List[int]] = {}
    per_user_count: dict[str, int] = {}
    for inv in all_invoices:
        if not _invoice_date_in_window(inv.invoice_date, win_start, win_end):
            continue
        per_user_count[inv.user_id] = per_user_count.get(inv.user_id, 0) + 1
        if inv.compliance_score is not None:
            per_user_scores.setdefault(inv.user_id, []).append(inv.compliance_score)

    users_result = await db.execute(
        select(User).where(User.id.in_(firm_user_ids))
    )
    users_map = {u.id: u for u in users_result.scalars().all()}
    profile_name_map = {p.user_id: p.full_name for p in firm_profiles}

    members: List[MociMemberRow] = []
    for uid in firm_user_ids:
        u = users_map.get(uid)
        display_name = (
            (u.name if u else None)
            or profile_name_map.get(uid)
            or (u.email if u else None)
            or uid[:8]
        )
        scores = per_user_scores.get(uid, [])
        avg_moci = (
            round(sum(scores) / len(scores), 1) if scores else None
        )
        members.append(
            MociMemberRow(
                user_id=uid,
                name=display_name,
                avg_moci=avg_moci,
                invoices_count=per_user_count.get(uid, 0),
            )
        )

    members.sort(
        key=lambda m: (m.avg_moci if m.avg_moci is not None else -1),
        reverse=True,
    )

    return MociByMemberResponse(
        period=norm_period, period_label=win_label, members=members
    )


class TeamMemberInvoiceRow(BaseModel):
    client_id: Optional[int] = None
    client_name: Optional[str] = None
    compliance_score: Optional[int] = None
    confidence_score: Optional[int] = None
    id: int
    vendor_name: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    total_amount: Optional[float] = None
    status: str


class TeamMemberInvoiceLogResponse(BaseModel):
    user_id: str
    user_name: str
    total: int
    items: List[TeamMemberInvoiceRow]


@router.get(
    "/team-members/{user_id}/invoices",
    response_model=TeamMemberInvoiceLogResponse,
)
async def get_team_member_invoice_log(
    user_id: str,
    limit: int = Query(100, ge=1, le=500),
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the invoice log for a single team member (firm admin only).

    Verifies the requested user belongs to the same firm as the caller.
    """
    firm_id = await verify_firm_admin(db, str(current_user.id))

    # Ensure target user belongs to the caller's firm
    target_result = await db.execute(
        select(User_profiles).where(User_profiles.user_id == user_id)
    )
    target_profile = target_result.scalar_one_or_none()
    if not target_profile or target_profile.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Team member not found in your firm")

    # Resolve display name
    user_row = await db.execute(select(User).where(User.id == user_id))
    user_obj = user_row.scalar_one_or_none()
    display_name = (
        (user_obj.name if user_obj else None)
        or target_profile.full_name
        or (user_obj.email if user_obj else None)
        or user_id[:8]
    )

    # Fetch invoices for that user, newest first by invoice_date
    invoices_result = await db.execute(
        select(Invoices)
        .where(Invoices.user_id == user_id)
        .order_by(Invoices.invoice_date.desc().nullslast(), Invoices.id.desc())
        .limit(limit)
    )
    invoices = invoices_result.scalars().all()

    # Resolve client file names for grouping in the UI
    client_ids = {inv.client_id for inv in invoices if inv.client_id is not None}
    client_name_map: dict[int, str] = {}
    if client_ids:
        from models.client_files import ClientFiles

        cf_result = await db.execute(
            select(ClientFiles).where(ClientFiles.id.in_(client_ids))
        )
        for cf in cf_result.scalars().all():
            client_name_map[cf.id] = cf.name

    items = [
        TeamMemberInvoiceRow(
            id=inv.id,
            vendor_name=inv.vendor_name,
            invoice_number=inv.invoice_number,
            invoice_date=inv.invoice_date,
            total_amount=float(inv.total_amount) if inv.total_amount is not None else None,
            status=inv.status or "",
            client_id=inv.client_id,
            client_name=client_name_map.get(inv.client_id) if inv.client_id else None,
            compliance_score=inv.compliance_score,
            confidence_score=inv.confidence_score,
        )
        for inv in invoices
    ]

    return TeamMemberInvoiceLogResponse(
        user_id=user_id,
        user_name=display_name,
        total=len(items),
        items=items,
    )


@router.get("/invoices", response_model=FirmInvoiceListResponse)
async def get_firm_invoices(
    user_filter: Optional[str] = Query(None, description="Filter by user_id"),
    date_from: Optional[str] = Query(None, description="Filter from date (YYYY-MM-DD)"),
    date_to: Optional[str] = Query(None, description="Filter to date (YYYY-MM-DD)"),
    compliance: Optional[str] = Query(None, description="Filter: compliant or missing"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get all firm invoices with filters."""
    firm_id = await verify_firm_admin(db, str(current_user.id))

    # Get all user_ids in this firm
    firm_users_result = await db.execute(
        select(User_profiles.user_id).where(User_profiles.firm_id == firm_id)
    )
    firm_user_ids = [r[0] for r in firm_users_result.fetchall()]

    if not firm_user_ids:
        return FirmInvoiceListResponse(items=[], total=0, skip=skip, limit=limit)

    # Build query
    query = select(Invoices).where(Invoices.user_id.in_(firm_user_ids))

    if user_filter:
        query = query.where(Invoices.user_id == user_filter)

    results = await db.execute(query.order_by(Invoices.id.desc()))
    all_invoices = results.scalars().all()

    # Apply date and compliance filters in Python for simplicity
    filtered = []
    for inv in all_invoices:
        # Date filter
        if date_from and inv.invoice_date:
            if inv.invoice_date < date_from:
                continue
        if date_to and inv.invoice_date:
            if inv.invoice_date > date_to:
                continue

        # Compliance filter
        if compliance == "compliant":
            if not (inv.vendor_cr_number and inv.vendor_cr_number.strip()):
                continue
        elif compliance == "missing":
            if inv.vendor_cr_number and inv.vendor_cr_number.strip():
                continue

        filtered.append(inv)

    total = len(filtered)
    page_items = filtered[skip:skip + limit]

    # Get user names
    users_result = await db.execute(
        select(User).where(User.id.in_(firm_user_ids))
    )
    users_map = {u.id: u for u in users_result.scalars().all()}

    items = []
    for inv in page_items:
        u = users_map.get(inv.user_id)
        items.append(FirmInvoice(
            id=inv.id,
            user_id=inv.user_id,
            user_name=u.name if u else inv.user_id[:8],
            vendor_name=inv.vendor_name,
            vendor_address=inv.vendor_address,
            invoice_number=inv.invoice_number,
            invoice_date=inv.invoice_date,
            total_amount=inv.total_amount,
            vendor_cr_number=inv.vendor_cr_number,
            buyer_name=inv.buyer_name,
            buyer_address=inv.buyer_address,
            payment_method=inv.payment_method,
            line_items=inv.line_items,
            has_bilingual=inv.has_bilingual,
            file_key=inv.file_key,
            payment_status=inv.payment_status,
            status=inv.status,
        ))

    return FirmInvoiceListResponse(
        items=items,
        total=total,
        skip=skip,
        limit=limit,
    )


# ── Team Invites (firm admin invites members to their own firm) ──────────────

async def _ensure_firm_invites_table(db: AsyncSession) -> None:
    """Ensure the firm_invites table and required columns exist.

    Safe to call multiple times. Mirrors the migration in super_admin so that
    firm-admin-scoped invites can share the same table.
    """
    try:
        await db.execute(text(
            """
            CREATE TABLE IF NOT EXISTS firm_invites (
                id SERIAL PRIMARY KEY,
                token VARCHAR(128) NOT NULL UNIQUE,
                firm_name VARCHAR(255) NOT NULL,
                subscription_tier VARCHAR(64),
                seats INTEGER,
                invitee_email VARCHAR(255),
                created_by VARCHAR(128) NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                expires_at TIMESTAMPTZ NOT NULL,
                accepted_at TIMESTAMPTZ,
                firm_id INTEGER
            )
            """
        ))
        await db.execute(text(
            "ALTER TABLE firm_invites ADD COLUMN IF NOT EXISTS seats_purchased INTEGER"
        ))
        await db.execute(text(
            "ALTER TABLE firm_invites ADD COLUMN IF NOT EXISTS invoice_tier VARCHAR(64)"
        ))
        await db.commit()
    except Exception:
        await db.rollback()


def _build_team_invite_link(token: str) -> str:
    """Build an absolute, shareable accept-firm-invite URL."""
    raw = os.environ.get("FRONTEND_URL", "").strip().rstrip("/")
    if not raw or "$$" in raw or not raw.startswith(("http://", "https://")):
        raw = "https://63b4qm.pub.atoms.dev"
    return f"{raw}/accept-firm-invite?token={token}"


def _compute_invite_status(accepted_at, expires_at) -> str:
    if accepted_at:
        return "accepted"
    if expires_at:
        try:
            exp = expires_at
            if isinstance(exp, str):
                exp = datetime.fromisoformat(exp.replace("Z", "+00:00"))
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if exp < datetime.now(timezone.utc):
                return "expired"
        except Exception:
            pass
    return "pending"


class CreateTeamInviteRequest(BaseModel):
    invitee_email: str
    invitee_name: Optional[str] = None
    expires_in_days: int = 14

    class Config:
        extra = "ignore"


class TeamInviteRow(BaseModel):
    id: int
    token: str
    invitee_email: Optional[str] = None
    invitee_name: Optional[str] = None
    created_at: Optional[str] = None
    expires_at: Optional[str] = None
    accepted_at: Optional[str] = None
    firm_id: Optional[int] = None
    invite_link: Optional[str] = None
    status: str = "pending"


class CreateTeamInviteResponse(BaseModel):
    success: bool
    invite: TeamInviteRow


class TeamInviteListResponse(BaseModel):
    invites: List[TeamInviteRow]


def _row_to_team_invite(row: dict, invitee_name: Optional[str] = None) -> TeamInviteRow:
    created_at = row.get("created_at")
    expires_at = row.get("expires_at")
    accepted_at = row.get("accepted_at")
    status = _compute_invite_status(accepted_at, expires_at)
    return TeamInviteRow(
        id=row.get("id"),
        token=row.get("token"),
        invitee_email=row.get("invitee_email"),
        invitee_name=invitee_name,
        created_at=created_at.isoformat() if hasattr(created_at, "isoformat") else created_at,
        expires_at=expires_at.isoformat() if hasattr(expires_at, "isoformat") else expires_at,
        accepted_at=accepted_at.isoformat() if hasattr(accepted_at, "isoformat") else accepted_at,
        firm_id=row.get("firm_id"),
        invite_link=_build_team_invite_link(row.get("token") or ""),
        status=status,
    )


@router.post("/team-invites", response_model=CreateTeamInviteResponse)
async def create_team_invite(
    body: CreateTeamInviteRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create an invite for a new team member to join the firm admin's firm.

    The invite is scoped to the admin's existing firm (firm_id is pre-set),
    so when the invitee accepts, they are added to that firm rather than
    creating a new one.
    """
    firm_id = await verify_firm_admin(db, str(current_user.id))
    await _ensure_firm_invites_table(db)

    # Look up firm for context (firm_name is required by schema)
    firm_result = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm = firm_result.scalar_one_or_none()
    if not firm:
        raise HTTPException(status_code=404, detail="Firm not found")

    invitee_email = body.invitee_email.strip().lower()

    # Prevent inviting an already-active firm member (by email)
    existing_user_result = await db.execute(
        select(User).where(func.lower(User.email) == invitee_email)
    )
    existing_user = existing_user_result.scalar_one_or_none()
    if existing_user:
        existing_profile_result = await db.execute(
            select(User_profiles).where(
                and_(
                    User_profiles.user_id == str(existing_user.id),
                    User_profiles.firm_id == firm_id,
                )
            )
        )
        if existing_profile_result.scalar_one_or_none():
            raise HTTPException(
                status_code=400,
                detail="This email is already a member of your firm.",
            )

    # Reject duplicate active (pending, non-expired) invites for same email+firm
    now = datetime.now(timezone.utc)
    dup_result = await db.execute(
        text(
            """
            SELECT id, expires_at, accepted_at
            FROM firm_invites
            WHERE firm_id = :firm_id
              AND LOWER(invitee_email) = :email
              AND accepted_at IS NULL
              AND expires_at > :now
            ORDER BY id DESC
            LIMIT 1
            """
        ),
        {"firm_id": firm_id, "email": invitee_email, "now": now},
    )
    dup = dup_result.mappings().first()
    if dup:
        raise HTTPException(
            status_code=400,
            detail="An active invite already exists for this email.",
        )

    token = secrets.token_urlsafe(32)
    days = max(1, min(90, int(body.expires_in_days or 14)))
    expires_at = now + timedelta(days=days)

    try:
        insert_result = await db.execute(
            text(
                """
                INSERT INTO firm_invites (
                    token, firm_name, invitee_email, created_by,
                    created_at, expires_at, firm_id,
                    seats_purchased, invoice_tier
                ) VALUES (
                    :token, :firm_name, :invitee_email, :created_by,
                    :created_at, :expires_at, :firm_id,
                    :seats_purchased, :invoice_tier
                )
                RETURNING id, token, firm_id, invitee_email, created_at, expires_at, accepted_at
                """
            ),
            {
                "token": token,
                "firm_name": firm.firm_name,
                "invitee_email": invitee_email,
                "created_by": str(current_user.id),
                "created_at": now,
                "expires_at": expires_at,
                "firm_id": firm_id,
                "seats_purchased": getattr(firm, "seats_purchased", None) or getattr(firm, "seats", None) or 1,
                "invoice_tier": getattr(firm, "invoice_tier", None) or getattr(firm, "subscription_tier", None) or "Starter",
            },
        )
        row = insert_result.mappings().first()
        await db.commit()
    except Exception as exc:
        await db.rollback()
        logger.error(f"Failed to create team invite: {exc}")
        raise HTTPException(status_code=500, detail="Failed to create invite") from exc

    invite = _row_to_team_invite(dict(row), invitee_name=body.invitee_name)
    logger.info(f"Firm admin {current_user.id} invited {invitee_email} to firm {firm_id}")
    return CreateTeamInviteResponse(success=True, invite=invite)


@router.get("/team-invites", response_model=TeamInviteListResponse)
async def list_team_invites(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all team invites created for the current firm admin's firm."""
    firm_id = await verify_firm_admin(db, str(current_user.id))
    await _ensure_firm_invites_table(db)

    result = await db.execute(
        text(
            """
            SELECT id, token, invitee_email, firm_id,
                   created_at, expires_at, accepted_at
            FROM firm_invites
            WHERE firm_id = :firm_id
            ORDER BY id DESC
            LIMIT 200
            """
        ),
        {"firm_id": firm_id},
    )
    rows = result.mappings().all()
    invites = [_row_to_team_invite(dict(r)) for r in rows]
    return TeamInviteListResponse(invites=invites)


@router.delete("/team-invites/{invite_id}")
async def revoke_team_invite(
    invite_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Revoke (delete) a pending team invite belonging to the admin's firm."""
    firm_id = await verify_firm_admin(db, str(current_user.id))
    await _ensure_firm_invites_table(db)

    # Ensure the invite belongs to this firm and is still pending
    check_result = await db.execute(
        text(
            """
            SELECT id, accepted_at
            FROM firm_invites
            WHERE id = :id AND firm_id = :firm_id
            LIMIT 1
            """
        ),
        {"id": invite_id, "firm_id": firm_id},
    )
    row = check_result.mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Invite not found")
    if row.get("accepted_at"):
        raise HTTPException(status_code=400, detail="Cannot revoke an accepted invite")

    try:
        await db.execute(
            text("DELETE FROM firm_invites WHERE id = :id AND firm_id = :firm_id"),
            {"id": invite_id, "firm_id": firm_id},
        )
        await db.commit()
    except Exception as exc:
        await db.rollback()
        logger.error(f"Failed to revoke invite {invite_id}: {exc}")
        raise HTTPException(status_code=500, detail="Failed to revoke invite") from exc


# ── Team member management (edit name / remove) ──────────────────────────


class UpdateTeamMemberRequest(BaseModel):
    name: Optional[str] = None


class UpdateTeamMemberResponse(BaseModel):
    user_id: str
    name: Optional[str] = None
    success: bool = True


@router.patch(
    "/team-members/{user_id}",
    response_model=UpdateTeamMemberResponse,
)
async def update_team_member(
    user_id: str,
    payload: UpdateTeamMemberRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update a team member's profile info (display name). Firm admin only."""
    firm_id = await verify_firm_admin(db, str(current_user.id))

    # Ensure target user belongs to the caller's firm
    target_result = await db.execute(
        select(User_profiles).where(User_profiles.user_id == user_id)
    )
    target_profile = target_result.scalar_one_or_none()
    if not target_profile or target_profile.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Team member not found in your firm")

    # Update the User.name and User_profiles.full_name fields
    new_name = (payload.name or "").strip()
    if not new_name:
        raise HTTPException(status_code=400, detail="Name cannot be empty")

    try:
        # Update User.name (auth record)
        user_row_result = await db.execute(select(User).where(User.id == user_id))
        user_obj = user_row_result.scalar_one_or_none()
        if user_obj:
            user_obj.name = new_name

        # Update profile.full_name
        target_profile.full_name = new_name

        await db.commit()
    except Exception as exc:
        await db.rollback()
        logger.error(f"Failed to update team member {user_id}: {exc}")
        raise HTTPException(status_code=500, detail="Failed to update team member") from exc

    return UpdateTeamMemberResponse(user_id=user_id, name=new_name, success=True)


class RemoveTeamMemberResponse(BaseModel):
    user_id: str
    success: bool = True


@router.delete(
    "/team-members/{user_id}",
    response_model=RemoveTeamMemberResponse,
)
async def remove_team_member(
    user_id: str,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove a team member from the firm (detach firm_id). Firm admin only.

    Prevents removing self. Does NOT delete the user's auth account or their
    historical invoices — only detaches them from the firm.
    """
    firm_id = await verify_firm_admin(db, str(current_user.id))

    if str(current_user.id) == user_id:
        raise HTTPException(
            status_code=400,
            detail="You cannot remove yourself from the firm",
        )

    target_result = await db.execute(
        select(User_profiles).where(User_profiles.user_id == user_id)
    )
    target_profile = target_result.scalar_one_or_none()
    if not target_profile or target_profile.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Team member not found in your firm")

    try:
        # Detach from firm and clear admin role if any
        target_profile.firm_id = None
        if getattr(target_profile, "role", None) == "admin":
            target_profile.role = "member"
        await db.commit()
    except Exception as exc:
        await db.rollback()
        logger.error(f"Failed to remove team member {user_id}: {exc}")
        raise HTTPException(status_code=500, detail="Failed to remove team member") from exc

    return RemoveTeamMemberResponse(user_id=user_id, success=True)


# ── Compliance Report (firm admin PDF) ───────────────────────────────────


class ComplianceReportUserRow(BaseModel):
    user_id: str
    name: str
    email: Optional[str] = None
    invoices_count: int = 0
    avg_moci: Optional[float] = None


class ComplianceReportFailingCheck(BaseModel):
    check_id: int
    check_name: str
    failure_count: int = 0
    failure_rate: float = 0.0  # 0.0 - 1.0


class ComplianceReportResponse(BaseModel):
    firm_name: str
    report_month: str  # "YYYY-MM"
    overall_avg_moci: Optional[float] = None
    total_invoices_this_month: int = 0
    per_user: List[ComplianceReportUserRow] = []
    failing_checks_ranked: List[ComplianceReportFailingCheck] = []


@router.get("/compliance-report", response_model=ComplianceReportResponse)
async def get_compliance_report(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Aggregate firm-wide MOCI compliance data for the current month.

    The returned payload is consumed by the frontend to render a PDF report.
    Per-check failure counts are recomputed via `compute_compliance_score`
    against each invoice's stored fields so the list stays in sync with the
    canonical rubric in `services/compliance.py`.
    """
    from services.compliance import compute_compliance_score

    firm_id = await verify_firm_admin(db, str(current_user.id))

    now = datetime.now(timezone.utc)
    current_month = now.month
    current_year = now.year
    report_month = f"{current_year:04d}-{current_month:02d}"

    # Resolve firm name
    firm_row = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm_obj = firm_row.scalar_one_or_none()
    firm_name = firm_obj.firm_name if firm_obj else "My Firm"

    # Firm users
    profiles_result = await db.execute(
        select(User_profiles).where(User_profiles.firm_id == firm_id)
    )
    firm_profiles = profiles_result.scalars().all()
    firm_user_ids = [p.user_id for p in firm_profiles]

    if not firm_user_ids:
        return ComplianceReportResponse(
            firm_name=firm_name,
            report_month=report_month,
            overall_avg_moci=None,
            total_invoices_this_month=0,
            per_user=[],
            failing_checks_ranked=[],
        )

    # All firm invoices, then filter to current month by invoice_date
    inv_result = await db.execute(
        select(Invoices).where(Invoices.user_id.in_(firm_user_ids))
    )
    all_invoices = inv_result.scalars().all()

    month_invoices = []
    for inv in all_invoices:
        if not inv.invoice_date:
            continue
        try:
            d = datetime.strptime(inv.invoice_date[:10], "%Y-%m-%d")
        except (ValueError, TypeError):
            continue
        if d.month == current_month and d.year == current_year:
            month_invoices.append(inv)

    # User display names
    users_result = await db.execute(select(User).where(User.id.in_(firm_user_ids)))
    users_map = {u.id: u for u in users_result.scalars().all()}

    # Per-user aggregates
    per_user_counts: dict[str, int] = {}
    per_user_scores: dict[str, List[int]] = {}
    for inv in month_invoices:
        per_user_counts[inv.user_id] = per_user_counts.get(inv.user_id, 0) + 1
        if inv.compliance_score is not None:
            per_user_scores.setdefault(inv.user_id, []).append(inv.compliance_score)

    per_user_rows: List[ComplianceReportUserRow] = []
    for profile in firm_profiles:
        u = users_map.get(profile.user_id)
        name = (
            (u.name if u else None)
            or profile.full_name
            or (u.email if u else None)
            or profile.user_id[:8]
        )
        scores = per_user_scores.get(profile.user_id, [])
        avg_moci = round(sum(scores) / len(scores), 1) if scores else None
        per_user_rows.append(
            ComplianceReportUserRow(
                user_id=profile.user_id,
                name=name,
                email=u.email if u else None,
                invoices_count=per_user_counts.get(profile.user_id, 0),
                avg_moci=avg_moci,
            )
        )

    # Sort per-user: highest invoices first, then name
    per_user_rows.sort(key=lambda r: (-r.invoices_count, r.name.lower()))

    # Firm-wide avg MOCI
    all_scores = [
        inv.compliance_score for inv in month_invoices
        if inv.compliance_score is not None
    ]
    overall_avg = round(sum(all_scores) / len(all_scores), 1) if all_scores else None

    # Failing checks ranking — recompute the 10-check rubric per invoice so the
    # list stays aligned with services/compliance.py.
    check_fail_counts: dict[int, int] = {}
    check_name_map: dict[int, str] = {}
    total_scored_invoices = 0

    for inv in month_invoices:
        payload = {
            "vendor_cr_number": inv.vendor_cr_number,
            "buyer_name": inv.buyer_name,
            "buyer_address": inv.buyer_address,
            "invoice_date": inv.invoice_date,
            "invoice_number": inv.invoice_number,
            "total_amount": inv.total_amount,
            "currency": inv.currency,
            "line_items": inv.line_items,
            "has_bilingual": inv.has_bilingual,
            "due_date": inv.due_date,
        }
        result = compute_compliance_score(payload)
        total_scored_invoices += 1
        for check in result.get("checks", []):
            cid = check["id"]
            cname = check["name"]
            check_name_map[cid] = cname
            if not check.get("passed"):
                check_fail_counts[cid] = check_fail_counts.get(cid, 0) + 1

    # Ensure all 10 rubric ids are represented even if 0 failures by seeding
    # from one synthetic computation (empty invoice) — guarantees we always
    # return all 10 check names to the frontend.
    if not check_name_map:
        seed = compute_compliance_score({})
        for check in seed.get("checks", []):
            check_name_map[check["id"]] = check["name"]

    failing_checks: List[ComplianceReportFailingCheck] = []
    for cid, cname in check_name_map.items():
        fails = check_fail_counts.get(cid, 0)
        rate = (fails / total_scored_invoices) if total_scored_invoices > 0 else 0.0
        failing_checks.append(
            ComplianceReportFailingCheck(
                check_id=cid,
                check_name=cname,
                failure_count=fails,
                failure_rate=round(rate, 4),
            )
        )
    # Sort most failures → least; stable by check_id for ties
    failing_checks.sort(key=lambda c: (-c.failure_count, c.check_id))

    return ComplianceReportResponse(
        firm_name=firm_name,
        report_month=report_month,
        overall_avg_moci=overall_avg,
        total_invoices_this_month=len(month_invoices),
        per_user=per_user_rows,
        failing_checks_ranked=failing_checks,
    )


# ── Individual Member Compliance Report ──────────────────────────────────


class MemberReportInvoiceRow(BaseModel):
    invoice_number: Optional[str] = None
    vendor_name: Optional[str] = None
    date: Optional[str] = None
    moci_score: Optional[int] = None
    confidence_score: Optional[int] = None
    status: Optional[str] = None


class MemberReportInfo(BaseModel):
    user_id: str
    name: str
    email: Optional[str] = None
    role: Optional[str] = None


class MemberComplianceReportResponse(BaseModel):
    firm_name: str
    report_month: str  # "YYYY-MM"
    member: MemberReportInfo
    avg_moci_this_month: Optional[float] = None
    invoices_count_this_month: int = 0
    invoices: List[MemberReportInvoiceRow] = []
    failing_checks_ranked: List[ComplianceReportFailingCheck] = []


@router.get(
    "/compliance-report/member/{user_id}",
    response_model=MemberComplianceReportResponse,
)
async def get_member_compliance_report(
    user_id: str,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Aggregate MOCI compliance data for a single member in the current month.

    Enforces tenant isolation — the target user must belong to the same firm
    as the requester. Failing-checks ranking is computed only from this
    member's invoices using the canonical rubric in services/compliance.py.
    """
    from services.compliance import compute_compliance_score

    firm_id = await verify_firm_admin(db, str(current_user.id))

    # Ensure target user belongs to the caller's firm
    target_result = await db.execute(
        select(User_profiles).where(User_profiles.user_id == user_id)
    )
    target_profile = target_result.scalar_one_or_none()
    if not target_profile or target_profile.firm_id != firm_id:
        raise HTTPException(status_code=404, detail="Team member not found in your firm")

    # Resolve firm name
    firm_row = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm_obj = firm_row.scalar_one_or_none()
    firm_name = firm_obj.firm_name if firm_obj else "My Firm"

    # Resolve target user display info
    user_row = await db.execute(select(User).where(User.id == user_id))
    user_obj = user_row.scalar_one_or_none()
    display_name = (
        (user_obj.name if user_obj else None)
        or target_profile.full_name
        or (user_obj.email if user_obj else None)
        or user_id[:8]
    )

    now = datetime.now(timezone.utc)
    current_month = now.month
    current_year = now.year
    report_month = f"{current_year:04d}-{current_month:02d}"

    # Fetch all invoices for this member, newest first
    inv_result = await db.execute(
        select(Invoices)
        .where(Invoices.user_id == user_id)
        .order_by(Invoices.invoice_date.desc().nullslast(), Invoices.id.desc())
    )
    all_invoices = inv_result.scalars().all()

    # Filter to current month by invoice_date
    month_invoices = []
    for inv in all_invoices:
        if not inv.invoice_date:
            continue
        try:
            d = datetime.strptime(inv.invoice_date[:10], "%Y-%m-%d")
        except (ValueError, TypeError):
            continue
        if d.month == current_month and d.year == current_year:
            month_invoices.append(inv)

    # Per-invoice rows for the PDF table
    invoice_rows: List[MemberReportInvoiceRow] = [
        MemberReportInvoiceRow(
            invoice_number=inv.invoice_number,
            vendor_name=inv.vendor_name,
            date=inv.invoice_date,
            moci_score=inv.compliance_score,
            confidence_score=inv.confidence_score,
            status=inv.status,
        )
        for inv in month_invoices
    ]

    # Avg MOCI for this member this month
    scores = [
        inv.compliance_score for inv in month_invoices
        if inv.compliance_score is not None
    ]
    avg_moci = round(sum(scores) / len(scores), 1) if scores else None

    # Failing checks ranked — only this member's invoices
    check_fail_counts: dict[int, int] = {}
    check_name_map: dict[int, str] = {}
    total_scored = 0

    for inv in month_invoices:
        payload = {
            "vendor_cr_number": inv.vendor_cr_number,
            "buyer_name": inv.buyer_name,
            "buyer_address": inv.buyer_address,
            "invoice_date": inv.invoice_date,
            "invoice_number": inv.invoice_number,
            "total_amount": inv.total_amount,
            "currency": inv.currency,
            "line_items": inv.line_items,
            "has_bilingual": inv.has_bilingual,
            "due_date": inv.due_date,
        }
        result = compute_compliance_score(payload)
        total_scored += 1
        for check in result.get("checks", []):
            cid = check["id"]
            cname = check["name"]
            check_name_map[cid] = cname
            if not check.get("passed"):
                check_fail_counts[cid] = check_fail_counts.get(cid, 0) + 1

    if not check_name_map:
        seed = compute_compliance_score({})
        for check in seed.get("checks", []):
            check_name_map[check["id"]] = check["name"]

    failing_checks: List[ComplianceReportFailingCheck] = []
    for cid, cname in check_name_map.items():
        fails = check_fail_counts.get(cid, 0)
        rate = (fails / total_scored) if total_scored > 0 else 0.0
        failing_checks.append(
            ComplianceReportFailingCheck(
                check_id=cid,
                check_name=cname,
                failure_count=fails,
                failure_rate=round(rate, 4),
            )
        )
    failing_checks.sort(key=lambda c: (-c.failure_count, c.check_id))

    return MemberComplianceReportResponse(
        firm_name=firm_name,
        report_month=report_month,
        member=MemberReportInfo(
            user_id=user_id,
            name=display_name,
            email=user_obj.email if user_obj else None,
            role=target_profile.role or "member",
        ),
        avg_moci_this_month=avg_moci,
        invoices_count_this_month=len(month_invoices),
        invoices=invoice_rows,
        failing_checks_ranked=failing_checks,
    )


# ── Team Performance Report ──────────────────────────────────────────────


class TeamPerfMemberRow(BaseModel):
    user_id: str
    name: str
    role: Optional[str] = None
    invoices_this_month: int = 0
    invoices_last_month: int = 0
    monthly_limit: Optional[int] = None  # None = Unlimited
    usage_against_limit: Optional[float] = None  # 0..1, or None when unlimited
    avg_confidence_this_month: Optional[float] = None  # 0..1
    active_days_this_month: int = 0
    last_active_at: Optional[str] = None


class TeamPerformanceReportResponse(BaseModel):
    firm_name: str
    report_month: str
    members: List[TeamPerfMemberRow] = []


@router.get(
    "/team-performance-report",
    response_model=TeamPerformanceReportResponse,
)
async def get_team_performance_report(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Team performance aggregates per member for the current month.

    `active_days_this_month` is the count of distinct invoice.created_at dates
    attributed to the member this month — a reasonable proxy for activity.

    `last_active_at` picks the later of (most-recent invoice.created_at,
    user.last_login) so it reflects both processing and sign-in recency.
    """
    from services.usage import normalize_tier, get_monthly_limit

    firm_id = await verify_firm_admin(db, str(current_user.id))

    # Resolve firm + tier-based per-user limit
    firm_row = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm_obj = firm_row.scalar_one_or_none()
    firm_name = firm_obj.firm_name if firm_obj else "My Firm"
    raw_tier = (
        getattr(firm_obj, "invoice_tier", None)
        or getattr(firm_obj, "subscription_tier", None)
    ) if firm_obj else None
    tier = normalize_tier(raw_tier)
    per_user_limit = get_monthly_limit(tier)  # None = Unlimited

    now = datetime.now(timezone.utc)
    current_month = now.month
    current_year = now.year
    report_month = f"{current_year:04d}-{current_month:02d}"

    # Prior month (handles Jan → Dec of prior year)
    if current_month == 1:
        prev_month = 12
        prev_year = current_year - 1
    else:
        prev_month = current_month - 1
        prev_year = current_year

    # Firm users
    profiles_result = await db.execute(
        select(User_profiles).where(User_profiles.firm_id == firm_id)
    )
    firm_profiles = profiles_result.scalars().all()
    firm_user_ids = [p.user_id for p in firm_profiles]

    if not firm_user_ids:
        return TeamPerformanceReportResponse(
            firm_name=firm_name,
            report_month=report_month,
            members=[],
        )

    # Fetch all firm invoices once, bucket client-side
    inv_result = await db.execute(
        select(Invoices).where(Invoices.user_id.in_(firm_user_ids))
    )
    all_invoices = inv_result.scalars().all()

    # Per-user aggregates
    per_user_this: dict[str, List[Invoices]] = {uid: [] for uid in firm_user_ids}
    per_user_last: dict[str, int] = {uid: 0 for uid in firm_user_ids}
    per_user_latest_created: dict[str, Optional[datetime]] = {
        uid: None for uid in firm_user_ids
    }

    for inv in all_invoices:
        # Track latest created_at regardless of month, for "last active" signal
        created_at = getattr(inv, "created_at", None)
        if created_at is not None:
            try:
                c = created_at if isinstance(created_at, datetime) else None
                if c is not None:
                    if c.tzinfo is None:
                        c = c.replace(tzinfo=timezone.utc)
                    prev = per_user_latest_created.get(inv.user_id)
                    if prev is None or c > prev:
                        per_user_latest_created[inv.user_id] = c
            except (AttributeError, ValueError):
                pass

        # Bucket by invoice_date for this-month / last-month counts
        if not inv.invoice_date:
            continue
        try:
            d = datetime.strptime(inv.invoice_date[:10], "%Y-%m-%d")
        except (ValueError, TypeError):
            continue
        if d.year == current_year and d.month == current_month:
            per_user_this.setdefault(inv.user_id, []).append(inv)
        elif d.year == prev_year and d.month == prev_month:
            per_user_last[inv.user_id] = per_user_last.get(inv.user_id, 0) + 1

    # User map for display name + last_login
    users_result = await db.execute(select(User).where(User.id.in_(firm_user_ids)))
    users_map = {u.id: u for u in users_result.scalars().all()}

    rows: List[TeamPerfMemberRow] = []
    for profile in firm_profiles:
        u = users_map.get(profile.user_id)
        name = (
            (u.name if u else None)
            or profile.full_name
            or (u.email if u else None)
            or profile.user_id[:8]
        )

        this_month_invoices = per_user_this.get(profile.user_id, [])
        invoices_this = len(this_month_invoices)
        invoices_last = per_user_last.get(profile.user_id, 0)

        # Avg confidence this month — stored on a 0-100 scale, normalize to 0..1
        conf_scores = [
            inv.confidence_score for inv in this_month_invoices
            if inv.confidence_score is not None
        ]
        avg_conf = (
            round(sum(conf_scores) / len(conf_scores) / 100.0, 4)
            if conf_scores else None
        )

        # Active days this month: distinct DATE(created_at) for this user's
        # current-month invoices. Falls back to invoice_date date if
        # created_at is absent.
        active_date_set: set[str] = set()
        for inv in this_month_invoices:
            ca = getattr(inv, "created_at", None)
            try:
                if ca is not None:
                    cdate = ca.date().isoformat()
                    active_date_set.add(cdate)
                    continue
            except (AttributeError, ValueError):
                pass
            if inv.invoice_date:
                active_date_set.add(inv.invoice_date[:10])
        active_days = len(active_date_set)

        # Last active: later of latest invoice.created_at vs user.last_login
        latest_inv_created = per_user_latest_created.get(profile.user_id)
        last_login = getattr(u, "last_login", None) if u else None
        if last_login is not None and last_login.tzinfo is None:
            try:
                last_login = last_login.replace(tzinfo=timezone.utc)
            except (AttributeError, ValueError):
                last_login = None

        candidates = [t for t in (latest_inv_created, last_login) if t is not None]
        last_active_at: Optional[str] = None
        if candidates:
            best = max(candidates)
            try:
                last_active_at = best.astimezone(timezone.utc).isoformat()
            except (AttributeError, ValueError):
                last_active_at = None

        usage_against_limit: Optional[float] = None
        if per_user_limit is not None and per_user_limit > 0:
            usage_against_limit = round(invoices_this / per_user_limit, 4)

        rows.append(
            TeamPerfMemberRow(
                user_id=profile.user_id,
                name=name,
                role=profile.role or "member",
                invoices_this_month=invoices_this,
                invoices_last_month=invoices_last,
                monthly_limit=per_user_limit,
                usage_against_limit=usage_against_limit,
                avg_confidence_this_month=avg_conf,
                active_days_this_month=active_days,
                last_active_at=last_active_at,
            )
        )

    # Sort: highest this-month invoices first, then name
    rows.sort(key=lambda r: (-r.invoices_this_month, r.name.lower()))

    return TeamPerformanceReportResponse(
        firm_name=firm_name,
        report_month=report_month,
        members=rows,
    )


# ─────────────────────────────────────────────────────────────────────────────
# XBRL Readiness — firm-wide breakdown by client and by member.
#
# Readiness is now driven by the per-client Financial Statements module.
# A client is "XBRL-ready" when its Financial Statements readiness score
# is at least 80/100 (same threshold as the per-client Generate XBRL tab).
# The score mirrors the frontend logic in `FinancialStatements.tsx`:
#   weights = [10 income, 20 balance, 12 cash flows, 8 equity, 6 notes] = 56
#   filled  = number of non-empty / non-zero fields per section, capped at the
#             section's weight, then weighted average mapped to 0..100.
# ─────────────────────────────────────────────────────────────────────────────
XBRL_READY_THRESHOLD = 80  # Financial-statements readiness ≥ 80/100

# Numeric IFRS line-item keys per statement (must match the frontend lists in
# `FinancialStatements.tsx`). Keep these in sync if the UI line items change.
_FS_INCOME_KEYS: List[str] = [
    "revenue",
    "other_income",
    "cost_of_sales",
    "distribution_costs",
    "administrative_expenses",
    "other_expenses",
    "finance_income",
    "finance_costs",
    "share_of_profit_associates",
    "income_tax_expense",
]
_FS_BALANCE_KEYS: List[str] = [
    "ppe",
    "investment_property",
    "intangible_assets",
    "goodwill",
    "investments_associates",
    "other_financial_assets_nc",
    "deferred_tax_assets",
    "inventories",
    "trade_receivables",
    "cash",
    "other_current_assets",
    "financial_liab_nc",
    "deferred_tax_liab",
    "provisions_nc",
    "trade_payables",
    "financial_liab_c",
    "current_tax_liab",
    "provisions_c",
    "issued_capital",
    "retained_earnings",
    "other_reserves",
]
_FS_CASH_KEYS: List[str] = [
    "cash_from_customers",
    "cash_to_suppliers",
    "taxes_paid",
    "other_operating",
    "purchase_ppe",
    "proceeds_disposal",
    "purchase_investments",
    "proceeds_investments",
    "proceeds_borrowings",
    "repayment_borrowings",
    "dividends_paid",
    "cash_beginning",
]
_FS_EQUITY_COLS: List[str] = ["share_capital", "retained_earnings", "other_reserves"]
_FS_EQUITY_ROWS: List[str] = ["opening", "dividends", "issuances"]
_FS_EQUITY_KEYS: List[str] = [
    f"{row}_{col}" for row in _FS_EQUITY_ROWS for col in _FS_EQUITY_COLS
]
_FS_NOTES_KEYS: List[str] = [
    "basis_of_preparation",
    "going_concern",
    "ifrs_compliance",
    "significant_policies",
    "related_party",
    "contingent_liabilities",
    "events_after",
]


def _fs_numeric_filled(blob: Optional[dict], keys: List[str]) -> int:
    """Count keys whose value is a non-empty, non-zero number (matches frontend
    `filledCount`)."""
    if not isinstance(blob, dict):
        return 0
    filled = 0
    for k in keys:
        v = blob.get(k)
        if v is None or v == "":
            continue
        try:
            if float(v) != 0.0:
                filled += 1
        except (TypeError, ValueError):
            continue
    return filled


def _fs_text_filled(blob: Optional[dict], keys: List[str]) -> int:
    """Count keys whose value is a non-empty trimmed string."""
    if not isinstance(blob, dict):
        return 0
    filled = 0
    for k in keys:
        v = blob.get(k)
        if isinstance(v, str) and v.strip():
            filled += 1
    return filled


def _fs_readiness_score(fs) -> int:
    """Compute 0..100 Financial Statements readiness for a single ORM row.

    Mirrors the frontend formula in `FinancialStatements.tsx`:
      weights = [10, 20, 12, 8, 6]
      filled  = clamp(numeric/text-filled count, 0, weight)
      score   = round( (sum(filled / weight * weight) / sum(weights)) * 100 )
            = round( (sum(filled) / sum(weights)) * 100 )
    """
    if fs is None:
        return 0
    income_filled = min(_fs_numeric_filled(getattr(fs, "income_statement", None), _FS_INCOME_KEYS), 10)
    balance_filled = min(_fs_numeric_filled(getattr(fs, "balance_sheet", None), _FS_BALANCE_KEYS), 20)
    cash_filled = min(_fs_numeric_filled(getattr(fs, "cash_flows", None), _FS_CASH_KEYS), 12)
    equity_filled = min(_fs_numeric_filled(getattr(fs, "equity", None), _FS_EQUITY_KEYS), 8)
    notes_filled = min(_fs_text_filled(getattr(fs, "notes", None), _FS_NOTES_KEYS), 6)

    total_weight = 10 + 20 + 12 + 8 + 6  # 56
    weighted_filled = income_filled + balance_filled + cash_filled + equity_filled + notes_filled
    return int(round((weighted_filled / total_weight) * 100))


class XbrlReadinessClientRow(BaseModel):
    client_id: int
    client_name: str
    # Owning member of this client file (so the modal can group by team member).
    owner_user_id: Optional[str] = None
    owner_name: Optional[str] = None
    # Financial-statements readiness score on a 0..100 scale.
    readiness_score: int = 0
    is_ready: bool = False  # readiness_score >= XBRL_READY_THRESHOLD


class XbrlReadinessMemberRow(BaseModel):
    user_id: str
    name: str
    total_clients: int
    ready_clients: int
    readiness_pct: Optional[float] = None  # 0..100, None when total_clients == 0


class XbrlReadinessDetailResponse(BaseModel):
    firm_name: str
    report_month: str
    # Firm-wide totals are now expressed in clients (not invoices). Names kept
    # as `total_scored` / `ready_count` for backward compatibility with the
    # existing frontend modal field bindings.
    total_scored: int
    ready_count: int
    readiness_pct: Optional[float] = None
    by_client: List[XbrlReadinessClientRow] = []
    by_member: List[XbrlReadinessMemberRow] = []


def _pct(ready: int, total: int) -> Optional[float]:
    """Return readiness percentage on a 0..100 scale, or None when total is 0."""
    if total <= 0:
        return None
    return round(100.0 * ready / total, 1)


async def _compute_xbrl_readiness(
    db: AsyncSession, firm_id: int
) -> XbrlReadinessDetailResponse:
    """Compute firm-wide XBRL readiness from Financial Statements completeness.

    Returns per-client and per-member breakdowns alongside the firm total.
    A client is counted as "ready" when its Financial Statements readiness
    score (0..100, computed identically to the frontend) is ≥ 80.
    """
    now = datetime.now(timezone.utc)
    report_month = f"{now.year:04d}-{now.month:02d}"

    # Firm name for the report header
    firm_row = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm_obj = firm_row.scalar_one_or_none()
    firm_name = firm_obj.firm_name if firm_obj else "My Firm"

    # Collect user ids in this firm
    profiles_result = await db.execute(
        select(User_profiles).where(User_profiles.firm_id == firm_id)
    )
    firm_profiles = profiles_result.scalars().all()
    firm_user_ids = [p.user_id for p in firm_profiles]

    if not firm_user_ids:
        return XbrlReadinessDetailResponse(
            firm_name=firm_name,
            report_month=report_month,
            total_scored=0,
            ready_count=0,
            readiness_pct=None,
            by_client=[],
            by_member=[],
        )

    # Resolve member display names up front (used for owner_name on each client).
    users_result = await db.execute(select(User).where(User.id.in_(firm_user_ids)))
    users_map = {u.id: u for u in users_result.scalars().all()}
    profile_map = {p.user_id: p for p in firm_profiles}

    def _member_name(user_id: str) -> str:
        u = users_map.get(user_id)
        prof = profile_map.get(user_id)
        return (
            (u.name if u else None)
            or (prof.full_name if prof else None)
            or (u.email if u else None)
            or (user_id[:8] if user_id else "Unknown")
        )

    # Fetch all client files belonging to firm members.
    from models.client_files import ClientFiles
    from models.financial_statements import FinancialStatements

    cf_result = await db.execute(
        select(ClientFiles).where(ClientFiles.user_id.in_(firm_user_ids))
    )
    client_files = cf_result.scalars().all()

    if not client_files:
        # No client files — every member has zero clients; emit empty member rows
        # so the modal can still render the team.
        by_member: List[XbrlReadinessMemberRow] = []
        for uid in firm_user_ids:
            by_member.append(
                XbrlReadinessMemberRow(
                    user_id=uid,
                    name=_member_name(uid),
                    total_clients=0,
                    ready_clients=0,
                    readiness_pct=None,
                )
            )
        by_member.sort(key=lambda r: r.name.lower())
        return XbrlReadinessDetailResponse(
            firm_name=firm_name,
            report_month=report_month,
            total_scored=0,
            ready_count=0,
            readiness_pct=None,
            by_client=[],
            by_member=by_member,
        )

    client_ids = [cf.id for cf in client_files]

    # Fetch existing financial-statement rows for these clients (one per client).
    fs_result = await db.execute(
        select(FinancialStatements).where(FinancialStatements.client_id.in_(client_ids))
    )
    fs_by_client: dict[int, FinancialStatements] = {
        fs.client_id: fs for fs in fs_result.scalars().all()
    }

    # Per-client readiness rows
    by_client: List[XbrlReadinessClientRow] = []
    for cf in client_files:
        score = _fs_readiness_score(fs_by_client.get(cf.id))
        by_client.append(
            XbrlReadinessClientRow(
                client_id=cf.id,
                client_name=cf.name,
                owner_user_id=cf.user_id,
                owner_name=_member_name(cf.user_id),
                readiness_score=score,
                is_ready=score >= XBRL_READY_THRESHOLD,
            )
        )

    total_scored = len(by_client)
    ready_count = sum(1 for r in by_client if r.is_ready)

    # Sort: highest readiness first, then by client name
    by_client.sort(key=lambda r: (-r.readiness_score, r.client_name.lower()))

    # Per-member breakdown — count of clients each member owns and how many
    # of those clients are ready.
    per_user_total: dict[str, int] = {uid: 0 for uid in firm_user_ids}
    per_user_ready: dict[str, int] = {uid: 0 for uid in firm_user_ids}
    for r in by_client:
        if not r.owner_user_id:
            continue
        per_user_total[r.owner_user_id] = per_user_total.get(r.owner_user_id, 0) + 1
        if r.is_ready:
            per_user_ready[r.owner_user_id] = per_user_ready.get(r.owner_user_id, 0) + 1

    by_member: List[XbrlReadinessMemberRow] = []
    for uid in firm_user_ids:
        total = per_user_total.get(uid, 0)
        ready = per_user_ready.get(uid, 0)
        by_member.append(
            XbrlReadinessMemberRow(
                user_id=uid,
                name=_member_name(uid),
                total_clients=total,
                ready_clients=ready,
                readiness_pct=_pct(ready, total),
            )
        )
    by_member.sort(
        key=lambda r: (
            -(r.readiness_pct if r.readiness_pct is not None else -1.0),
            -r.total_clients,
            r.name.lower(),
        )
    )

    return XbrlReadinessDetailResponse(
        firm_name=firm_name,
        report_month=report_month,
        total_scored=total_scored,
        ready_count=ready_count,
        readiness_pct=_pct(ready_count, total_scored),
        by_client=by_client,
        by_member=by_member,
    )


@router.get(
    "/xbrl-readiness-detail",
    response_model=XbrlReadinessDetailResponse,
)
async def get_xbrl_readiness_detail(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Firm-wide XBRL readiness breakdown — used by the stat card modal."""
    firm_id = await verify_firm_admin(db, str(current_user.id))
    return await _compute_xbrl_readiness(db, firm_id)


@router.get(
    "/xbrl-readiness-report",
    response_model=XbrlReadinessDetailResponse,
)
async def get_xbrl_readiness_report(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Firm-wide XBRL readiness report — consumed by the Reports dropdown to
    render a downloadable PDF. The payload shape intentionally matches
    `get_xbrl_readiness_detail` so both features share the same aggregation.
    """
    firm_id = await verify_firm_admin(db, str(current_user.id))
    return await _compute_xbrl_readiness(db, firm_id)