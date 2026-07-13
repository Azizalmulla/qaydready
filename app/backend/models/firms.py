from core.database import Base
from sqlalchemy import Column, DateTime, Integer, String


class Firms(Base):
    __tablename__ = "firms"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True, autoincrement=True, nullable=False)
    firm_name = Column(String, nullable=False)
    seats = Column(Integer, nullable=True)  # legacy, kept for backward-compat
    subscription_tier = Column(String, nullable=True)  # legacy, kept for backward-compat

    # New required fields (see migration f1a2b3c4d5e6)
    seats_purchased = Column(Integer, nullable=False, default=1)
    invoice_tier = Column(String, nullable=False, default="Starter")

    created_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=True)