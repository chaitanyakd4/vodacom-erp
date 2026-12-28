from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import List, Optional
import logging

from app.db.session import get_db
from app.models.vendor import Vendor, VendorEmailLog
from app.models.user import User
from app.schemas.vendor import (
    VendorCreate,
    VendorUpdate,
    VendorOut,
    VendorEmailRequest,
    VendorEmailLogOut,
)
from app.core.security import get_current_user
from app.services.email_service import send_vendor_email

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.get("/", response_model=List[VendorOut])
def list_vendors(
    search: Optional[str] = Query(None),
    skip: int = 0,
    limit: int = 500,
    db: Session = Depends(get_db),
):
    q = db.query(Vendor)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Vendor.company_name.ilike(like),
                Vendor.contact_person.ilike(like),
                Vendor.email.ilike(like),
                Vendor.phone.ilike(like),
                Vendor.alt_phone.ilike(like),
                Vendor.category.ilike(like),
                Vendor.gstin.ilike(like),
                Vendor.city_state.ilike(like),
            )
        )
    return q.order_by(Vendor.id.desc()).offset(skip).limit(limit).all()


@router.get("/emails/all", response_model=List[VendorEmailLogOut])
def list_all_vendor_emails(
    limit: int = 200,
    db: Session = Depends(get_db),
):
    logs = (
        db.query(VendorEmailLog, Vendor.company_name)
        .join(Vendor, VendorEmailLog.vendor_id == Vendor.id)
        .order_by(VendorEmailLog.sent_at.desc())
        .limit(limit)
        .all()
    )
    results = []
    for log, vendor_name in logs:
        item = VendorEmailLogOut.model_validate(log)
        item.vendor_name = vendor_name
        results.append(item)
    return results


@router.post("/", response_model=VendorOut)
def create_vendor(vendor: VendorCreate, db: Session = Depends(get_db)):
    data = vendor.model_dump()
    data["company_name"] = data["company_name"].strip()
    if not data["company_name"]:
        raise HTTPException(status_code=422, detail="Vendor company name is required.")
    db_vendor = Vendor(**data)
    db.add(db_vendor)
    db.commit()
    db.refresh(db_vendor)
    return db_vendor


@router.get("/{vendor_id}", response_model=VendorOut)
def get_vendor(vendor_id: int, db: Session = Depends(get_db)):
    vendor = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")
    return vendor


@router.put("/{vendor_id}", response_model=VendorOut)
def update_vendor(vendor_id: int, vendor_update: VendorUpdate, db: Session = Depends(get_db)):
    vendor = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")
    for key, value in vendor_update.model_dump(exclude_unset=True).items():
        if key == "company_name" and value is not None:
            value = value.strip()
            if not value:
                raise HTTPException(status_code=422, detail="Vendor company name cannot be empty.")
        setattr(vendor, key, value)
    db.commit()
    db.refresh(vendor)
    return vendor


@router.delete("/{vendor_id}")
def delete_vendor(vendor_id: int, db: Session = Depends(get_db)):
    vendor = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")
    db.delete(vendor)
    db.commit()
    return {"message": "Vendor deleted successfully"}


@router.get("/{vendor_id}/emails", response_model=List[VendorEmailLogOut])
def list_vendor_emails(vendor_id: int, db: Session = Depends(get_db)):
    vendor = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")
    logs = (
        db.query(VendorEmailLog)
        .filter(VendorEmailLog.vendor_id == vendor_id)
        .order_by(VendorEmailLog.sent_at.desc())
        .all()
    )
    results = []
    for log in logs:
        item = VendorEmailLogOut.model_validate(log)
        item.vendor_name = vendor.company_name
        results.append(item)
    return results


@router.post("/{vendor_id}/send-email")
async def send_email_to_vendor(
    vendor_id: int,
    payload: VendorEmailRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    vendor = db.query(Vendor).filter(Vendor.id == vendor_id).first()
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")

    recipient = (payload.recipient_email or vendor.email or "").strip()
    if not recipient or "@" not in recipient:
        raise HTTPException(status_code=422, detail="A valid recipient email address is required.")
    if not payload.subject.strip():
        raise HTTPException(status_code=422, detail="Email subject is required.")
    if not payload.body.strip():
        raise HTTPException(status_code=422, detail="Email message body is required.")

    cc = payload.cc_email.strip() if payload.cc_email else None
    issue_type = (payload.issue_type or "General Query").strip()

    log_entry = VendorEmailLog(
        vendor_id=vendor.id,
        recipient_email=recipient,
        cc_email=cc,
        subject=payload.subject.strip(),
        body=payload.body.strip(),
        issue_type=issue_type,
        sent_by_email=current_user.email if current_user else None,
        status="sent",
    )

    try:
        await send_vendor_email(
            to_email=recipient,
            subject=payload.subject.strip(),
            body_text=payload.body.strip(),
            vendor_name=vendor.company_name,
            issue_type=issue_type,
            cc_email=cc,
            sent_by_email=current_user.email if current_user else None,
        )
        db.add(log_entry)
        db.commit()
        db.refresh(log_entry)

        out = VendorEmailLogOut.model_validate(log_entry)
        out.vendor_name = vendor.company_name
        return {
            "success": True,
            "message": f"Email sent successfully to {recipient}",
            "log": out.model_dump(mode="json"),
        }
    except Exception as e:
        logging.error(f"[VENDOR_EMAIL] Failed sending to {recipient}: {e}")
        log_entry.status = "failed"
        log_entry.error_message = str(e)
        db.add(log_entry)
        db.commit()
        db.refresh(log_entry)
        raise HTTPException(
            status_code=500,
            detail=f"Failed to send email to {recipient}: {str(e)}",
        )
