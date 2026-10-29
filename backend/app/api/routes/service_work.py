from typing import List, Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from datetime import date, datetime

from app.db.session import get_db
from app.models.service_work import ServiceWork
from app.models.user import User
from app.schemas.service_work import ServiceWorkCreate, ServiceWorkUpdate, ServiceWorkOut
from app.core.security import get_current_user

router = APIRouter(dependencies=[Depends(get_current_user)])


@router.get("", response_model=List[ServiceWorkOut])
@router.get("/", response_model=List[ServiceWorkOut])
def list_service_work(
    skip: int = 0, 
    limit: int = 100, 
    status: Optional[str] = Query(None, description="Filter by status"),
    billing_type: Optional[str] = Query(None, description="Filter by billing_type"),
    db: Session = Depends(get_db)
):
    query = db.query(ServiceWork)
    if status:
        query = query.filter(ServiceWork.status == status)
    if billing_type:
        query = query.filter(ServiceWork.billing_type == billing_type)
    return query.order_by(ServiceWork.id.desc()).offset(skip).limit(limit).all()


@router.post("", response_model=ServiceWorkOut)
@router.post("/", response_model=ServiceWorkOut)
def create_service_work(
    work: ServiceWorkCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    data = work.model_dump()
    notify_engineer = data.pop("notify_engineer", True)

    if not data.get("reported_date"):
        data["reported_date"] = date.today()
    if not data.get("due_date"):
        data["due_date"] = None
    if not data.get("product_id"):
        data["product_id"] = None
    if not data.get("created_by_email") and current_user:
        data["created_by_email"] = current_user.email
    if not data.get("person_on_duty") and current_user:
        data["person_on_duty"] = (
            current_user.full_name
            or current_user.email.split("@")[0].replace(".", " ").replace("_", " ").title()
        )
    if not data.get("billing_type"):
        data["billing_type"] = "billable"

    # Filter out any keys not present on ServiceWork model
    valid_keys = {c.name for c in ServiceWork.__table__.columns}
    clean_data = {k: v for k, v in data.items() if k in valid_keys}

    if "created_at" not in clean_data or not clean_data.get("created_at"):
        from app.services.sms_service import get_current_ist_time
        clean_data["created_at"] = get_current_ist_time().replace(tzinfo=None)

    db_work = ServiceWork(**clean_data)
    db.add(db_work)

    # Save engineer's name/phone on their User profile if they don't have one stored yet
    if current_user and not notify_engineer:
        if db_work.person_on_duty and not current_user.full_name:
            current_user.full_name = db_work.person_on_duty
        if db_work.technician_mobile and not current_user.phone:
            current_user.phone = db_work.technician_mobile

    db.commit()
    db.refresh(db_work)

    # ── Fetch associated Customer ─────────────────────────────────────────────
    from app.models.customer import Customer  # local import to avoid circular
    customer = db.query(Customer).filter(Customer.id == db_work.customer_id).first()
    customer_name = customer.company_name if customer else f"Customer #{db_work.customer_id}"

    # ── 1. Send SMS/WhatsApp alert to Technician (when assigned / notify_engineer=True) ──
    if db_work.technician_mobile and notify_engineer:
        try:
            from app.services.sms_service import send_ticket_notification  # lazy import
            cust_addr = customer.address if customer else ""
            cust_contact = customer.contact_person if customer else ""
            cust_phone = customer.phone if customer else ""
            notif_res = send_ticket_notification(
                to_number=db_work.technician_mobile,
                ticket_id=db_work.id,
                customer_name=customer_name,
                title=db_work.title,
                priority=db_work.priority,
                action="created",
                person_on_duty=db_work.person_on_duty or "",
                customer_address=cust_addr,
                customer_contact=cust_contact,
                customer_phone=cust_phone,
            )
            db_work.whatsapp_sent = bool(notif_res.get("whatsapp"))
            db_work.whatsapp_error = notif_res.get("error")
            db_work.wa_direct_url = notif_res.get("wa_direct_url")
        except Exception as sms_err:
            import logging
            logging.warning(f"[SMS] Ticket #{db_work.id} technician alert failed: {sms_err}")
            db_work.whatsapp_sent = False
            db_work.whatsapp_error = str(sms_err)

    # ── 2. Send SMS/WhatsApp acknowledgment to Client / Customer ──────────────
    if customer and customer.phone:
        try:
            from app.services.sms_service import send_customer_ticket_ack  # lazy import
            send_customer_ticket_ack(
                to_number=customer.phone,
                ticket_id=db_work.id,
                customer_name=customer_name,
                title=db_work.title,
                priority=db_work.priority,
                person_on_duty=db_work.person_on_duty or "Vodacom Support Team",
            )
        except Exception as cust_sms_err:
            import logging
            logging.warning(f"[SMS] Ticket #{db_work.id} customer ack failed: {cust_sms_err}")
    # ─────────────────────────────────────────────────────────────────────────

    return db_work


@router.get("/{work_id}", response_model=ServiceWorkOut)
def get_service_work(work_id: int, db: Session = Depends(get_db)):
    work = db.query(ServiceWork).filter(ServiceWork.id == work_id).first()
    if not work:
        raise HTTPException(status_code=404, detail="Service work ticket not found")
    return work


@router.put("/{work_id}", response_model=ServiceWorkOut)
def update_service_work(work_id: int, work_update: ServiceWorkUpdate, db: Session = Depends(get_db)):
    db_work = db.query(ServiceWork).filter(ServiceWork.id == work_id).first()
    if not db_work:
        raise HTTPException(status_code=404, detail="Service work ticket not found")
    
    # ── TICKET LOCKING RULE ──────────────────────────────────────────────────
    # Once a service work ticket is resolved or closed, it is permanently locked and non-editable.
    if db_work.status in ("resolved", "closed"):
        raise HTTPException(
            status_code=400,
            detail=f"This service work ticket is already {db_work.status.upper()} and cannot be edited or modified."
        )
    # ──────────────────────────────────────────────────────────────────────────

    update_data = work_update.model_dump(exclude_unset=True)
    new_status = update_data.get("status")

    # ─── SIGNATURE ENFORCEMENT ─────────────────────────────────────────────────
    # Tickets can ONLY be resolved or closed when a valid digital signature is attached.
    if new_status in ("resolved", "closed") and db_work.status not in ("resolved", "closed"):
        sig = update_data.get("signature_data") or db_work.signature_data
        name = update_data.get("signer_name") or db_work.signer_name
        desig = update_data.get("signer_designation") or db_work.signer_designation
        if not sig or not name or not desig:
            raise HTTPException(
                status_code=422,
                detail="A valid client digital signature with signer name and designation is required to resolve or close a ticket."
            )
        if not update_data.get("signed_at") and not db_work.signed_at:
            from app.services.sms_service import get_current_ist_time
            update_data["signed_at"] = get_current_ist_time().replace(tzinfo=None)
    # ──────────────────────────────────────────────────────────────────────────

    if new_status == "resolved" and db_work.status != "resolved":
        if "resolved_date" not in update_data or not update_data["resolved_date"]:
            update_data["resolved_date"] = date.today()

    from app.services.sms_service import IST
    for key, value in update_data.items():
        if hasattr(db_work, key):   # skip fields not yet migrated into the DB schema
            if isinstance(value, datetime):
                # Ensure all incoming datetimes are saved accurately in Indian Standard Time (IST)
                if value.tzinfo is not None:
                    value = value.astimezone(IST).replace(tzinfo=None)
            setattr(db_work, key, value)

    try:
        db.commit()
        db.refresh(db_work)
    except Exception as commit_err:
        db.rollback()
        import logging
        logging.error(f"[SERVICE-WORK] Commit failed for ticket {work_id}: {commit_err}")
        raise HTTPException(status_code=500, detail=f"Database update failed: {str(commit_err)}")

    # ── Send update SMS/WhatsApp to technician (unless ticket is now locked) ─
    mobile = db_work.technician_mobile
    if mobile and db_work.status not in ("resolved", "closed"):
        from app.models.customer import Customer
        customer = db.query(Customer).filter(Customer.id == db_work.customer_id).first()
        customer_name = customer.company_name if customer else f"Customer #{db_work.customer_id}"
        try:
            from app.services.sms_service import send_ticket_notification  # lazy import
            cust_addr = customer.address if customer else ""
            cust_contact = customer.contact_person if customer else ""
            cust_phone = customer.phone if customer else ""
            notif_res = send_ticket_notification(
                to_number=mobile,
                ticket_id=db_work.id,
                customer_name=customer_name,
                title=db_work.title,
                priority=db_work.priority,
                action="updated",
                person_on_duty=db_work.person_on_duty or "",
                customer_address=cust_addr,
                customer_contact=cust_contact,
                customer_phone=cust_phone,
            )
            db_work.whatsapp_sent = bool(notif_res.get("whatsapp"))
            db_work.whatsapp_error = notif_res.get("error")
            db_work.wa_direct_url = notif_res.get("wa_direct_url")
        except Exception as sms_err:
            import logging
            logging.warning(f"[SMS] Ticket #{db_work.id} update notification failed: {sms_err}")
            db_work.whatsapp_sent = False
            db_work.whatsapp_error = str(sms_err)
    # ─────────────────────────────────────────────────────────────────────────

    return db_work


class ReachSitePayload(BaseModel):
    location: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate the great-circle distance between two GPS points in kilometers."""
    import math
    R = 6371.0  # Earth radius in km
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(R * c, 2)


def _geocode_address(address: str) -> tuple:
    """
    Use a free geocoding API to convert a text address into lat/lng.
    Returns (latitude, longitude) or (None, None) if it fails.
    """
    if not address or not address.strip():
        return None, None
    try:
        import httpx
        # Using Nominatim (OpenStreetMap) - free, no API key needed
        res = httpx.get(
            "https://nominatim.openstreetmap.org/search",
            params={"q": address, "format": "json", "limit": 1},
            headers={"User-Agent": "VodacomERP/1.0"},
            timeout=8.0
        )
        if res.status_code == 200:
            data = res.json()
            if data and len(data) > 0:
                return float(data[0]["lat"]), float(data[0]["lon"])
    except Exception as geo_err:
        import logging
        logging.warning(f"[GEOCODE] Failed to geocode '{address}': {geo_err}")
    return None, None


@router.post("/{work_id}/reach-site", response_model=ServiceWorkOut)
def mark_technician_reached_site(
    work_id: int, 
    payload: Optional[ReachSitePayload] = None,
    db: Session = Depends(get_db)
):
    """
    Mark that the assigned technician has reached the site of visit.
    Records arrival timestamp, GPS location, calculates distance from client site (geofencing),
    and sends an instant alert to the Admin via WhatsApp & SMS.
    """
    db_work = db.query(ServiceWork).filter(ServiceWork.id == work_id).first()
    if not db_work:
        raise HTTPException(status_code=404, detail="Service ticket not found")

    if db_work.status in ("resolved", "closed"):
        raise HTTPException(status_code=400, detail="Cannot mark reached on a resolved/closed ticket")

    from app.services.sms_service import get_current_ist_time, format_ist_time
    now_ist = get_current_ist_time()
    db_work.reached_at = now_ist.replace(tzinfo=None) if now_ist.tzinfo else now_ist
    db_work.status = "in_progress"

    tech_lat = None
    tech_lng = None

    if payload:
        if payload.location:
            db_work.reached_location = payload.location
        elif payload.latitude is not None and payload.longitude is not None:
            db_work.reached_location = f"https://maps.google.com/?q={payload.latitude},{payload.longitude}"
        tech_lat = payload.latitude
        tech_lng = payload.longitude

    # ── Geofencing: Calculate distance from customer address ──────────────
    distance_km = None
    distance_warning = ""

    if tech_lat and tech_lng:
        from app.models.customer import Customer
        customer = db.query(Customer).filter(Customer.id == db_work.customer_id).first()

        if customer and customer.address:
            cust_lat, cust_lng = _geocode_address(customer.address)

            if cust_lat is not None and cust_lng is not None:
                distance_km = _haversine_km(tech_lat, tech_lng, cust_lat, cust_lng)

                if distance_km > 5.0:
                    distance_warning = f"⚠️ SUSPICIOUS — Engineer checked in {distance_km} km AWAY from client site!"
                elif distance_km > 1.0:
                    distance_warning = f"⚡ Engineer is {distance_km} km away from client site."
                else:
                    distance_warning = f"✅ Engineer is within {distance_km} km of client site (Verified)."

    db.commit()
    db.refresh(db_work)

    # ── Notify Admin via WhatsApp ─────────────────────────────────────────
    from app.models.customer import Customer
    customer = db.query(Customer).filter(Customer.id == db_work.customer_id).first()
    customer_name = customer.company_name if customer else f"Customer #{db_work.customer_id}"

    try:
        from app.services.sms_service import send_technician_reached_notification
        time_str = format_ist_time(now_ist)
        send_technician_reached_notification(
            ticket_id=db_work.id,
            customer_name=customer_name,
            title=db_work.title,
            person_on_duty=db_work.person_on_duty or "Assigned Engineer",
            technician_mobile=db_work.technician_mobile or "",
            reached_time_str=time_str,
            location_str=db_work.reached_location or "",
            distance_warning=distance_warning
        )
    except Exception as notify_err:
        import logging
        logging.warning(f"[NOTIFY] Reached site alert failed for #{db_work.id}: {notify_err}")

    # Attach distance_km to the response for frontend display
    response_data = db_work.__dict__.copy()
    response_data["reached_distance_km"] = distance_km

    return db_work


@router.post("/{work_id}/notify-engineer")
def notify_engineer_whatsapp(work_id: int, db: Session = Depends(get_db)):
    """Manually dispatch or re-dispatch WhatsApp & SMS job alert to the assigned engineer."""
    db_work = db.query(ServiceWork).filter(ServiceWork.id == work_id).first()
    if not db_work:
        raise HTTPException(status_code=404, detail="Service ticket not found")

    if not db_work.technician_mobile:
        raise HTTPException(status_code=400, detail="No technician mobile number assigned to this ticket.")

    from app.models.customer import Customer
    customer = db.query(Customer).filter(Customer.id == db_work.customer_id).first()
    customer_name = customer.company_name if customer else f"Customer #{db_work.customer_id}"
    cust_addr = customer.address if customer else ""
    cust_contact = customer.contact_person if customer else ""
    cust_phone = customer.phone if customer else ""

    from app.services.sms_service import send_ticket_notification
    dispatch_res = send_ticket_notification(
        to_number=db_work.technician_mobile,
        ticket_id=db_work.id,
        customer_name=customer_name,
        title=db_work.title,
        priority=db_work.priority,
        action="assigned",
        person_on_duty=db_work.person_on_duty or "Technician",
        customer_address=cust_addr,
        customer_contact=cust_contact,
        customer_phone=cust_phone,
    )

    err_detail = dispatch_res.get("error")
    if dispatch_res.get("whatsapp"):
        msg = f"WhatsApp notification successfully sent to {db_work.person_on_duty or 'Engineer'} ({db_work.technician_mobile})!"
    elif err_detail:
        msg = f"Server API could not deliver directly: {err_detail}"
    else:
        msg = f"Alert attempted for {db_work.technician_mobile}. (Check WhatsApp API token if live delivery did not arrive)."

    return {
        "success": bool(dispatch_res.get("whatsapp")),
        "dispatch": dispatch_res,
        "error": err_detail,
        "wa_direct_url": dispatch_res.get("wa_direct_url"),
        "message": msg,
        "technician_mobile": db_work.technician_mobile,
        "person_on_duty": db_work.person_on_duty
    }



