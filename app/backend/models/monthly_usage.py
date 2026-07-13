from core.database import Base
from sqlalchemy import Column, DateTime, Integer, String, UniqueConstraint
from sqlalchemy.sql import func


class MonthlyUsage(Base):
    """Per-user monthly invoice usage counter.

    One row per (user_id, year, month). Incremented whenever an invoice
    extraction succeeds for that user in that billing month.
    """

    __tablename__ = "monthly_usage"
    __table_args__ = (
        UniqueConstraint("user_id", "year", "month", name="uq_monthly_usage_user_month"),
        {"extend_existing": True},
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True, nullable=False)
    user_id = Column(String(128), nullable=False, index=True)
    firm_id = Column(Integer, nullable=True, index=True)
    year = Column(Integer, nullable=False)
    month = Column(Integer, nullable=False)
    invoices_used = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)