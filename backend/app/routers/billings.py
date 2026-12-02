"""Billings (Tagihan & Pembayaran) CRUD + Cross-Entity Auto-Calc router."""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query, status

from app.models import (
    BillingCreate,
    BillingGenerateRequest,
    BillingPayRequest,
    BillingResponse,
    BillingUpdate,
)
from app.store import (
    billings_db,
    enrich_billing,
    get_reference_date,
    next_billing_id,
    residents_db,
    store_lock,
    units_db,
)

router = APIRouter(prefix="/billings", tags=["Billings"])


@router.get("", response_model=list[BillingResponse])
def list_billings(
    period: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    resident_id: Optional[str] = Query(default=None),
    unit_id: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> list[dict]:
    """[Cross-Entity In-Memory Join] List billings joined with unit & resident info."""
    with store_lock:
        results = [enrich_billing(b) for b in billings_db.values()]

    if period:
        p = period.strip()
        results = [b for b in results if b["period"] == p]

    if status_filter:
        st_l = status_filter.strip().lower()
        if st_l == "paid":
            results = [b for b in results if b["status"] == "Paid"]
        elif st_l == "unpaid":
            results = [b for b in results if b["status"] != "Paid"]
        elif st_l == "overdue":
            results = [b for b in results if b["effective_status"] == "Overdue"]

    if resident_id:
        results = [b for b in results if b["resident_id"] == resident_id]

    if unit_id:
        results = [b for b in results if b["unit_id"] == unit_id]

    if search:
        q = search.strip().lower()
        results = [
            b
            for b in results
            if q in b["resident_name"].lower()
            or q in b["unit_number"].lower()
            or q in b["period"].lower()
            or q in b["notes"].lower()
        ]

    results.sort(key=lambda b: (b["period"], b["unit_number"]), reverse=True)
    return results


@router.get("/{billing_id}", response_model=BillingResponse)
def get_billing(billing_id: str) -> dict:
    """Retrieve a single enriched billing by billing_id."""
    with store_lock:
        billing = billings_db.get(billing_id)
        if not billing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Tagihan '{billing_id}' tidak ditemukan.",
            )
        return enrich_billing(billing)


@router.post("/generate")
def generate_monthly_billings(payload: BillingGenerateRequest) -> dict:
    """[Cross-Entity Batch Generator] Generate invoices for all active occupied units."""
    period = payload.period.strip()
    due_date = payload.due_date or f"{period}-10"

    with store_lock:
        existing_pairs = {
            (b["unit_id"], b["period"]) for b in billings_db.values()
        }
        created_billings = []
        skipped_count = 0

        for res in residents_db.values():
            if res["status"] != "Active" or not res.get("unit_id"):
                continue
            unit_id = res["unit_id"]
            unit = units_db.get(unit_id)
            if not unit:
                continue
            if (unit_id, period) in existing_pairs:
                skipped_count += 1
                continue

            monthly_rent = unit["monthly_rent"]
            ipl_fee = unit["ipl_fee"]
            total_amount = monthly_rent + ipl_fee
            billing_id = next_billing_id()
            record = {
                "billing_id": billing_id,
                "unit_id": unit_id,
                "resident_id": res["resident_id"],
                "period": period,
                "monthly_rent": monthly_rent,
                "ipl_fee": ipl_fee,
                "total_amount": total_amount,
                "due_date": due_date,
                "status": "Unpaid",
                "payment_date": None,
                "payment_method": None,
                "paid_amount": 0,
                "notes": "Menunggu pembayaran",
                "unit_number_snapshot": unit["unit_number"],
                "tower_snapshot": unit["tower"],
                "unit_type_snapshot": unit["unit_type"],
                "resident_name_snapshot": res["full_name"],
                "resident_phone_snapshot": res["phone"],
                "resident_email_snapshot": res["email"],
            }
            billings_db[billing_id] = record
            existing_pairs.add((unit_id, period))
            created_billings.append(enrich_billing(record))

    return {
        "period": period,
        "created_count": len(created_billings),
        "skipped_count": skipped_count,
        "created_billings": created_billings,
        "message": (
            f"Berhasil membuat {len(created_billings)} tagihan baru untuk periode {period} "
            f"({skipped_count} unit sudah memiliki tagihan)."
        ),
    }


@router.post("", response_model=BillingResponse, status_code=status.HTTP_201_CREATED)
def create_billing(payload: BillingCreate) -> dict:
    """[Cross-Entity Auto-Calculate Invoice] Create billing using Units + Residents."""
    with store_lock:
        res = residents_db.get(payload.resident_id)
        if not res:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Penghuni '{payload.resident_id}' tidak ditemukan.",
            )
        if res["status"] != "Active":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Penghuni '{res['full_name']}' berstatus Nonaktif dan tidak dapat ditagih.",
            )

        target_unit_id = payload.unit_id or res.get("unit_id")
        if not target_unit_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Penghuni '{res['full_name']}' belum menempati unit mana pun.",
            )

        unit = units_db.get(target_unit_id)
        if not unit:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Unit '{target_unit_id}' tidak ditemukan.",
            )

        for existing in billings_db.values():
            if existing["unit_id"] == target_unit_id and existing["period"] == payload.period:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Tagihan untuk unit {unit['unit_number']} periode {payload.period} sudah ada.",
                )

        monthly_rent = (
            payload.monthly_rent if payload.monthly_rent is not None else unit["monthly_rent"]
        )
        ipl_fee = payload.ipl_fee if payload.ipl_fee is not None else unit["ipl_fee"]
        total_amount = monthly_rent + ipl_fee
        due_date = payload.due_date or f"{payload.period}-10"

        billing_id = next_billing_id()
        record = {
            "billing_id": billing_id,
            "unit_id": target_unit_id,
            "resident_id": res["resident_id"],
            "period": payload.period,
            "monthly_rent": monthly_rent,
            "ipl_fee": ipl_fee,
            "total_amount": total_amount,
            "due_date": due_date,
            "status": "Unpaid",
            "payment_date": None,
            "payment_method": None,
            "paid_amount": 0,
            "notes": payload.notes.strip() if payload.notes else "Menunggu pembayaran",
            "unit_number_snapshot": unit["unit_number"],
            "tower_snapshot": unit["tower"],
            "unit_type_snapshot": unit["unit_type"],
            "resident_name_snapshot": res["full_name"],
            "resident_phone_snapshot": res["phone"],
            "resident_email_snapshot": res["email"],
        }
        billings_db[billing_id] = record
        return enrich_billing(record)


@router.put("/{billing_id}/pay", response_model=BillingResponse)
def pay_billing(billing_id: str, payload: BillingPayRequest) -> dict:
    """[Cross-Entity Payment Confirmation] Mark billing Paid and record payment info."""
    with store_lock:
        billing = billings_db.get(billing_id)
        if not billing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Tagihan '{billing_id}' tidak ditemukan.",
            )
        if billing["status"] == "Paid":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Tagihan ini sudah berstatus Lunas.",
            )

        paid_amount = (
            payload.paid_amount if payload.paid_amount is not None else billing["total_amount"]
        )
        if paid_amount < billing["total_amount"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Nominal pembayaran (Rp {paid_amount:,}) kurang dari total tagihan "
                    f"(Rp {billing['total_amount']:,})."
                ),
            )

        payment_date = payload.payment_date or get_reference_date().isoformat()
        billing["status"] = "Paid"
        billing["payment_method"] = payload.payment_method.strip()
        billing["payment_date"] = payment_date
        billing["paid_amount"] = paid_amount
        if payload.notes is not None:
            billing["notes"] = payload.notes.strip()

        return enrich_billing(billing)


@router.put("/{billing_id}", response_model=BillingResponse)
def update_billing(billing_id: str, payload: BillingUpdate) -> dict:
    """Update billing amounts, due date, notes, or status."""
    with store_lock:
        billing = billings_db.get(billing_id)
        if not billing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Tagihan '{billing_id}' tidak ditemukan.",
            )

        updates = payload.model_dump(exclude_unset=True)
        if "monthly_rent" in updates and updates["monthly_rent"] is not None:
            billing["monthly_rent"] = updates["monthly_rent"]
        if "ipl_fee" in updates and updates["ipl_fee"] is not None:
            billing["ipl_fee"] = updates["ipl_fee"]
        billing["total_amount"] = billing["monthly_rent"] + billing["ipl_fee"]

        if "due_date" in updates and updates["due_date"] is not None:
            billing["due_date"] = updates["due_date"]
        if "notes" in updates and updates["notes"] is not None:
            billing["notes"] = updates["notes"].strip()

        if "status" in updates and updates["status"] is not None:
            if updates["status"] == "Unpaid":
                billing["status"] = "Unpaid"
                billing["payment_date"] = None
                billing["payment_method"] = None
                billing["paid_amount"] = 0
            else:
                billing["status"] = "Paid"
                billing["payment_date"] = (
                    updates.get("payment_date")
                    or billing.get("payment_date")
                    or get_reference_date().isoformat()
                )
                billing["payment_method"] = (
                    updates.get("payment_method")
                    or billing.get("payment_method")
                    or "Transfer"
                )
                billing["paid_amount"] = (
                    updates.get("paid_amount")
                    if updates.get("paid_amount") is not None
                    else billing["total_amount"]
                )
        else:
            if "payment_date" in updates:
                billing["payment_date"] = updates["payment_date"]
            if "payment_method" in updates:
                billing["payment_method"] = updates["payment_method"]
            if "paid_amount" in updates and updates["paid_amount"] is not None:
                billing["paid_amount"] = updates["paid_amount"]

        return enrich_billing(billing)


@router.delete("/{billing_id}")
def delete_billing(billing_id: str) -> dict:
    """Cancel or remove an erroneous billing entry from billings_db."""
    with store_lock:
        billing = billings_db.get(billing_id)
        if not billing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Tagihan '{billing_id}' tidak ditemukan.",
            )
        billings_db.pop(billing_id)
        return {
            "message": f"Tagihan '{billing_id}' berhasil dihapus.",
            "billing_id": billing_id,
        }
