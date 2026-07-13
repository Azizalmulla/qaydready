"""ORM model for XBRL submission history.

Every time an accountant clicks "Generate XBRL File" in the Qayd XBRL export
panel we record a lightweight audit row here so the client file can show a
historical trail of submissions (date/time, fiscal window, readiness score,
filename). The row is owned by a user and scoped to a client file — deleting
the client file cascades via application-level cleanup in the service.
"""
from core.database import Base
from sqlalchemy import Column, DateTime, Integer, String, Text


class XbrlSubmissions(Base):
    __tablename__ = "xbrl_submissions"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True, autoincrement=True, nullable=False)
    user_id = Column(String, nullable=False, index=True)
    client_id = Column(Integer, nullable=False, index=True)
    filename = Column(String, nullable=False)
    fiscal_year_start = Column(String, nullable=True)
    fiscal_year_end = Column(String, nullable=True)
    readiness_score = Column(Integer, nullable=False, default=0, server_default="0")
    # UTC timestamp when the row was created. Stored as timestamptz with a
    # NOW() default so the backend doesn't need to pass a value on insert.
    generated_at = Column(DateTime(timezone=True), nullable=True)
    # Full XBRL XML payload for later re-download from the history table.
    # Stored as TEXT because the XML can be multiple KBs per submission.
    xml_content = Column(Text, nullable=True)