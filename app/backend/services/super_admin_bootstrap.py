"""Startup migration: ensure the designated super admin user has is_super_admin=true and role=admin.

Runs idempotently on application startup. Safe to run every boot.
"""

import logging

from core.database import db_manager
from models.auth import User
from models.user_profiles import User_profiles
from sqlalchemy import select, text

logger = logging.getLogger(__name__)


TARGET_EMAIL = "fslalmulla@gmail.com"


async def initialize_super_admin() -> None:
    """Ensure the target email has is_super_admin=true and role=admin in user_profiles.

    - Idempotent: no-op if both values are already correct.
    - If the auth user exists but has no user_profiles row yet, create one.
    - If the auth user does not yet exist, log and skip (nothing to do yet).
    """
    try:
        async with db_manager.async_session_maker() as db:
            # Safety: make sure the is_super_admin column exists (older DBs).
            try:
                await db.execute(
                    text(
                        "ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS "
                        "is_super_admin BOOLEAN DEFAULT FALSE"
                    )
                )
                await db.commit()
            except Exception as col_err:  # noqa: BLE001
                await db.rollback()
                logger.debug(f"is_super_admin column check skipped: {col_err}")

            # One-time dedupe of user_profiles: keep the row with highest
            # is_super_admin flag (true first), then lowest id. Permanently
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
            except Exception as dedupe_err:  # noqa: BLE001
                await db.rollback()
                logger.warning(
                    f"[super-admin-bootstrap] user_profiles dedupe skipped: {dedupe_err}"
                )

            # Look up the auth user by email (tolerate duplicate user rows).
            user_result = await db.execute(
                select(User).where(User.email == TARGET_EMAIL).order_by(User.id.asc())
            )
            target_user = user_result.scalars().first()

            if not target_user:
                logger.info(
                    f"[super-admin-bootstrap] User {TARGET_EMAIL} not found yet; "
                    "will be promoted on first sign-in via /super-admin/check."
                )
                return

            # Look up their profile (tolerate duplicate profile rows).
            profile_result = await db.execute(
                select(User_profiles)
                .where(User_profiles.user_id == target_user.id)
                .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
            )
            profiles = profile_result.scalars().all()
            profile = profiles[0] if profiles else None

            if not profile:
                # Create a profile row with super-admin + admin role.
                profile = User_profiles(
                    user_id=target_user.id,
                    full_name=target_user.name or TARGET_EMAIL.split("@")[0],
                    company_name="Platform Admin",
                    role="admin",
                    is_super_admin=True,
                )
                db.add(profile)
                await db.commit()
                logger.info(
                    f"[super-admin-bootstrap] Created user_profiles row for {TARGET_EMAIL} "
                    "with is_super_admin=true, role=admin."
                )
                return

            # Profile exists — update only if something is missing.
            changed = False
            if not profile.is_super_admin:
                profile.is_super_admin = True
                changed = True
            if profile.role != "admin":
                profile.role = "admin"
                changed = True

            if changed:
                await db.commit()
                logger.info(
                    f"[super-admin-bootstrap] Updated {TARGET_EMAIL}: "
                    "is_super_admin=true, role=admin."
                )
            else:
                logger.debug(
                    f"[super-admin-bootstrap] {TARGET_EMAIL} already has "
                    "is_super_admin=true and role=admin; no change."
                )
    except Exception as exc:  # noqa: BLE001
        logger.error(f"[super-admin-bootstrap] Failed: {exc}", exc_info=True)