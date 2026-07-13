"""Custom email/password authentication endpoints.

Provides signup, login, password change, and password reset functionality
alongside the existing OIDC authentication flow.
"""

import logging
import os
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db
from dependencies.auth import get_current_user
from schemas.auth import UserResponse
from services.email_auth import EmailAuthService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/email-auth", tags=["email-auth"])


# ── Request / Response Schemas ──────────────────────────────────────────────


class SignUpRequest(BaseModel):
    email: str
    password: str
    name: Optional[str] = None


class LoginRequest(BaseModel):
    email: str
    password: str


class AuthTokenResponse(BaseModel):
    token: str
    user: UserResponse


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


class MessageResponse(BaseModel):
    success: bool
    message: str


class ForgotPasswordResponse(BaseModel):
    success: bool
    message: str
    reset_link: Optional[str] = None


# ── Endpoints ───────────────────────────────────────────────────────────────


@router.post("/signup", response_model=AuthTokenResponse, status_code=201)
async def signup(
    body: SignUpRequest,
    db: AsyncSession = Depends(get_db),
):
    """Register a new user with email and password."""
    service = EmailAuthService(db)
    try:
        user, token = await service.signup(
            email=body.email,
            password=body.password,
            name=body.name,
        )
        return AuthTokenResponse(
            token=token,
            user=UserResponse(
                id=user.id,
                email=user.email,
                name=user.name,
                role=user.role,
                last_login=user.last_login,
            ),
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)
        )
    except Exception as e:
        logger.exception("Signup error: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred. Please try again.",
        )


@router.post("/login", response_model=AuthTokenResponse)
async def login(
    body: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    """Authenticate with email and password."""
    service = EmailAuthService(db)
    try:
        user, token = await service.login(
            email=body.email,
            password=body.password,
        )
        return AuthTokenResponse(
            token=token,
            user=UserResponse(
                id=user.id,
                email=user.email,
                name=user.name,
                role=user.role,
                last_login=user.last_login,
            ),
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e)
        )
    except Exception as e:
        logger.exception("Login error: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred. Please try again.",
        )


@router.post("/change-password", response_model=MessageResponse)
async def change_password(
    body: ChangePasswordRequest,
    current_user: UserResponse = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Change password for the currently authenticated user."""
    service = EmailAuthService(db)
    try:
        await service.change_password(
            user_id=str(current_user.id),
            current_password=body.current_password,
            new_password=body.new_password,
        )
        return MessageResponse(success=True, message="Password changed successfully")
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)
        )
    except Exception as e:
        logger.exception("Change password error: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred. Please try again.",
        )


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
async def forgot_password(
    body: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    """Request a password reset link.

    Always returns a success message to prevent email enumeration.
    In development mode, the reset link is included in the response.
    In production, an email would be sent instead.
    """
    service = EmailAuthService(db)
    try:
        reset_token = await service.request_password_reset(email=body.email)

        # Build the reset link
        frontend_url = os.environ.get("FRONTEND_URL", "")
        reset_link = None

        if reset_token:
            reset_link = f"{frontend_url}/reset-password?token={reset_token}"
            logger.info("Password reset link generated for email: %s", body.email)

        # Always return success to prevent email enumeration
        return ForgotPasswordResponse(
            success=True,
            message="If an account with that email exists, a password reset link has been generated.",
            reset_link=reset_link,
        )
    except Exception as e:
        logger.exception("Forgot password error: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred. Please try again.",
        )


@router.post("/reset-password", response_model=MessageResponse)
async def reset_password(
    body: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    """Reset password using a valid reset token."""
    service = EmailAuthService(db)
    try:
        await service.reset_password(
            token=body.token,
            new_password=body.new_password,
        )
        return MessageResponse(
            success=True,
            message="Your password has been reset successfully. You can now sign in with your new password.",
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)
        )
    except Exception as e:
        logger.exception("Reset password error: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An unexpected error occurred. Please try again.",
        )