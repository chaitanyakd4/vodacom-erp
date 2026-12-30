from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import List, Optional
import io
import re
import logging
import openpyxl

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


class VendorImportRow(BaseModel):
    company_name: str
    contact_person: Optional[str] = None
    category: Optional[str] = "General"
    phone: Optional[str] = None
    alt_phone: Optional[str] = None
    email: Optional[str] = None
    secondary_email: Optional[str] = None
    gstin: Optional[str] = None
    city_state: Optional[str] = None
    address: Optional[str] = None
    website: Optional[str] = None
    notes: Optional[str] = None


class VendorImportSaveRequest(BaseModel):
    vendors: List[VendorImportRow]


def _normalize_header(val) -> str:
    if val is None:
        return ""
    s = str(val).strip().lower()
    s = re.sub(r"[\s\-/.]+", "_", s)
    s = re.sub(r"_+", "_", s).strip("_")
    return s


def _clean_cell_str(val) -> str:
    if val is None:
        return ""
    if isinstance(val, float) and val.is_integer():
        return str(int(val))
    return str(val).strip()


VENDOR_COLUMN_ALIASES = {
    "company_name": ("company_name", "company", "vendor_name", "vendor", "supplier_name", "supplier", "firm_name", "firm", "party_name", "name"),
    "contact_person": ("contact_person", "contact_name", "contact", "person", "proprietor", "representative", "account_manager", "manager", "spoc"),
    "category": ("category", "vendor_type", "type", "department", "products", "service_type", "segment"),
    "phone": ("phone", "mobile", "mobile_no", "mobile_number", "phone_no", "phone_number", "contact_no", "contact_number", "primary_mobile", "primary_phone", "tel", "telephone"),
    "alt_phone": ("alt_phone", "alternate_phone", "alternate_mobile", "alt_mobile", "secondary_phone", "secondary_mobile", "support_number", "support_phone", "phone_2", "mobile_2", "landline"),
    "email": ("email", "email_address", "email_id", "mail", "primary_email", "vendor_email"),
    "secondary_email": ("secondary_email", "alt_email", "alternate_email", "escalation_email", "support_email", "cc_email", "email_2"),
    "gstin": ("gstin", "gst", "gst_no", "gst_number"),
    "city_state": ("city_state", "city", "state", "region", "location"),
    "address": ("address", "office_address", "billing_address", "full_address", "registered_address", "warehouse_address"),
    "website": ("website", "web", "url", "site"),
    "notes": ("notes", "note", "remarks", "remark", "description", "comments", "comment"),
}


@router.post("/import/preview")
async def preview_vendors_excel(file: UploadFile = File(...)):
    filename = (file.filename or "").lower()
    if not filename.endswith((".xlsx", ".xlsm")):
        raise HTTPException(status_code=400, detail="Please upload a valid .xlsx Excel file.")

    try:
        content = await file.read()
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
        ws = wb.active
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not read Excel file: {str(e)}")

    if not ws:
        return {"rows": [], "detected_columns": [], "warnings": ["Empty workbook."], "count": 0}

    header_rows = list(ws.iter_rows(min_row=1, max_row=1))
    if not header_rows:
        return {"rows": [], "detected_columns": [], "warnings": ["No header row found."], "count": 0}

    headers = [_normalize_header(cell.value) for cell in header_rows[0]]
    col_map = {}
    for idx, name in enumerate(headers):
        if name and name not in col_map:
            col_map[name] = idx

    # Determine which vendor fields were matched in the uploaded sheet
    field_to_idx = {}
    used_indices = set()
    for field, aliases in VENDOR_COLUMN_ALIASES.items():
        for alias in aliases:
            if alias in col_map and col_map[alias] not in used_indices:
                field_to_idx[field] = col_map[alias]
                used_indices.add(col_map[alias])
                break

    detected_columns = list(field_to_idx.keys())
    warnings = []
    if "company_name" not in field_to_idx:
        warnings.append(
            "No 'Company / Vendor Name' column was auto-detected. You can still enter vendor names directly in the table below."
        )

    rows = []
    skipped = 0
    for row in ws.iter_rows(min_row=2):
        # Skip completely blank rows
        if all(cell.value is None or str(cell.value).strip() == "" for cell in row):
            continue

        item = {
            field: (
                _clean_cell_str(row[idx].value)
                if idx < len(row)
                else ""
            )
            for field, idx in ((f, field_to_idx.get(f, -1)) for f in VENDOR_COLUMN_ALIASES.keys())
            if True
        }
        # Clean up fields that were not detected in Excel (idx == -1)
        for field in VENDOR_COLUMN_ALIASES.keys():
            if field not in field_to_idx:
                item[field] = ""

        if not item.get("category"):
            item["category"] = "General"

        # Keep row if at least one useful field has content
        has_any_data = any(
            v for k, v in item.items() if k != "category" and v
        )
        if not has_any_data:
            skipped += 1
            continue

        rows.append(item)

    if skipped:
        warnings.append(f"Skipped {skipped} empty row(s).")

    return {
        "rows": rows,
        "detected_columns": detected_columns,
        "warnings": warnings,
        "count": len(rows),
    }


@router.post("/import/save")
def save_imported_vendors(payload: VendorImportSaveRequest, db: Session = Depends(get_db)):
    from sqlalchemy import func

    created = 0
    updated = 0
    skipped = 0
    for row in payload.vendors:
        name = (row.company_name or "").strip()
        if not name:
            skipped += 1
            continue

        clean_contact = (row.contact_person or "").strip() or None
        clean_category = (row.category or "").strip() or None
        clean_phone = (row.phone or "").strip() or None
        clean_alt_phone = (row.alt_phone or "").strip() or None
        clean_email = (row.email or "").strip() or None
        clean_secondary_email = (row.secondary_email or "").strip() or None
        clean_gstin = (row.gstin or "").strip() or None
        clean_city_state = (row.city_state or "").strip() or None
        clean_address = (row.address or "").strip() or None
        clean_website = (row.website or "").strip() or None
        clean_notes = (row.notes or "").strip() or None

        existing = None
        if clean_gstin:
            existing = db.query(Vendor).filter(func.lower(func.trim(Vendor.gstin)) == clean_gstin.lower()).first()
        if not existing:
            existing = db.query(Vendor).filter(func.lower(func.trim(Vendor.company_name)) == name.lower()).first()

        if existing:
            existing.company_name = name
            if clean_contact:
                existing.contact_person = clean_contact
            if clean_category and (clean_category != "General" or not existing.category):
                existing.category = clean_category
            if clean_phone:
                existing.phone = clean_phone
            if clean_alt_phone:
                existing.alt_phone = clean_alt_phone
            if clean_email:
                existing.email = clean_email
            if clean_secondary_email:
                existing.secondary_email = clean_secondary_email
            if clean_gstin:
                existing.gstin = clean_gstin
            if clean_city_state:
                existing.city_state = clean_city_state
            if clean_address:
                existing.address = clean_address
            if clean_website:
                existing.website = clean_website
            if clean_notes:
                existing.notes = clean_notes
            updated += 1
        else:
            db_vendor = Vendor(
                company_name=name,
                contact_person=clean_contact,
                category=clean_category or "General",
                phone=clean_phone,
                alt_phone=clean_alt_phone,
                email=clean_email,
                secondary_email=clean_secondary_email,
                gstin=clean_gstin,
                city_state=clean_city_state,
                address=clean_address,
                website=clean_website,
                notes=clean_notes,
            )
            db.add(db_vendor)
            db.flush()
            created += 1

    db.commit()
    total = created + updated
    return {
        "message": f"Import complete: {created} added, {updated} updated.",
        "count": total,
        "created": created,
        "updated": updated,
        "skipped": skipped,
    }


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
