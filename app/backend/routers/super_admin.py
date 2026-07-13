import logging
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, func, text
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from dependencies.auth import get_current_user
from models.invoices import Invoices
from models.user_profiles import User_profiles
from models.firms import Firms
from models.auth import User
from schemas.auth import UserResponse
from services.usage import (
    TIER_LIMITS,
    normalize_tier,
    _ensure_firms_columns,
)


# Canonical invoice tier names accepted by the API for firm creation / edit.
VALID_INVOICE_TIERS = ("Starter", "Professional", "Heavy", "Unlimited")

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/super-admin", tags=["super-admin"])


# ── Helpers ─────────────────────────────────────────────────────────────────

async def verify_super_admin(db: AsyncSession, user_id: str) -> User_profiles:
    """Verify user is a super admin and return their profile.

    Defensive against duplicate user_profiles rows for the same user_id:
    picks any profile with is_super_admin=True first, otherwise falls back
    to the first profile found. This avoids "Multiple rows were found"
    errors from `scalar_one_or_none()` when legacy duplicates exist.
    """
    result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == user_id)
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profiles = result.scalars().all()

    if not profiles:
        raise HTTPException(status_code=403, detail="Super admin access required")

    profile = next((p for p in profiles if p.is_super_admin), profiles[0])

    if not profile.is_super_admin:
        raise HTTPException(status_code=403, detail="Super admin access required")

    return profile


# ── Schemas ─────────────────────────────────────────────────────────────────

class PlatformStats(BaseModel):
    total_firms: int = 0
    total_users: int = 0
    total_invoices: int = 0
    platform_avg_compliance: float = 0.0
    total_kwd_processed: float = 0.0


class FirmRow(BaseModel):
    id: int
    firm_name: str
    total_users: int = 0
    invoices_this_month: int = 0
    avg_compliance_score: float = 0.0
    subscription_tier: Optional[str] = None
    created_at: Optional[str] = None


class FirmUserRow(BaseModel):
    user_id: str
    name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    invoices_this_month: int = 0
    last_active: Optional[str] = None
    is_active: bool = True


class SuperAdminDashboardResponse(BaseModel):
    stats: PlatformStats
    firms: List[FirmRow]


class FirmUsersResponse(BaseModel):
    firm_id: int
    firm_name: str
    users: List[FirmUserRow]


class SuperAdminCheckResponse(BaseModel):
    is_super_admin: bool


class SetupSuperAdminResponse(BaseModel):
    success: bool
    message: str


class UpdateRoleRequest(BaseModel):
    role: str  # "admin" or "member"


class UpdateRoleResponse(BaseModel):
    success: bool
    message: str


# ── User Management (restricted to fslalmulla@gmail.com only) ──────────────

# Hardcoded platform-owner email. Only this specific account may access the
# User Management endpoints below — NOT all super admins, NOT firm admins.
PLATFORM_OWNER_EMAIL = "fslalmulla@gmail.com"


async def verify_platform_owner(current_user: UserResponse) -> None:
    """Reject anyone whose email is not the platform owner's email.

    This is a stricter check than `verify_super_admin`: even other super
    admins are rejected. Firm admins are always rejected.
    """
    caller_email = (current_user.email or "").lower().strip()
    if caller_email != PLATFORM_OWNER_EMAIL:
        raise HTTPException(
            status_code=403,
            detail="Access denied: platform owner only",
        )


class UserManagementRow(BaseModel):
    user_id: str
    email: Optional[str] = None
    name: Optional[str] = None
    role: Optional[str] = None
    is_super_admin: bool = False
    firm_id: Optional[int] = None
    firm_name: Optional[str] = None


class UserSearchResponse(BaseModel):
    users: List[UserManagementRow]


class ToggleSuperAdminRequest(BaseModel):
    is_super_admin: bool


@router.get("/user-management/search", response_model=UserSearchResponse)
async def user_management_search(
    email: Optional[str] = Query(None, description="Case-insensitive partial email match"),
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Search any user by email. PLATFORM OWNER ONLY."""
    await verify_platform_owner(current_user)

    # Build user query
    query = select(User)
    if email and email.strip():
        query = query.where(User.email.ilike(f"%{email.strip()}%"))
    query = query.order_by(User.email).limit(50)

    users_result = await db.execute(query)
    users = users_result.scalars().all()

    if not users:
        return UserSearchResponse(users=[])

    user_ids = [u.id for u in users]

    # Profiles
    profiles_result = await db.execute(
        select(User_profiles).where(User_profiles.user_id.in_(user_ids))
    )
    profiles_map = {p.user_id: p for p in profiles_result.scalars().all()}

    # Firms lookup (only for firm_ids we actually need)
    firm_ids = [p.firm_id for p in profiles_map.values() if p.firm_id]
    firms_map: dict[int, Firms] = {}
    if firm_ids:
        firms_result = await db.execute(select(Firms).where(Firms.id.in_(firm_ids)))
        firms_map = {f.id: f for f in firms_result.scalars().all()}

    rows: List[UserManagementRow] = []
    for u in users:
        profile = profiles_map.get(u.id)
        firm = firms_map.get(profile.firm_id) if (profile and profile.firm_id) else None
        rows.append(UserManagementRow(
            user_id=u.id,
            email=u.email,
            name=(profile.full_name if profile else None) or u.name,
            role=(profile.role if profile else None),
            is_super_admin=bool(profile and profile.is_super_admin),
            firm_id=(profile.firm_id if profile else None),
            firm_name=(firm.firm_name if firm else None),
        ))

    return UserSearchResponse(users=rows)


async def _auto_link_firm_on_promote(
    db: AsyncSession,
    profile: User_profiles,
    target_user: Optional[User],
) -> Optional[int]:
    """When promoting a user to admin, if they have no firm_id yet, try to
    auto-link a firm for them by looking up a firm invite that was sent to
    their email address.

    Resolution order:
    1. Accepted invite with a non-null firm_id addressed to the user's email.
    2. Pending (non-expired) invite with a firm_id addressed to the user's email.
    3. Pending invite without firm_id → create a new firm from the invite's
       firm_name / seats / tier, link it, and mark the invite accepted.

    Returns the resolved firm_id if one was linked, otherwise None.
    """
    if profile.firm_id is not None:
        return profile.firm_id
    if not target_user or not target_user.email:
        return None

    await _ensure_firm_invites_table(db)
    await _ensure_firms_columns(db)

    email = target_user.email.strip().lower()
    now = datetime.now(timezone.utc)

    # 1 & 2: invites that already have a firm_id (accepted first, then pending)
    linked_result = await db.execute(
        text(
            """
            SELECT id, firm_id, accepted_at, expires_at, firm_name,
                   seats_purchased, invoice_tier
            FROM firm_invites
            WHERE LOWER(invitee_email) = :email
              AND firm_id IS NOT NULL
              AND (accepted_at IS NOT NULL OR expires_at > :now)
            ORDER BY accepted_at DESC NULLS LAST, id DESC
            LIMIT 1
            """
        ),
        {"email": email, "now": now},
    )
    linked_row = linked_result.mappings().first()
    if linked_row and linked_row.get("firm_id"):
        profile.firm_id = int(linked_row["firm_id"])
        return profile.firm_id

    # 3: pending invite without firm_id → provision the firm from the invite
    pending_result = await db.execute(
        text(
            """
            SELECT id, firm_name, seats_purchased, invoice_tier, expires_at
            FROM firm_invites
            WHERE LOWER(invitee_email) = :email
              AND firm_id IS NULL
              AND accepted_at IS NULL
              AND expires_at > :now
            ORDER BY id DESC
            LIMIT 1
            """
        ),
        {"email": email, "now": now},
    )
    pending = pending_result.mappings().first()
    if not pending:
        return None

    seats = int(pending.get("seats_purchased") or 1)
    tier = normalize_tier(pending.get("invoice_tier") or "Starter")
    firm = Firms(
        firm_name=pending.get("firm_name") or "New Firm",
        seats=seats,
        subscription_tier=tier,
        seats_purchased=seats,
        invoice_tier=tier,
        created_at=now,
        updated_at=now,
    )
    db.add(firm)
    await db.flush()

    profile.firm_id = firm.id
    if not (profile.company_name and profile.company_name.strip()):
        profile.company_name = firm.firm_name

    await db.execute(
        text(
            """
            UPDATE firm_invites
            SET accepted_at = :now, firm_id = :firm_id
            WHERE id = :id
            """
        ),
        {"now": now, "firm_id": firm.id, "id": pending["id"]},
    )
    return firm.id


@router.put("/user-management/{user_id}/role", response_model=UpdateRoleResponse)
async def user_management_update_role(
    user_id: str,
    body: UpdateRoleRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Change any user's role. PLATFORM OWNER ONLY.

    When promoting to admin, if the user has no firm_id yet, attempt to
    auto-link them to a firm via their pending/accepted firm invite.
    """
    await verify_platform_owner(current_user)

    if body.role not in ("admin", "member"):
        raise HTTPException(status_code=400, detail="Role must be 'admin' or 'member'")

    result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == user_id)
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profiles = result.scalars().all()
    profile = profiles[0] if profiles else None
    if not profile:
        raise HTTPException(status_code=404, detail="User profile not found")

    old_role = profile.role
    old_firm_id = profile.firm_id
    profile.role = body.role

    auto_linked_firm_id: Optional[int] = None
    if body.role == "admin":
        target_user_result = await db.execute(
            select(User).where(User.id == user_id).limit(1)
        )
        target_user = target_user_result.scalar_one_or_none()
        auto_linked_firm_id = await _auto_link_firm_on_promote(db, profile, target_user)

    await db.commit()

    logger.info(
        "[USER_MGMT AUDIT] owner=%s (%s) changed role of user_id=%s from %s -> %s; "
        "firm_id %s -> %s (auto_linked=%s)",
        current_user.email, current_user.id, user_id, old_role, body.role,
        old_firm_id, profile.firm_id, auto_linked_firm_id,
    )
    msg = f"Role updated to {body.role}"
    if body.role == "admin" and auto_linked_firm_id and old_firm_id is None:
        msg += f" and linked to firm #{auto_linked_firm_id}"
    return UpdateRoleResponse(success=True, message=msg)


@router.put("/user-management/{user_id}/super-admin", response_model=UpdateRoleResponse)
async def user_management_toggle_super_admin(
    user_id: str,
    body: ToggleSuperAdminRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Toggle is_super_admin on/off. PLATFORM OWNER ONLY."""
    await verify_platform_owner(current_user)

    # Safety: platform owner may not revoke their own super-admin flag via UI
    # (prevents accidental self-lockout).
    if user_id == str(current_user.id) and body.is_super_admin is False:
        raise HTTPException(
            status_code=400,
            detail="You cannot revoke your own super-admin status",
        )

    result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == user_id)
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profiles = result.scalars().all()
    profile = profiles[0] if profiles else None
    if not profile:
        raise HTTPException(status_code=404, detail="User profile not found")

    old_val = profile.is_super_admin
    profile.is_super_admin = body.is_super_admin
    await db.commit()

    logger.info(
        "[USER_MGMT AUDIT] owner=%s (%s) changed is_super_admin of user_id=%s from %s -> %s",
        current_user.email, current_user.id, user_id, old_val, body.is_super_admin,
    )
    return UpdateRoleResponse(
        success=True,
        message=f"is_super_admin set to {body.is_super_admin}",
    )


# ── Endpoints ───────────────────────────────────────────────────────────────

@router.get("/check", response_model=SuperAdminCheckResponse)
async def check_super_admin(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Check if the current user is a super admin.

    Also auto-triggers setup for the designated super admin email
    so the caller does not need to POST /setup first.
    """
    TARGET_EMAIL = "fslalmulla@gmail.com"

    try:
        # Ensure the column exists (migration safety)
        try:
            await db.execute(text(
                "ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN DEFAULT FALSE NOT NULL"
            ))
            await db.commit()
        except Exception:
            await db.rollback()

        # Auto-setup: if the current user's email matches the target, ensure
        # their profile exists and is_super_admin is set to True.
        if current_user.email and current_user.email.lower().strip() == TARGET_EMAIL:
            user_result = await db.execute(
                select(User).where(User.email == TARGET_EMAIL).order_by(User.id.asc())
            )
            target_user = user_result.scalars().first()

            if target_user:
                profile_result = await db.execute(
                    select(User_profiles)
                    .where(User_profiles.user_id == target_user.id)
                    .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
                )
                profiles = profile_result.scalars().all()
                profile = profiles[0] if profiles else None

                if not profile:
                    profile = User_profiles(
                        user_id=target_user.id,
                        full_name=target_user.name or target_user.email.split("@")[0],
                        company_name="Platform Admin",
                        role="admin",
                        is_super_admin=True,
                    )
                    db.add(profile)
                    await db.commit()
                    logger.info(f"Auto-created profile and set super admin for {TARGET_EMAIL}")
                    return SuperAdminCheckResponse(is_super_admin=True)
                elif not profile.is_super_admin:
                    profile.is_super_admin = True
                    await db.commit()
                    logger.info(f"Auto-set super admin for {TARGET_EMAIL}")
                    return SuperAdminCheckResponse(is_super_admin=True)
                else:
                    return SuperAdminCheckResponse(is_super_admin=True)

        # For all other users, just check their profile (tolerate duplicates)
        result = await db.execute(
            select(User_profiles)
            .where(User_profiles.user_id == str(current_user.id))
            .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
        )
        profiles = result.scalars().all()
        profile = profiles[0] if profiles else None
        return SuperAdminCheckResponse(
            is_super_admin=bool(profile and profile.is_super_admin)
        )
    except Exception as e:
        logger.error(f"Super admin check error: {e}")
        await db.rollback()
        return SuperAdminCheckResponse(is_super_admin=False)


@router.post("/setup", response_model=SetupSuperAdminResponse)
async def setup_super_admin(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Auto-set is_super_admin=true for fslalmulla@gmail.com if not already set."""
    TARGET_EMAIL = "fslalmulla@gmail.com"

    # First ensure the column exists (migration safety)
    try:
        await db.execute(text(
            "ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN DEFAULT FALSE NOT NULL"
        ))
        await db.commit()
    except Exception:
        await db.rollback()

    # One-time dedupe of user_profiles: keep the row with highest
    # is_super_admin flag (true first), then lowest id. This permanently
    # removes duplicate rows that cause MultipleResultsFound errors.
    try:
        await db.execute(text(
            """
            DELETE FROM user_profiles
            WHERE id IN (
                SELECT id FROM (
                    SELECT id,
                           ROW_NUMBER() OVER (
                               PARTITION BY user_id
                               ORDER BY is_super_admin DESC, id ASC
                           ) AS rn
                    FROM user_profiles
                ) t
                WHERE t.rn > 1
            )
            """
        ))
        await db.commit()
    except Exception as e:
        await db.rollback()
        logger.warning("user_profiles dedupe skipped: %s", e)

    # Find the user with the target email (tolerate duplicate user rows)
    user_result = await db.execute(
        select(User).where(User.email == TARGET_EMAIL).order_by(User.id.asc())
    )
    target_user = user_result.scalars().first()

    if not target_user:
        return SetupSuperAdminResponse(
            success=False,
            message=f"User with email {TARGET_EMAIL} not found"
        )

    # Check if profile exists — create one if missing (e.g. email/password signup).
    # Tolerate duplicate profile rows: prefer one already flagged as super admin.
    profile_result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == target_user.id)
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profiles = profile_result.scalars().all()
    profile = profiles[0] if profiles else None

    if not profile:
        # Auto-create a user_profiles record for the target super admin
        profile = User_profiles(
            user_id=target_user.id,
            full_name=target_user.name or target_user.email.split("@")[0],
            company_name="Platform Admin",
            role="admin",
            is_super_admin=True,
        )
        db.add(profile)
        await db.commit()
        logger.info(f"Created profile and set super admin for user {target_user.id} ({TARGET_EMAIL})")
        return SetupSuperAdminResponse(
            success=True,
            message=f"Profile created and super admin enabled for {TARGET_EMAIL}"
        )

    if profile.is_super_admin:
        return SetupSuperAdminResponse(
            success=True,
            message="Already a super admin"
        )

    profile.is_super_admin = True
    await db.commit()

    logger.info(f"Set super admin for user {target_user.id} ({TARGET_EMAIL})")
    return SetupSuperAdminResponse(
        success=True,
        message=f"Super admin enabled for {TARGET_EMAIL}"
    )


@router.get("/dashboard", response_model=SuperAdminDashboardResponse)
async def get_super_admin_dashboard(
    search: Optional[str] = Query(None, description="Search firms by name"),
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get platform-wide stats and all firms overview."""
    await verify_super_admin(db, str(current_user.id))

    now = datetime.now(timezone.utc)
    current_month = now.month
    current_year = now.year

    # Platform stats
    total_firms_result = await db.execute(select(func.count(Firms.id)))
    total_firms = total_firms_result.scalar() or 0

    total_users_result = await db.execute(select(func.count(User_profiles.id)))
    total_users = total_users_result.scalar() or 0

    total_invoices_result = await db.execute(select(func.count(Invoices.id)))
    total_invoices = total_invoices_result.scalar() or 0

    # Total KWD and compliance
    all_invoices_result = await db.execute(select(Invoices))
    all_invoices = all_invoices_result.scalars().all()

    total_kwd = sum(inv.total_amount or 0 for inv in all_invoices)
    cr_compliant = sum(
        1 for inv in all_invoices
        if inv.vendor_cr_number and inv.vendor_cr_number.strip()
    )
    platform_avg_compliance = (cr_compliant / len(all_invoices) * 10) if all_invoices else 0.0

    stats = PlatformStats(
        total_firms=total_firms,
        total_users=total_users,
        total_invoices=total_invoices,
        platform_avg_compliance=round(platform_avg_compliance, 1),
        total_kwd_processed=round(total_kwd, 3),
    )

    # Get all firms
    firms_query = select(Firms)
    if search:
        firms_query = firms_query.where(Firms.firm_name.ilike(f"%{search}%"))
    firms_query = firms_query.order_by(Firms.id.desc())

    firms_result = await db.execute(firms_query)
    firms = firms_result.scalars().all()

    # Get profiles grouped by firm
    all_profiles_result = await db.execute(select(User_profiles))
    all_profiles = all_profiles_result.scalars().all()
    firm_user_counts: dict[int, int] = {}
    firm_user_ids: dict[int, list[str]] = {}
    for p in all_profiles:
        if p.firm_id:
            firm_user_counts[p.firm_id] = firm_user_counts.get(p.firm_id, 0) + 1
            if p.firm_id not in firm_user_ids:
                firm_user_ids[p.firm_id] = []
            firm_user_ids[p.firm_id].append(p.user_id)

    # Build per-firm invoice stats
    firm_rows: List[FirmRow] = []
    for firm in firms:
        user_ids = firm_user_ids.get(firm.id, [])
        firm_invoices = [inv for inv in all_invoices if inv.user_id in user_ids]

        # This month's invoices
        month_invoices = []
        for inv in firm_invoices:
            if inv.invoice_date:
                try:
                    inv_date = datetime.strptime(inv.invoice_date[:10], "%Y-%m-%d")
                    if inv_date.month == current_month and inv_date.year == current_year:
                        month_invoices.append(inv)
                except (ValueError, TypeError):
                    pass

        # Avg compliance (CR-based simple score out of 10)
        if firm_invoices:
            cr_count = sum(
                1 for inv in firm_invoices
                if inv.vendor_cr_number and inv.vendor_cr_number.strip()
            )
            avg_score = round((cr_count / len(firm_invoices)) * 10, 1)
        else:
            avg_score = 0.0

        firm_rows.append(FirmRow(
            id=firm.id,
            firm_name=firm.firm_name,
            total_users=firm_user_counts.get(firm.id, 0),
            invoices_this_month=len(month_invoices),
            avg_compliance_score=avg_score,
            subscription_tier=firm.subscription_tier,
            created_at=firm.created_at.strftime("%Y-%m-%d") if firm.created_at else None,
        ))

    return SuperAdminDashboardResponse(stats=stats, firms=firm_rows)


@router.get("/firms/{firm_id}/users", response_model=FirmUsersResponse)
async def get_firm_users(
    firm_id: int,
    search: Optional[str] = Query(None, description="Search users by email"),
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get all users for a specific firm."""
    await verify_super_admin(db, str(current_user.id))

    # Get firm
    firm_result = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm = firm_result.scalar_one_or_none()
    if not firm:
        raise HTTPException(status_code=404, detail="Firm not found")

    # Get profiles for this firm
    profiles_result = await db.execute(
        select(User_profiles).where(User_profiles.firm_id == firm_id)
    )
    profiles = profiles_result.scalars().all()
    user_ids = [p.user_id for p in profiles]

    if not user_ids:
        return FirmUsersResponse(firm_id=firm_id, firm_name=firm.firm_name, users=[])

    # Get user info
    users_result = await db.execute(select(User).where(User.id.in_(user_ids)))
    users_map = {u.id: u for u in users_result.scalars().all()}

    # Get invoices for these users
    invoices_result = await db.execute(
        select(Invoices).where(Invoices.user_id.in_(user_ids))
    )
    all_invoices = invoices_result.scalars().all()

    now = datetime.now(timezone.utc)
    current_month = now.month
    current_year = now.year

    user_month_counts: dict[str, int] = {}
    user_last_active: dict[str, str] = {}
    for inv in all_invoices:
        # Month count
        if inv.invoice_date:
            try:
                inv_date = datetime.strptime(inv.invoice_date[:10], "%Y-%m-%d")
                if inv_date.month == current_month and inv_date.year == current_year:
                    user_month_counts[inv.user_id] = user_month_counts.get(inv.user_id, 0) + 1
            except (ValueError, TypeError):
                pass
            # Last active
            current_last = user_last_active.get(inv.user_id, "")
            if inv.invoice_date > current_last:
                user_last_active[inv.user_id] = inv.invoice_date

    rows: List[FirmUserRow] = []
    for profile in profiles:
        u = users_map.get(profile.user_id)
        email = u.email if u else None

        # Apply search filter
        if search:
            search_lower = search.lower()
            name_match = (u.name or "").lower().find(search_lower) >= 0 if u else False
            email_match = (email or "").lower().find(search_lower) >= 0
            if not name_match and not email_match:
                continue

        rows.append(FirmUserRow(
            user_id=profile.user_id,
            name=u.name if u else profile.full_name,
            email=email,
            role=profile.role or "member",
            invoices_this_month=user_month_counts.get(profile.user_id, 0),
            last_active=user_last_active.get(profile.user_id),
        ))

    return FirmUsersResponse(firm_id=firm_id, firm_name=firm.firm_name, users=rows)


@router.put("/users/{user_id}/role", response_model=UpdateRoleResponse)
async def update_user_role(
    user_id: str,
    body: UpdateRoleRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update a user's role (admin/member)."""
    await verify_super_admin(db, str(current_user.id))

    if body.role not in ("admin", "member"):
        raise HTTPException(status_code=400, detail="Role must be 'admin' or 'member'")

    result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == user_id)
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profiles = result.scalars().all()
    profile = profiles[0] if profiles else None
    if not profile:
        raise HTTPException(status_code=404, detail="User profile not found")

    profile.role = body.role
    await db.commit()

    logger.info(f"Super admin {current_user.id} changed role of {user_id} to {body.role}")
    return UpdateRoleResponse(success=True, message=f"Role updated to {body.role}")


@router.put("/users/{user_id}/deactivate", response_model=UpdateRoleResponse)
async def deactivate_user(
    user_id: str,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Deactivate a user by removing their firm association."""
    await verify_super_admin(db, str(current_user.id))

    result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == user_id)
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profiles = result.scalars().all()
    profile = profiles[0] if profiles else None
    if not profile:
        raise HTTPException(status_code=404, detail="User profile not found")

    profile.firm_id = None
    profile.role = None
    await db.commit()

    logger.info(f"Super admin {current_user.id} deactivated user {user_id}")
    return UpdateRoleResponse(success=True, message="User deactivated")


# ── Firm Invite / Edit / Monthly Invoices ───────────────────────────────────

async def _ensure_firm_invites_table(db: AsyncSession) -> None:
    """Create firm_invites table if missing (lightweight migration)."""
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
        # New columns for Add Firm flow
        await db.execute(text(
            "ALTER TABLE firm_invites ADD COLUMN IF NOT EXISTS seats_purchased INTEGER"
        ))
        await db.execute(text(
            "ALTER TABLE firm_invites ADD COLUMN IF NOT EXISTS invoice_tier VARCHAR(64)"
        ))
        await db.commit()
    except Exception:
        await db.rollback()


class CreateFirmInviteRequest(BaseModel):
    firm_name: str
    invitee_email: Optional[str] = None
    expires_in_days: Optional[int] = 14
    # New required fields for firm provisioning
    seats_purchased: int = 1
    invoice_tier: str = "Starter"

    class Config:
        extra = "ignore"


class FirmInviteRow(BaseModel):
    id: int
    token: str
    firm_name: str
    subscription_tier: Optional[str] = None
    seats: Optional[int] = None
    invitee_email: Optional[str] = None
    created_at: Optional[str] = None
    expires_at: Optional[str] = None
    accepted_at: Optional[str] = None
    firm_id: Optional[int] = None
    invite_link: Optional[str] = None
    status: str = "pending"  # pending | accepted | expired


class CreateFirmInviteResponse(BaseModel):
    success: bool
    invite: FirmInviteRow


class FirmInviteListResponse(BaseModel):
    invites: List[FirmInviteRow]


def _build_invite_link(token: str) -> str:
    # Production frontend domain — hardcoded per product requirement so invite
    # links are always absolute and shareable, regardless of env configuration.
    # Guard against unresolved placeholders (e.g. "$$FRONTEND_DOMAIN$$") or
    # relative values that would produce broken links.
    raw = os.environ.get("FRONTEND_URL", "").strip().rstrip("/")
    if not raw or "$$" in raw or not raw.startswith(("http://", "https://")):
        raw = "https://63b4qm.pub.atoms.dev"
    return f"{raw}/accept-firm-invite?token={token}"


def _invite_status(row: dict) -> str:
    if row.get("accepted_at"):
        return "accepted"
    expires_at = row.get("expires_at")
    if expires_at:
        try:
            exp = expires_at if isinstance(expires_at, datetime) else datetime.fromisoformat(str(expires_at))
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if exp < datetime.now(timezone.utc):
                return "expired"
        except Exception:
            pass
    return "pending"


@router.post("/firm-invites", response_model=CreateFirmInviteResponse)
async def create_firm_invite(
    body: CreateFirmInviteRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new firm invite. Super admin only."""
    await verify_super_admin(db, str(current_user.id))
    await _ensure_firm_invites_table(db)
    await _ensure_firms_columns(db)

    firm_name = (body.firm_name or "").strip()
    if not firm_name:
        raise HTTPException(status_code=400, detail="Firm name is required")

    # Validate seats_purchased (integer >= 1)
    try:
        seats_purchased = int(body.seats_purchased)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Seats Purchased must be an integer >= 1")
    if seats_purchased < 1:
        raise HTTPException(status_code=400, detail="Seats Purchased must be >= 1")

    # Validate invoice_tier (strict set)
    invoice_tier = normalize_tier(body.invoice_tier)
    if invoice_tier not in VALID_INVOICE_TIERS:
        raise HTTPException(
            status_code=400,
            detail=f"Invoice Tier must be one of: {', '.join(VALID_INVOICE_TIERS)}",
        )

    days = body.expires_in_days if (body.expires_in_days and body.expires_in_days > 0) else 14
    expires_at = datetime.now(timezone.utc) + timedelta(days=days)
    token = secrets.token_urlsafe(32)

    insert_sql = text(
        """
        INSERT INTO firm_invites (
            token, firm_name, invitee_email, created_by, expires_at,
            seats_purchased, invoice_tier, subscription_tier, seats
        )
        VALUES (
            :token, :firm_name, :email, :created_by, :expires_at,
            :seats_purchased, :invoice_tier, :invoice_tier, :seats_purchased
        )
        RETURNING id, token, firm_name, subscription_tier, seats, invitee_email,
                  created_at, expires_at, accepted_at, firm_id,
                  seats_purchased, invoice_tier
        """
    )
    try:
        result = await db.execute(
            insert_sql,
            {
                "token": token,
                "firm_name": firm_name,
                "email": (body.invitee_email or "").strip().lower() or None,
                "created_by": str(current_user.id),
                "expires_at": expires_at,
                "seats_purchased": seats_purchased,
                "invoice_tier": invoice_tier,
            },
        )
        row = result.mappings().first()
        await db.commit()
    except Exception as e:
        await db.rollback()
        logger.exception("[FIRM_INVITE] Failed to insert invite: %s", e)
        raise HTTPException(status_code=500, detail=f"Failed to create invite: {e}")

    row_dict = dict(row) if row else {}
    invite = FirmInviteRow(
        id=row_dict.get("id"),
        token=row_dict.get("token"),
        firm_name=row_dict.get("firm_name"),
        subscription_tier=row_dict.get("invoice_tier") or row_dict.get("subscription_tier"),
        seats=row_dict.get("seats_purchased") or row_dict.get("seats"),
        invitee_email=row_dict.get("invitee_email"),
        created_at=row_dict["created_at"].isoformat() if row_dict.get("created_at") else None,
        expires_at=row_dict["expires_at"].isoformat() if row_dict.get("expires_at") else None,
        accepted_at=row_dict["accepted_at"].isoformat() if row_dict.get("accepted_at") else None,
        firm_id=row_dict.get("firm_id"),
        invite_link=_build_invite_link(row_dict.get("token", token)),
        status=_invite_status(row_dict),
    )
    logger.info(
        "[FIRM_INVITE] %s created invite for firm_name=%s seats=%s tier=%s expires_at=%s",
        current_user.email, firm_name, seats_purchased, invoice_tier, expires_at.isoformat(),
    )
    return CreateFirmInviteResponse(success=True, invite=invite)


@router.get("/firm-invites", response_model=FirmInviteListResponse)
async def list_firm_invites(
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all firm invites. Super admin only."""
    await verify_super_admin(db, str(current_user.id))
    await _ensure_firm_invites_table(db)

    result = await db.execute(text(
        """
        SELECT id, token, firm_name, subscription_tier, seats, invitee_email,
               created_at, expires_at, accepted_at, firm_id,
               seats_purchased, invoice_tier
        FROM firm_invites
        ORDER BY created_at DESC
        LIMIT 200
        """
    ))
    rows = result.mappings().all()

    invites: List[FirmInviteRow] = []
    for r in rows:
        d = dict(r)
        invites.append(FirmInviteRow(
            id=d.get("id"),
            token=d.get("token"),
            firm_name=d.get("firm_name"),
            subscription_tier=d.get("invoice_tier") or d.get("subscription_tier"),
            seats=d.get("seats_purchased") or d.get("seats"),
            invitee_email=d.get("invitee_email"),
            created_at=d["created_at"].isoformat() if d.get("created_at") else None,
            expires_at=d["expires_at"].isoformat() if d.get("expires_at") else None,
            accepted_at=d["accepted_at"].isoformat() if d.get("accepted_at") else None,
            firm_id=d.get("firm_id"),
            invite_link=_build_invite_link(d.get("token", "")),
            status=_invite_status(d),
        ))
    return FirmInviteListResponse(invites=invites)


# ── Public invite endpoints (no auth / authenticated user) ──────────────────

class InvitePreviewResponse(BaseModel):
    valid: bool
    firm_name: Optional[str] = None
    invitee_email: Optional[str] = None
    status: str = "invalid"
    message: Optional[str] = None


@router.get("/firm-invites/preview", response_model=InvitePreviewResponse)
async def preview_firm_invite(
    token: str = Query(..., description="Invite token from the invite link"),
    db: AsyncSession = Depends(get_db),
):
    """Public endpoint — look up invite metadata by token for the accept page.

    Does not require authentication so the recipient can see firm info
    before they log in / sign up.
    """
    await _ensure_firm_invites_table(db)

    if not token or not token.strip():
        return InvitePreviewResponse(valid=False, status="invalid", message="Missing invite token")

    result = await db.execute(
        text(
            """
            SELECT id, token, firm_name, invitee_email, expires_at, accepted_at, firm_id
            FROM firm_invites
            WHERE token = :token
            LIMIT 1
            """
        ),
        {"token": token.strip()},
    )
    row = result.mappings().first()
    if not row:
        return InvitePreviewResponse(valid=False, status="invalid", message="Invite not found")

    d = dict(row)
    status = _invite_status(d)
    if status == "accepted":
        return InvitePreviewResponse(
            valid=False,
            firm_name=d.get("firm_name"),
            invitee_email=d.get("invitee_email"),
            status="accepted",
            message="This invite has already been accepted",
        )
    if status == "expired":
        return InvitePreviewResponse(
            valid=False,
            firm_name=d.get("firm_name"),
            invitee_email=d.get("invitee_email"),
            status="expired",
            message="This invite has expired",
        )

    return InvitePreviewResponse(
        valid=True,
        firm_name=d.get("firm_name"),
        invitee_email=d.get("invitee_email"),
        status="pending",
    )


class AcceptFirmInviteRequest(BaseModel):
    token: str


class AcceptFirmInviteResponse(BaseModel):
    success: bool
    firm_id: int
    firm_name: str
    message: str


@router.post("/firm-invites/accept", response_model=AcceptFirmInviteResponse)
async def accept_firm_invite(
    body: AcceptFirmInviteRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Accept a firm invite as the logged-in user.

    Creates the firm if it doesn't exist yet (first acceptance) and
    assigns the current user as admin of that firm.
    """
    await _ensure_firm_invites_table(db)

    token = (body.token or "").strip()
    if not token:
        raise HTTPException(status_code=400, detail="Missing invite token")

    # Ensure new firm columns exist before we SELECT / INSERT them
    await _ensure_firms_columns(db)

    # Lookup invite
    result = await db.execute(
        text(
            """
            SELECT id, token, firm_name, invitee_email, expires_at, accepted_at, firm_id,
                   seats_purchased, invoice_tier
            FROM firm_invites
            WHERE token = :token
            LIMIT 1
            """
        ),
        {"token": token},
    )
    row = result.mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Invite not found")

    invite = dict(row)
    status = _invite_status(invite)
    if status == "accepted":
        raise HTTPException(status_code=400, detail="This invite has already been accepted")
    if status == "expired":
        raise HTTPException(status_code=400, detail="This invite has expired")

    # If invite was addressed to a specific email, enforce it (case-insensitive)
    invitee_email = (invite.get("invitee_email") or "").strip().lower()
    caller_email = (current_user.email or "").strip().lower()
    if invitee_email and caller_email and invitee_email != caller_email:
        raise HTTPException(
            status_code=403,
            detail=f"This invite was sent to {invitee_email}. Please sign in with that email.",
        )

    # Resolve or create the firm
    firm_id = invite.get("firm_id")
    firm: Optional[Firms] = None
    # Team-invite indicator: when the invite was created by a firm admin for
    # an existing firm, firm_id is pre-set. In that case the invitee joins as
    # a regular member rather than an admin.
    is_team_invite = bool(firm_id)

    if firm_id:
        firm_result = await db.execute(select(Firms).where(Firms.id == firm_id))
        firm = firm_result.scalar_one_or_none()

    invite_seats = invite.get("seats_purchased") or 1
    invite_tier = normalize_tier(invite.get("invoice_tier") or "Starter")

    now = datetime.now(timezone.utc)
    if not firm:
        firm = Firms(
            firm_name=invite.get("firm_name") or "New Firm",
            seats=invite_seats,  # legacy column mirror
            subscription_tier=invite_tier,  # legacy column mirror
            seats_purchased=invite_seats,
            invoice_tier=invite_tier,
            created_at=now,
            updated_at=now,
        )
        db.add(firm)
        await db.flush()  # obtain firm.id
        # First accept of a super-admin firm invite: invitee becomes admin
        is_team_invite = False

    assigned_role = "member" if is_team_invite else "admin"

    # Attach user on their profile (create profile if missing,
    # tolerate duplicates). Preserve existing admin role if already admin.
    user_id = str(current_user.id)
    profile_result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == user_id)
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profiles = profile_result.scalars().all()
    profile = profiles[0] if profiles else None

    if profile:
        profile.firm_id = firm.id
        # Never downgrade an existing admin via a team invite acceptance
        if not (is_team_invite and (profile.role or "").lower() == "admin"):
            profile.role = assigned_role
        if not (profile.company_name and profile.company_name.strip()):
            profile.company_name = firm.firm_name
        if not (profile.full_name and profile.full_name.strip()):
            default_name = "Member" if is_team_invite else "Admin"
            profile.full_name = current_user.name or (
                current_user.email.split("@")[0] if current_user.email else default_name
            )
    else:
        default_name = "Member" if is_team_invite else "Admin"
        new_profile = User_profiles(
            user_id=user_id,
            full_name=current_user.name or (
                current_user.email.split("@")[0] if current_user.email else default_name
            ),
            company_name=firm.firm_name,
            firm_id=firm.id,
            role=assigned_role,
            invited_by=invite.get("invitee_email") or None,
        )
        db.add(new_profile)

    # Mark invite accepted and link firm_id
    await db.execute(
        text(
            """
            UPDATE firm_invites
            SET accepted_at = :now, firm_id = :firm_id
            WHERE id = :id
            """
        ),
        {"now": now, "firm_id": firm.id, "id": invite["id"]},
    )

    await db.commit()

    logger.info(
        "[FIRM_INVITE ACCEPT] user=%s accepted invite id=%s firm_id=%s firm_name=%s",
        current_user.email, invite["id"], firm.id, firm.firm_name,
    )

    return AcceptFirmInviteResponse(
        success=True,
        firm_id=firm.id,
        firm_name=firm.firm_name,
        message=f"Welcome to {firm.firm_name}",
    )


@router.delete("/firm-invites/{invite_id}", response_model=UpdateRoleResponse)
async def revoke_firm_invite(
    invite_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Revoke (delete) a pending firm invite. Super admin only."""
    await verify_super_admin(db, str(current_user.id))
    await _ensure_firm_invites_table(db)

    await db.execute(
        text("DELETE FROM firm_invites WHERE id = :id AND accepted_at IS NULL"),
        {"id": invite_id},
    )
    await db.commit()
    logger.info("[FIRM_INVITE] %s revoked invite id=%s", current_user.email, invite_id)
    return UpdateRoleResponse(success=True, message="Invite revoked")


# ── Firm editing ────────────────────────────────────────────────────────────

class UpdateFirmRequest(BaseModel):
    firm_name: Optional[str] = None
    subscription_tier: Optional[str] = None  # legacy alias
    seats: Optional[int] = None  # legacy alias
    # New canonical fields
    invoice_tier: Optional[str] = None
    seats_purchased: Optional[int] = None


class UpdateFirmResponse(BaseModel):
    success: bool
    message: str
    firm: Optional[dict] = None


@router.put("/firms/{firm_id}", response_model=UpdateFirmResponse)
async def update_firm(
    firm_id: int,
    body: UpdateFirmRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update firm details (name, tier, seats). Super admin only."""
    await verify_super_admin(db, str(current_user.id))
    await _ensure_firms_columns(db)

    result = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm = result.scalar_one_or_none()
    if not firm:
        raise HTTPException(status_code=404, detail="Firm not found")

    changes: List[str] = []
    if body.firm_name is not None:
        new_name = body.firm_name.strip()
        if not new_name:
            raise HTTPException(status_code=400, detail="Firm name cannot be empty")
        if new_name != firm.firm_name:
            changes.append(f"firm_name: {firm.firm_name} -> {new_name}")
            firm.firm_name = new_name

    # Unified tier handling: invoice_tier (canonical) wins over subscription_tier (legacy)
    new_tier_raw = body.invoice_tier if body.invoice_tier is not None else body.subscription_tier
    if new_tier_raw is not None:
        candidate = (new_tier_raw or "").strip()
        if candidate:
            normalized = normalize_tier(candidate)
            if normalized not in VALID_INVOICE_TIERS:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invoice Tier must be one of: {', '.join(VALID_INVOICE_TIERS)}",
                )
            if normalized != (firm.invoice_tier or ""):
                changes.append(f"invoice_tier: {firm.invoice_tier} -> {normalized}")
                firm.invoice_tier = normalized
            # Mirror to legacy column for any code still reading it
            firm.subscription_tier = normalized

    # Unified seats handling: seats_purchased (canonical) wins over seats (legacy)
    new_seats = body.seats_purchased if body.seats_purchased is not None else body.seats
    if new_seats is not None:
        try:
            new_seats_int = int(new_seats)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Seats must be an integer >= 1")
        if new_seats_int < 1:
            raise HTTPException(status_code=400, detail="Seats must be >= 1")

        # Cannot shrink below current active member count
        member_count_result = await db.execute(
            select(func.count()).select_from(User_profiles).where(User_profiles.firm_id == firm.id)
        )
        active_members = int(member_count_result.scalar() or 0)
        if new_seats_int < active_members:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Cannot reduce seats below current active member count "
                    f"({active_members}). Remove members first."
                ),
            )

        if new_seats_int != (firm.seats_purchased or 0):
            changes.append(f"seats_purchased: {firm.seats_purchased} -> {new_seats_int}")
            firm.seats_purchased = new_seats_int
        firm.seats = new_seats_int  # mirror legacy column

    firm.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(firm)

    logger.info(
        "[FIRM_UPDATE] %s updated firm_id=%s changes=%s",
        current_user.email, firm_id, "; ".join(changes) if changes else "no-op",
    )
    return UpdateFirmResponse(
        success=True,
        message="Firm updated" if changes else "No changes",
        firm={
            "id": firm.id,
            "firm_name": firm.firm_name,
            "subscription_tier": firm.subscription_tier,
            "seats": firm.seats,
        },
    )


# ── Monthly invoices view ───────────────────────────────────────────────────

class MonthlyInvoiceRow(BaseModel):
    month: str  # YYYY-MM
    invoice_count: int
    total_amount_kwd: float


class FirmMonthlyInvoicesResponse(BaseModel):
    firm_id: int
    firm_name: str
    months: List[MonthlyInvoiceRow]
    invoices: List[dict]


@router.get("/firms/{firm_id}/monthly-invoices", response_model=FirmMonthlyInvoicesResponse)
async def get_firm_monthly_invoices(
    firm_id: int,
    month: Optional[str] = Query(None, description="Filter to specific month (YYYY-MM)"),
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return monthly invoice breakdown for a firm, and invoices for the selected month."""
    await verify_super_admin(db, str(current_user.id))

    firm_result = await db.execute(select(Firms).where(Firms.id == firm_id))
    firm = firm_result.scalar_one_or_none()
    if not firm:
        raise HTTPException(status_code=404, detail="Firm not found")

    # Collect user_ids belonging to this firm
    profiles_result = await db.execute(
        select(User_profiles.user_id).where(User_profiles.firm_id == firm_id)
    )
    user_ids = [row[0] for row in profiles_result.all()]

    if not user_ids:
        return FirmMonthlyInvoicesResponse(
            firm_id=firm_id, firm_name=firm.firm_name, months=[], invoices=[]
        )

    invoices_result = await db.execute(
        select(Invoices).where(Invoices.user_id.in_(user_ids))
    )
    all_invoices = invoices_result.scalars().all()

    # Aggregate per month
    month_map: dict[str, dict[str, float]] = {}
    for inv in all_invoices:
        if not inv.invoice_date:
            continue
        try:
            d = datetime.strptime(inv.invoice_date[:10], "%Y-%m-%d")
        except (ValueError, TypeError):
            continue
        key = f"{d.year:04d}-{d.month:02d}"
        bucket = month_map.setdefault(key, {"count": 0.0, "amount": 0.0})
        bucket["count"] += 1
        bucket["amount"] += float(inv.total_amount or 0)

    months = [
        MonthlyInvoiceRow(
            month=k,
            invoice_count=int(v["count"]),
            total_amount_kwd=round(v["amount"], 3),
        )
        for k, v in sorted(month_map.items(), reverse=True)
    ]

    # Filter invoices for the requested month (default: latest available)
    selected_month = month
    if not selected_month and months:
        selected_month = months[0].month

    selected_invoices: List[dict] = []
    if selected_month:
        for inv in all_invoices:
            if not inv.invoice_date:
                continue
            try:
                d = datetime.strptime(inv.invoice_date[:10], "%Y-%m-%d")
            except (ValueError, TypeError):
                continue
            if f"{d.year:04d}-{d.month:02d}" != selected_month:
                continue
            selected_invoices.append({
                "id": inv.id,
                "invoice_number": inv.invoice_number,
                "vendor_name": inv.vendor_name,
                "invoice_date": inv.invoice_date,
                "due_date": inv.due_date,
                "total_amount": inv.total_amount,
                "currency": inv.currency,
                "payment_status": inv.payment_status,
                "user_id": inv.user_id,
            })

    return FirmMonthlyInvoicesResponse(
        firm_id=firm_id,
        firm_name=firm.firm_name,
        months=months,
        invoices=selected_invoices,
    )