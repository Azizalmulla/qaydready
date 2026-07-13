"""ORM model for IFRS financial statement data per client file.

Stores the user-entered amounts for the five IFRS-aligned statements
(Income Statement, Balance Sheet, Cash Flows, Statement of Changes in
Equity, Notes) on a per-client basis. One row per client_id; updated
in-place via PUT.

Numeric amounts are stored as JSONB blobs keyed by the IFRS line item
short-key. Storing them as JSON keeps the model resilient to evolving
IFRS line-item lists without requiring a new migration each time the UI
adds another optional row, while still being trivially queryable from
the API layer for the readiness scoring + XBRL export.
"""
from core.database import Base
from sqlalchemy import Column, DateTime, Integer, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.sql import func


class FinancialStatements(Base):
    __tablename__ = "financial_statements"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True, autoincrement=True, nullable=False)
    user_id = Column(String, nullable=False, index=True)
    client_id = Column(Integer, nullable=False, index=True, unique=True)
    # JSONB blobs, keyed by short IFRS line-item identifiers. Schema
    # documented in services/financial_statements.py and validated only
    # at the application layer to keep evolution cheap.
    income_statement = Column(JSONB, nullable=False, server_default="{}")
    balance_sheet = Column(JSONB, nullable=False, server_default="{}")
    cash_flows = Column(JSONB, nullable=False, server_default="{}")
    equity = Column(JSONB, nullable=False, server_default="{}")
    notes = Column(JSONB, nullable=False, server_default="{}")
    created_at = Column(DateTime(timezone=True), nullable=True, server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        nullable=True,
        server_default=func.now(),
        onupdate=func.now(),
    )