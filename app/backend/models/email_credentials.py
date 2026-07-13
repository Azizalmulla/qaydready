from core.database import Base
from sqlalchemy import Boolean, Column, Integer, String


class Email_credentials(Base):
    __tablename__ = "email_credentials"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True, autoincrement=True, nullable=False)
    user_id = Column(String, nullable=False)
    email = Column(String, nullable=False)
    password_hash = Column(String, nullable=False)
    email_verified = Column(Boolean, nullable=True)
    verification_token = Column(String, nullable=True)
    verification_expires_at = Column(String, nullable=True)
    reset_token = Column(String, nullable=True)
    reset_token_expires_at = Column(String, nullable=True)
    created_at = Column(String, nullable=True)
    updated_at = Column(String, nullable=True)