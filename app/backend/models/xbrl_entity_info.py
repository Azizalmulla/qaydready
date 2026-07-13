"""ORM model for persisted XBRL Entity Information per client file.

The Qayd XBRL export tab lets the accountant fill out entity information
(reporting entity name, CR number, fiscal-year window, audit firm,
auditor) once and save it. The next time the client file is opened, the
form is pre-filled from this row in read-only mode and can be re-entered
by clicking "Edit". Each row is owned by a single user and scoped to one
client file.
"""
from core.database import Base
from sqlalchemy import Column, DateTime, Integer, String


class XbrlEntityInfo(Base):
    __tablename__ = "xbrl_entity_info"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True, autoincrement=True, nullable=False)
    user_id = Column(String, nullable=False, index=True)
    # One row per client file (enforced via unique index in the migration).
    client_id = Column(Integer, nullable=False, index=True, unique=True)

    reporting_entity_name = Column(String, nullable=True)
    commercial_registration_number = Column(String, nullable=True)
    fiscal_year_start_date = Column(String, nullable=True)
    fiscal_year_end_date = Column(String, nullable=True)
    audit_firm_name = Column(String, nullable=True)
    auditor_name = Column(String, nullable=True)

    created_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=True)