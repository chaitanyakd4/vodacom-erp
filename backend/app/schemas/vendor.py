from pydantic import BaseModel, field_serializer
from typing import Optional
from datetime import datetime, timezone, timedelta

IST = timezone(timedelta(hours=5, minutes=30), name="IST")


def _to_ist_iso(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=IST)
    else:
        dt = dt.astimezone(IST)
    return dt.isoformat()


class VendorBase(BaseModel):
    company_name: str
    contact_person: Optional[str] = None
    email: Optional[str] = None
    secondary_email: Optional[str] = None
    phone: Optional[str] = None
    alt_phone: Optional[str] = None
    address: Optional[str] = None
    city_state: Optional[str] = None
    gstin: Optional[str] = None
    category: Optional[str] = "General"
    website: Optional[str] = None
    notes: Optional[str] = None


class VendorCreate(VendorBase):
    pass


class VendorUpdate(BaseModel):
    company_name: Optional[str] = None
    contact_person: Optional[str] = None
    email: Optional[str] = None
    secondary_email: Optional[str] = None
    phone: Optional[str] = None
    alt_phone: Optional[str] = None
    address: Optional[str] = None
    city_state: Optional[str] = None
    gstin: Optional[str] = None
    category: Optional[str] = None
    website: Optional[str] = None
    notes: Optional[str] = None


class VendorOut(VendorBase):
    id: int
    created_at: Optional[datetime] = None

    @field_serializer("created_at", when_used="json")
    def serialize_created_at(self, dt: Optional[datetime]) -> Optional[str]:
        return _to_ist_iso(dt)

    class Config:
        from_attributes = True


class VendorEmailRequest(BaseModel):
    recipient_email: str
    cc_email: Optional[str] = None
    subject: str
    body: str
    issue_type: Optional[str] = "General Query"


class VendorEmailLogOut(BaseModel):
    id: int
    vendor_id: int
    vendor_name: Optional[str] = None
    recipient_email: str
    cc_email: Optional[str] = None
    subject: str
    body: str
    issue_type: Optional[str] = None
    sent_by_email: Optional[str] = None
    status: str
    error_message: Optional[str] = None
    sent_at: Optional[datetime] = None

    @field_serializer("sent_at", when_used="json")
    def serialize_sent_at(self, dt: Optional[datetime]) -> Optional[str]:
        return _to_ist_iso(dt)

    class Config:
        from_attributes = True
