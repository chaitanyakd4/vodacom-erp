from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime, timezone, timedelta
from app.db.session import Base

IST = timezone(timedelta(hours=5, minutes=30), name="IST")


def _current_ist_datetime():
    """Returns current datetime in Indian Standard Time (IST, UTC+5:30) as naive datetime for DB storage."""
    return datetime.now(IST).replace(tzinfo=None)


class Vendor(Base):
    __tablename__ = "vendors"

    id = Column(Integer, primary_key=True, index=True)
    company_name = Column(String(255), nullable=False)
    contact_person = Column(String(255), nullable=True)
    email = Column(String(255), nullable=True)
    secondary_email = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)
    alt_phone = Column(String(50), nullable=True)
    address = Column(Text, nullable=True)
    city_state = Column(String(150), nullable=True)
    gstin = Column(String(50), nullable=True)
    category = Column(String(100), nullable=True, default="General")
    website = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=_current_ist_datetime)

    email_logs = relationship(
        "VendorEmailLog",
        back_populates="vendor",
        cascade="all, delete-orphan",
        order_by="VendorEmailLog.sent_at.desc()",
    )


class VendorEmailLog(Base):
    __tablename__ = "vendor_email_logs"

    id = Column(Integer, primary_key=True, index=True)
    vendor_id = Column(Integer, ForeignKey("vendors.id", ondelete="CASCADE"), nullable=False, index=True)
    recipient_email = Column(String(255), nullable=False)
    cc_email = Column(String(255), nullable=True)
    subject = Column(String(255), nullable=False)
    body = Column(Text, nullable=False)
    issue_type = Column(String(100), nullable=True, default="General Query")
    sent_by_email = Column(String(255), nullable=True)
    status = Column(String(50), default="sent")  # sent, failed
    error_message = Column(Text, nullable=True)
    sent_at = Column(DateTime, default=_current_ist_datetime)

    vendor = relationship("Vendor", back_populates="email_logs")
