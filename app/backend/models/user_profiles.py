from core.database import Base
from sqlalchemy import Boolean, Column, Integer, String


class User_profiles(Base):
    __tablename__ = "user_profiles"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True, autoincrement=True, nullable=False)
    user_id = Column(String, nullable=False)
    full_name = Column(String, nullable=False)
    company_name = Column(String, nullable=False)
    firm_id = Column(Integer, nullable=True)
    role = Column(String, nullable=True)
    invited_by = Column(String, nullable=True)
    is_super_admin = Column(Boolean, nullable=True)