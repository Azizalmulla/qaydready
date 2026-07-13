from core.database import Base
from sqlalchemy import Boolean, Column, DateTime, Integer, String


class ClientFiles(Base):
    __tablename__ = "client_files"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True, autoincrement=True, nullable=False)
    user_id = Column(String, nullable=False, index=True)
    firm_id = Column(Integer, nullable=True, index=True)
    name = Column(String, nullable=False)
    notes = Column(String, nullable=True)
    # Position in the user's client-file grid. Lower values come first.
    # Defaults to 0 so newly-inserted rows without explicit ordering still work.
    sort_order = Column(Integer, nullable=False, default=0, server_default="0")
    # Whether the accountant has marked this client file as fully completed.
    is_complete = Column(Boolean, nullable=False, default=False, server_default="false")
    created_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=True)