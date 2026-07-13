from core.database import Base
from sqlalchemy import Boolean, Column, Float, Integer, String


class Invoices(Base):
    __tablename__ = "invoices"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True, autoincrement=True, nullable=False)
    user_id = Column(String, nullable=False)
    firm_id = Column(Integer, nullable=True)
    invoice_number = Column(String, nullable=True)
    vendor_name = Column(String, nullable=True)
    vendor_address = Column(String, nullable=True)
    vendor_cr_number = Column(String, nullable=True)
    vendor_contact = Column(String, nullable=True)
    buyer_name = Column(String, nullable=True)
    buyer_address = Column(String, nullable=True)
    invoice_date = Column(String, nullable=True)
    due_date = Column(String, nullable=True)
    payment_terms = Column(String, nullable=True)
    subtotal_kwd = Column(Float, nullable=True)
    total_amount = Column(Float, nullable=True)
    currency = Column(String, nullable=True)
    debit_credit = Column(String, nullable=True)
    category = Column(String, nullable=True)
    payment_method = Column(String, nullable=True)
    purchase_order_number = Column(String, nullable=True)
    payment_status = Column(String, nullable=True)
    notes = Column(String, nullable=True)
    line_items = Column(String, nullable=True)
    status = Column(String, nullable=False)
    file_key = Column(String, nullable=True)
    original_filename = Column(String, nullable=True)
    has_bilingual = Column(Boolean, nullable=True)
    field_confidences = Column(String, nullable=True)
    client_id = Column(Integer, nullable=True, index=True)
    confidence_score = Column(Integer, nullable=True)
    compliance_score = Column(Integer, nullable=True)