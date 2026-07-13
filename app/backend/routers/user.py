from typing import Optional

from core.database import get_db
from dependencies.auth import get_current_user
from fastapi import APIRouter, Depends, HTTPException, status
from models.auth import User
from models.user_profiles import User_profiles
from pydantic import BaseModel
from schemas.auth import UserResponse
from services.user import UserService
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/api/v1/users", tags=["users"])


class MeProfileResponse(BaseModel):
    """Lightweight profile info for the current user used by the frontend
    to decide whether to display firm-admin / super-admin navigation."""

    user_id: str
    email: Optional[str] = None
    name: Optional[str] = None
    role: Optional[str] = None
    firm_id: Optional[int] = None
    is_super_admin: bool = False


@router.get("/me/profile", response_model=MeProfileResponse)
async def get_my_profile(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the current user's profile essentials (role, firm_id, etc.).

    Tolerates duplicate user_profiles rows by preferring the row flagged as
    super admin, then the lowest id.
    """
    result = await db.execute(
        select(User_profiles)
        .where(User_profiles.user_id == str(current_user.id))
        .order_by(User_profiles.is_super_admin.desc(), User_profiles.id.asc())
    )
    profiles = result.scalars().all()
    profile = profiles[0] if profiles else None

    return MeProfileResponse(
        user_id=str(current_user.id),
        email=current_user.email,
        name=current_user.name,
        role=(profile.role if profile else None),
        firm_id=(profile.firm_id if profile else None),
        is_super_admin=bool(profile and profile.is_super_admin),
    )


class UpdateProfileRequest(BaseModel):
    name: Optional[str] = None


@router.get("/profile", response_model=UserResponse)
async def get_profile(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Get current user profile"""
    profile = await UserService.get_user_profile(db, current_user.id)
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User profile not found")
    return profile


@router.put("/profile", response_model=UserResponse)
async def update_profile(
    profile_data: UpdateProfileRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update current user profile"""
    profile = await UserService.update_user_profile(db, current_user.id, profile_data.name)
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User profile not found")
    return profile
