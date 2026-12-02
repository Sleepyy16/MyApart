"""Residents (Penghuni Apartemen) CRUD + Cross-Entity Check-In/Out router."""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query, status

from app.models import ResidentCreate, ResidentResponse, ResidentUpdate
from app.store import (
    enrich_resident,
    next_resident_id,
    residents_db,
    store_lock,
    units_db,
)

router = APIRouter(prefix="/residents", tags=["Residents"])


@router.get("", response_model=list[ResidentResponse])
def list_residents(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
) -> list[dict]:
    """List all residents enriched with their unit assignment."""
    with store_lock:
        results = [enrich_resident(r) for r in residents_db.values()]

    if status_filter:
        st_l = status_filter.strip().lower()
        results = [r for r in results if r["status"].lower() == st_l]

    if search:
        q = search.strip().lower()
        results = [
            r
            for r in results
            if q in r["full_name"].lower()
            or q in r["email"].lower()
            or q in r["phone"].lower()
            or q in r.get("nik", "").lower()
            or (r["unit_number"] and q in r["unit_number"].lower())
        ]

    return results


@router.get("/{resident_id}", response_model=ResidentResponse)
def get_resident(resident_id: str) -> dict:
    """Retrieve a single resident by resident_id."""
    with store_lock:
        resident = residents_db.get(resident_id)
        if not resident:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Penghuni '{resident_id}' tidak ditemukan.",
            )
        return enrich_resident(resident)


@router.post("", response_model=ResidentResponse, status_code=status.HTTP_201_CREATED)
def create_resident(payload: ResidentCreate) -> dict:
    """[Cross-Entity Check-In] Register resident and mark target unit Occupied."""
    with store_lock:
        target_unit_id = payload.unit_id or None

        if payload.status == "Inactive":
            target_unit_id = None
        elif target_unit_id:
            unit = units_db.get(target_unit_id)
            if not unit:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Unit '{target_unit_id}' tidak ditemukan.",
                )
            if unit["status"] != "Available":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Unit {unit['unit_number']} tidak tersedia "
                        f"(status saat ini: {unit['status']})."
                    ),
                )

        resident_id = next_resident_id()
        new_resident = {
            "resident_id": resident_id,
            "full_name": payload.full_name.strip(),
            "email": payload.email.strip(),
            "phone": payload.phone.strip(),
            "nik": payload.nik.strip(),
            "unit_id": target_unit_id,
            "move_in_date": payload.move_in_date,
            "status": payload.status,
        }
        residents_db[resident_id] = new_resident

        if target_unit_id and payload.status == "Active":
            units_db[target_unit_id]["status"] = "Occupied"

        return enrich_resident(new_resident)


@router.put("/{resident_id}", response_model=ResidentResponse)
def update_resident(resident_id: str, payload: ResidentUpdate) -> dict:
    """[Cross-Entity Update/Move] Update resident info, status, or move unit."""
    with store_lock:
        resident = residents_db.get(resident_id)
        if not resident:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Penghuni '{resident_id}' tidak ditemukan.",
            )

        updates = payload.model_dump(exclude_unset=True)
        old_unit_id = resident.get("unit_id")
        new_status = updates.get("status", resident["status"])
        new_unit_id = updates["unit_id"] if "unit_id" in updates else old_unit_id
        if new_unit_id == "":
            new_unit_id = None

        if new_status == "Inactive":
            # Deactivating a resident automatically vacates their assigned unit
            if old_unit_id and old_unit_id in units_db:
                units_db[old_unit_id]["status"] = "Available"
            new_unit_id = None
        else:
            # Active resident changing or clearing unit
            if new_unit_id != old_unit_id:
                if new_unit_id:
                    target_unit = units_db.get(new_unit_id)
                    if not target_unit:
                        raise HTTPException(
                            status_code=status.HTTP_404_NOT_FOUND,
                            detail=f"Unit tujuan '{new_unit_id}' tidak ditemukan.",
                        )
                    if target_unit["status"] != "Available":
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail=(
                                f"Unit {target_unit['unit_number']} tidak tersedia "
                                f"(status saat ini: {target_unit['status']})."
                            ),
                        )
                    if old_unit_id and old_unit_id in units_db:
                        units_db[old_unit_id]["status"] = "Available"
                    target_unit["status"] = "Occupied"
                else:
                    if old_unit_id and old_unit_id in units_db:
                        units_db[old_unit_id]["status"] = "Available"
            elif new_unit_id and new_unit_id in units_db:
                # Re-activating into same unit (if unit was somehow Available)
                if resident["status"] == "Inactive":
                    if units_db[new_unit_id]["status"] != "Available":
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail=f"Unit {units_db[new_unit_id]['unit_number']} tidak tersedia.",
                        )
                    units_db[new_unit_id]["status"] = "Occupied"

        for field in ("full_name", "email", "phone", "nik"):
            if field in updates and updates[field] is not None:
                updates[field] = updates[field].strip()

        updates["unit_id"] = new_unit_id
        updates["status"] = new_status
        resident.update(updates)
        return enrich_resident(resident)


@router.delete("/{resident_id}")
def delete_resident(resident_id: str) -> dict:
    """[Cross-Entity Check-Out] Delete resident and restore their unit to Available."""
    with store_lock:
        resident = residents_db.get(resident_id)
        if not resident:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Penghuni '{resident_id}' tidak ditemukan.",
            )

        deleted = residents_db.pop(resident_id)
        unit_id = deleted.get("unit_id")
        freed_unit_number = None
        if unit_id and unit_id in units_db:
            units_db[unit_id]["status"] = "Available"
            freed_unit_number = units_db[unit_id]["unit_number"]

        return {
            "message": f"Penghuni '{deleted['full_name']}' berhasil dihapus (Check-Out).",
            "resident_id": resident_id,
            "freed_unit_id": unit_id,
            "freed_unit_number": freed_unit_number,
        }
