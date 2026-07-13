"""Custom email/password authentication service.

Handles user registration, login, password management,
and password reset alongside the existing OIDC authentication flow.
"""

import logging
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional, Tuple

import bcrypt
from core.auth import create_access_token
from core.config import settings
from models.auth import User
from models.email_credentials import Email_credentials
from models.user_profiles import User_profiles
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


class EmailAuthService:
    """Service for email/password authentication."""

    def __init__(self, db: AsyncSession):
        self.db = db

    @staticmethod
    def hash_password(password: str) -> str:
        """Hash a password using bcrypt."""
        salt = bcrypt.gensalt(rounds=12)
        return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")

    @staticmethod
    def verify_password(password: str, password_hash: str) -> bool:
        """Verify a password against its hash."""
        return bcrypt.checkpw(
            password.encode("utf-8"), password_hash.encode("utf-8")
        )

    @staticmethod
    def validate_password_strength(password: str) -> Optional[str]:
        """Validate password meets minimum requirements.

        Returns None if valid, or an error message string.
        """
        if len(password) < 8:
            return "Password must be at least 8 characters long"
        if not any(c.isupper() for c in password):
            return "Password must contain at least one uppercase letter"
        if not any(c.islower() for c in password):
            return "Password must contain at least one lowercase letter"
        if not any(c.isdigit() for c in password):
            return "Password must contain at least one number"
        return None

    @staticmethod
    def validate_email(email: str) -> Optional[str]:
        """Basic email validation. Returns None if valid, or error message."""
        if not email or "@" not in email:
            return "Please enter a valid email address"
        parts = email.split("@")
        if len(parts) != 2 or not parts[0] or not parts[1]:
            return "Please enter a valid email address"
        if "." not in parts[1]:
            return "Please enter a valid email address"
        return None

    async def get_credential_by_email(
        self, email: str
    ) -> Optional[Email_credentials]:
        """Find email credentials by email address."""
        result = await self.db.execute(
            select(Email_credentials).where(
                Email_credentials.email == email.lower().strip()
            )
        )
        return result.scalar_one_or_none()

    async def get_user_by_id(self, user_id: str) -> Optional[User]:
        """Get user from the users table by ID."""
        result = await self.db.execute(
            select(User).where(User.id == user_id)
        )
        return result.scalar_one_or_none()

    async def signup(
        self, email: str, password: str, name: Optional[str] = None
    ) -> Tuple[User, str]:
        """Register a new user with email and password.

        Returns (user, app_token) on success.
        Raises ValueError on validation failure.
        """
        email = email.lower().strip()

        # Validate email
        email_error = self.validate_email(email)
        if email_error:
            raise ValueError(email_error)

        # Validate password strength
        pw_error = self.validate_password_strength(password)
        if pw_error:
            raise ValueError(pw_error)

        # Check if email already registered
        existing = await self.get_credential_by_email(email)
        if existing:
            raise ValueError(
                "An account with this email already exists. Please sign in instead."
            )

        # Generate a unique user ID
        user_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)

        # Create user in the users table
        display_name = name or email.split("@")[0]
        user = User(
            id=user_id,
            email=email,
            name=display_name,
            role="user",
            last_login=now,
        )
        self.db.add(user)

        # Create email credentials
        password_hash = self.hash_password(password)
        credential = Email_credentials(
            user_id=user_id,
            email=email,
            password_hash=password_hash,
            email_verified=False,
            created_at=now.isoformat(),
            updated_at=now.isoformat(),
        )
        self.db.add(credential)

        # Auto-create a user_profiles record so the user can access
        # firm admin, super admin, and other profile-dependent features
        user_profile = User_profiles(
            user_id=user_id,
            full_name=display_name,
            company_name="",
            role="member",
            is_super_admin=False,
        )
        self.db.add(user_profile)

        await self.db.commit()
        await self.db.refresh(user)

        # Issue JWT token
        app_token = self._issue_token(user)

        logger.info("New user registered via email: %s", email)
        return user, app_token

    async def login(self, email: str, password: str) -> Tuple[User, str]:
        """Authenticate user with email and password.

        Returns (user, app_token) on success.
        Raises ValueError on authentication failure.
        """
        email = email.lower().strip()

        if not email or not password:
            raise ValueError("Email and password are required")

        # Look up credentials
        credential = await self.get_credential_by_email(email)
        if not credential:
            raise ValueError("Invalid email or password")

        # Verify password
        if not self.verify_password(password, credential.password_hash):
            raise ValueError("Invalid email or password")

        # Get the user record
        user = await self.get_user_by_id(credential.user_id)
        if not user:
            raise ValueError("Invalid email or password")

        # Update last login
        user.last_login = datetime.now(timezone.utc)
        await self.db.commit()
        await self.db.refresh(user)

        # Issue JWT token
        app_token = self._issue_token(user)

        logger.info("User logged in via email: %s", email)
        return user, app_token

    async def change_password(
        self, user_id: str, current_password: str, new_password: str
    ) -> bool:
        """Change password for an authenticated user."""
        result = await self.db.execute(
            select(Email_credentials).where(
                Email_credentials.user_id == user_id
            )
        )
        credential = result.scalar_one_or_none()
        if not credential:
            raise ValueError("No email credentials found for this account")

        # Verify current password
        if not self.verify_password(current_password, credential.password_hash):
            raise ValueError("Current password is incorrect")

        # Validate new password
        pw_error = self.validate_password_strength(new_password)
        if pw_error:
            raise ValueError(pw_error)

        # Update password
        credential.password_hash = self.hash_password(new_password)
        credential.updated_at = datetime.now(timezone.utc).isoformat()
        await self.db.commit()

        logger.info("Password changed for user_id: %s", user_id)
        return True

    async def request_password_reset(self, email: str) -> Optional[str]:
        """Generate a password reset token for the given email.

        Returns the reset token string if the email exists, or None
        if no account is found (to prevent email enumeration, callers
        should always return a generic success message).
        """
        email = email.lower().strip()

        credential = await self.get_credential_by_email(email)
        if not credential:
            # Return None but don't reveal that the email doesn't exist
            return None

        # Generate a secure reset token
        reset_token = secrets.token_urlsafe(48)
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)

        credential.reset_token = reset_token
        credential.reset_token_expires_at = expires_at.isoformat()
        credential.updated_at = datetime.now(timezone.utc).isoformat()

        await self.db.commit()

        logger.info("Password reset requested for email: %s", email)
        return reset_token

    async def reset_password(self, token: str, new_password: str) -> bool:
        """Reset password using a valid reset token.

        Returns True on success.
        Raises ValueError on invalid/expired token or weak password.
        """
        if not token:
            raise ValueError("Reset token is required")

        # Validate new password strength
        pw_error = self.validate_password_strength(new_password)
        if pw_error:
            raise ValueError(pw_error)

        # Find credential by reset token
        result = await self.db.execute(
            select(Email_credentials).where(
                Email_credentials.reset_token == token
            )
        )
        credential = result.scalar_one_or_none()

        if not credential:
            raise ValueError("Invalid or expired reset link. Please request a new one.")

        # Check if token has expired
        if credential.reset_token_expires_at:
            try:
                expires_at = datetime.fromisoformat(credential.reset_token_expires_at)
                # Ensure timezone-aware comparison
                if expires_at.tzinfo is None:
                    expires_at = expires_at.replace(tzinfo=timezone.utc)
                if datetime.now(timezone.utc) > expires_at:
                    # Clear the expired token
                    credential.reset_token = None
                    credential.reset_token_expires_at = None
                    await self.db.commit()
                    raise ValueError("Reset link has expired. Please request a new one.")
            except (ValueError, TypeError):
                # If we can't parse the expiry, treat as expired
                credential.reset_token = None
                credential.reset_token_expires_at = None
                await self.db.commit()
                raise ValueError("Reset link has expired. Please request a new one.")

        # Update password
        credential.password_hash = self.hash_password(new_password)
        credential.reset_token = None
        credential.reset_token_expires_at = None
        credential.updated_at = datetime.now(timezone.utc).isoformat()

        await self.db.commit()

        logger.info("Password reset completed for user_id: %s", credential.user_id)
        return True

    def _issue_token(self, user: User) -> str:
        """Issue a JWT application token for the user."""
        try:
            expires_minutes = int(
                getattr(settings, "jwt_expire_minutes", 60)
            )
        except (TypeError, ValueError):
            expires_minutes = 60

        claims = {
            "sub": user.id,
            "email": user.email,
            "role": user.role,
        }
        if user.name:
            claims["name"] = user.name
        if user.last_login:
            claims["last_login"] = user.last_login.isoformat()

        return create_access_token(claims, expires_minutes=expires_minutes)