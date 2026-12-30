from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from typing import List, Optional
import openpyxl
from openpyxl.worksheet.worksheet import Worksheet
import io

from app.db.session import get_db
from app.models.customer import Customer
from app.schemas.customer import CustomerCreate, CustomerUpdate, CustomerOut
from app.core.security import get_current_user

router = APIRouter(dependencies=[Depends(get_current_user)])

@router.get("/", response_model=List[CustomerOut])
def list_customers(skip: int = 0, limit: int = 5000, db: Session = Depends(get_db)):
    return db.query(Customer).offset(skip).limit(limit).all()

@router.post("/", response_model=CustomerOut)
def create_customer(customer: CustomerCreate, db: Session = Depends(get_db)):
    db_customer = Customer(**customer.model_dump())
    db.add(db_customer)
    db.commit()
    db.refresh(db_customer)
    return db_customer

def _norm_location(val: Optional[str]) -> str:
    """Normalize an address/location string for branch-aware matching."""
    if not val:
        return ""
    s = " ".join(str(val).strip().lower().split())
    return "" if s in ("n/a", "na", "-", "unknown") else s


def _find_matching_customer(db: Session, clean_company: str, clean_address: Optional[str], clean_gstin: Optional[str]):
    """
    Branch-aware duplicate check:
    Two branches sharing the same company_name or GSTIN but having DIFFERENT
    addresses/locations are kept as separate records.
    """
    from sqlalchemy import func

    norm_addr = _norm_location(clean_address)

    # First gather candidates matching company_name (case-insensitive, trimmed)
    candidates = db.query(Customer).filter(
        func.lower(func.trim(Customer.company_name)) == clean_company.lower()
    ).all()

    # Also check GSTIN candidates only if they have the same location (or no location)
    if clean_gstin and not candidates:
        candidates = db.query(Customer).filter(
            func.lower(func.trim(Customer.gstin)) == clean_gstin.lower()
        ).all()

    for c in candidates:
        existing_addr = _norm_location(c.address)
        # Same company & same location -> duplicate (update existing)
        if norm_addr and existing_addr and norm_addr == existing_addr:
            return c
        # Both have no location -> duplicate (update existing)
        if not norm_addr and not existing_addr:
            return c
        # Incoming row has no location at all, match only if single existing record with same name
        if not norm_addr and len(candidates) == 1:
            return c

    # Different location/address -> separate branch, return None so a new record is created
    return None


@router.post("/import/excel")
@router.post("/import/excel/")
async def import_customers_from_excel(file: UploadFile = File(...), db: Session = Depends(get_db)):
    wb = openpyxl.load_workbook(io.BytesIO(await file.read()))
    ws: Optional[Worksheet] = wb.active

    if not ws:
        return {"message": "Empty workbook", "count": 0}

    header_rows = list(ws.iter_rows(min_row=1, max_row=1))
    if not header_rows:
        return {"message": "Empty workbook", "count": 0}

    header_row = header_rows[0]
    headers = [str(cell.value).strip().lower().replace(" ", "_") if cell.value is not None else "" for cell in header_row]
    col_map = {name: idx for idx, name in enumerate(headers) if name}

    def get_cell(row, *possible_names):
        for pname in possible_names:
            if pname in col_map:
                val = row[col_map[pname]].value
                if val is not None:
                    return val
        return None

    from sqlalchemy import func

    created = 0
    updated = 0
    for row in ws.iter_rows(min_row=2):
        company_name = get_cell(row, "company_name", "company", "firm_name", "firm", "client_name")
        contact_person = get_cell(row, "contact_person", "contact", "name", "person", "proprietor")

        # Check required fields
        if not company_name:
            continue

        clean_company = str(company_name).strip()
        if not clean_company:
            continue

        clean_contact = str(contact_person).strip() if contact_person else None
        phone = get_cell(row, "phone", "mobile", "phone_number", "contact_no", "contact_number")
        clean_phone = str(phone).strip() if phone else None
        address = get_cell(row, "address", "location", "office_address", "billing_address")
        clean_address = str(address).strip() if address else None

        email = get_cell(row, "email", "email_address")
        clean_email = str(email).strip() if email else None
        shipping_address = get_cell(row, "shipping_address", "delivery_address")
        clean_shipping = str(shipping_address).strip() if shipping_address else None
        state_name = get_cell(row, "state_name", "state")
        clean_state_name = str(state_name).strip() if state_name else None
        state_code = get_cell(row, "state_code", "code")
        clean_state_code = str(state_code).strip() if state_code else None
        gstin = get_cell(row, "gstin", "gst_no", "gst", "gst_number")
        clean_gstin = str(gstin).strip() if gstin else None

        existing = _find_matching_customer(db, clean_company, clean_address, clean_gstin)

        if existing:
            existing.company_name = clean_company
            if clean_contact:
                existing.contact_person = clean_contact
            if clean_email:
                existing.email = clean_email
            if clean_phone:
                existing.phone = clean_phone
            if clean_address:
                existing.address = clean_address
            if clean_shipping:
                existing.shipping_address = clean_shipping
            if clean_state_name:
                existing.state_name = clean_state_name
            if clean_state_code:
                existing.state_code = clean_state_code
            if clean_gstin:
                existing.gstin = clean_gstin
            updated += 1
        else:
            customer = Customer(
                company_name=clean_company,
                contact_person=clean_contact or "Unknown Contact",
                email=clean_email,
                phone=clean_phone or "N/A",
                address=clean_address or "N/A",
                shipping_address=clean_shipping,
                state_name=clean_state_name,
                state_code=clean_state_code,
                gstin=clean_gstin,
            )
            db.add(customer)
            db.flush()
            created += 1

    db.commit()
    total = created + updated
    return {
        "message": f"Import complete: {created} added, {updated} updated.",
        "count": total,
        "created": created,
        "updated": updated,
    }

from pydantic import BaseModel

class CustomerImportRow(BaseModel):
    company_name: str
    contact_person: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    shipping_address: Optional[str] = None
    state_name: Optional[str] = None
    state_code: Optional[str] = None
    gstin: Optional[str] = None

class CustomerImportSaveRequest(BaseModel):
    customers: List[CustomerImportRow]

@router.post("/import/preview")
async def import_customers_preview(file: UploadFile = File(...)):
    wb = openpyxl.load_workbook(io.BytesIO(await file.read()))
    ws: Optional[Worksheet] = wb.active

    if not ws:
        return {"rows": [], "warnings": ["Empty workbook"]}

    header_rows = list(ws.iter_rows(min_row=1, max_row=1))
    if not header_rows:
        return {"rows": [], "warnings": ["Empty workbook"]}

    header_row = header_rows[0]
    headers = [str(cell.value).strip().lower().replace(" ", "_") if cell.value is not None else "" for cell in header_row]
    col_map = {name: idx for idx, name in enumerate(headers) if name}

    def get_cell(row, *possible_names):
        for pname in possible_names:
            if pname in col_map:
                val = row[col_map[pname]].value
                if val is not None:
                    return val
        return None

    rows = []
    warnings = []
    
    for idx, row in enumerate(ws.iter_rows(min_row=2), start=2):
        company_name = get_cell(row, "company_name", "company", "firm_name", "firm", "client_name")
        contact_person = get_cell(row, "contact_person", "contact", "name", "person", "proprietor")
        
        # Check required fields
        if not company_name:
            warnings.append(f"Row {idx}: Missing required field 'company_name'")
            continue
            
        final_contact = str(contact_person).strip() if contact_person else "Unknown Contact"
        
        phone = get_cell(row, "phone", "mobile", "phone_number", "contact_no", "contact_number")
        final_phone = str(phone).strip() if phone else "N/A"
        
        address = get_cell(row, "address", "location", "office_address", "billing_address")
        final_address = str(address).strip() if address else "N/A"

        email = get_cell(row, "email", "email_address")
        shipping_address = get_cell(row, "shipping_address", "delivery_address")
        state_name = get_cell(row, "state_name", "state")
        state_code = get_cell(row, "state_code", "code")
        gstin = get_cell(row, "gstin", "gst_no", "gst", "gst_number")

        rows.append({
            "row_num": idx,
            "company_name": str(company_name).strip(),
            "contact_person": final_contact,
            "email": str(email).strip() if email else None,
            "phone": final_phone,
            "address": final_address,
            "shipping_address": str(shipping_address).strip() if shipping_address else None,
            "state_name": str(state_name).strip() if state_name else None,
            "state_code": str(state_code).strip() if state_code else None,
            "gstin": str(gstin).strip() if gstin else None,
        })

    return {"rows": rows, "warnings": warnings}

@router.post("/import/save")
def save_imported_customers(request: CustomerImportSaveRequest, db: Session = Depends(get_db)):
    from sqlalchemy import func

    created = 0
    updated = 0
    for row in request.customers:
        clean_company = (row.company_name or "").strip()
        if not clean_company:
            continue

        clean_contact = row.contact_person.strip() if row.contact_person and row.contact_person.strip() not in ("", "Unknown Contact") else None
        clean_email = row.email.strip() if row.email and row.email.strip() else None
        clean_phone = row.phone.strip() if row.phone and row.phone.strip() not in ("", "N/A") else None
        clean_address = row.address.strip() if row.address and row.address.strip() not in ("", "N/A") else None
        clean_shipping = row.shipping_address.strip() if row.shipping_address and row.shipping_address.strip() else None
        clean_state_name = row.state_name.strip() if row.state_name and row.state_name.strip() else None
        clean_state_code = row.state_code.strip() if row.state_code and row.state_code.strip() else None
        clean_gstin = row.gstin.strip() if row.gstin and row.gstin.strip() else None

        existing = _find_matching_customer(db, clean_company, clean_address, clean_gstin)

        if existing:
            existing.company_name = clean_company
            if clean_contact:
                existing.contact_person = clean_contact
            if clean_email:
                existing.email = clean_email
            if clean_phone:
                existing.phone = clean_phone
            if clean_address:
                existing.address = clean_address
            if clean_shipping:
                existing.shipping_address = clean_shipping
            if clean_state_name:
                existing.state_name = clean_state_name
            if clean_state_code:
                existing.state_code = clean_state_code
            if clean_gstin:
                existing.gstin = clean_gstin
            updated += 1
        else:
            customer = Customer(
                company_name=clean_company,
                contact_person=clean_contact or "Unknown Contact",
                email=clean_email,
                phone=clean_phone or "N/A",
                address=clean_address or "N/A",
                shipping_address=clean_shipping,
                state_name=clean_state_name,
                state_code=clean_state_code,
                gstin=clean_gstin,
            )
            db.add(customer)
            db.flush()
            created += 1

    db.commit()
    total = created + updated
    return {
        "message": f"Import complete: {created} added, {updated} updated.",
        "count": total,
        "created": created,
        "updated": updated,
    }

@router.get("/{customer_id}", response_model=CustomerOut)
def get_customer(customer_id: int, db: Session = Depends(get_db)):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return customer

@router.put("/{customer_id}", response_model=CustomerOut)
def update_customer(customer_id: int, customer_update: CustomerUpdate, db: Session = Depends(get_db)):
    db_customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not db_customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    for key, value in customer_update.model_dump().items():
        setattr(db_customer, key, value)
    db.commit()
    db.refresh(db_customer)
    return db_customer

@router.delete("/{customer_id}")
def delete_customer(customer_id: int, db: Session = Depends(get_db)):
    db_customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not db_customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    db.delete(db_customer)
    db.commit()
    return {"detail": "Customer deleted successfully"}
