"""Units (Kamar / Unit Apartemen) CRUD router."""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query, status

from app.models import UnitCreate, UnitResponse, UnitUpdate
from app.store import (
    enrich_unit,
    find_active_resident_for_unit,
    next_unit_id,
    store_lock,
    units_db,
)

router = APIRouter(prefix="/units", tags=["Units"])


@router.get("", response_model=list[UnitResponse])
def list_units(
    tower: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    unit_type: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> list[dict]:
    """List all apartment units with optional filters."""
    with store_lock:
        results = [enrich_unit(u) for u in units_db.values()]

    if tower:
        tower_l = tower.strip().lower()
        results = [u for u in results if u["tower"].lower() == tower_l]
    if status_filter:
        st_l = status_filter.strip().lower()
        results = [u for u in results if u["status"].lower() == st_l]
    if unit_type:
        ut_l = unit_type.strip().lower()
        results = [u for u in results if u["unit_type"].lower() == ut_l]
    if search:
        q = search.strip().lower()
        results = [
            u
            for u in results
            if q in u["unit_number"].lower()
            or q in u["tower"].lower()
            or q in u["unit_type"].lower()
            or (u["resident_name"] and q in u["resident_name"].lower())
        ]

    results.sort(key=lambda x: x["unit_number"].upper())
    return results


@router.get("/{unit_id}", response_model=UnitResponse)
def get_unit(unit_id: str) -> dict:
    """Retrieve a single unit by unit_id."""
    with store_lock:
        unit = units_db.get(unit_id)
        if not unit:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Unit '{unit_id}' tidak ditemukan.",
            )
        return enrich_unit(unit)


@router.post("", response_model=UnitResponse, status_code=status.HTTP_201_CREATED)
def create_unit(payload: UnitCreate) -> dict:
    """Create a new apartment unit in the in-memory dictionary."""
    clean_number = payload.unit_number.strip().upper()
    if not clean_number:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nomor unit tidak boleh kosong.",
        )

    with store_lock:
        for existing in units_db.values():
            if existing["unit_number"].strip().upper() == clean_number:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Nomor unit '{clean_number}' sudah terdaftar.",
                )

        unit_id = next_unit_id(clean_number)
        new_unit = {
            "unit_id": unit_id,
            "unit_number": clean_number,
            "tower": payload.tower.strip(),
            "floor": payload.floor,
            "unit_type": payload.unit_type.strip(),
            "monthly_rent": payload.monthly_rent,
            "ipl_fee": payload.ipl_fee,
            "facilities": [f.strip() for f in payload.facilities if f.strip()],
            "status": payload.status,
        }
        units_db[unit_id] = new_unit
        return enrich_unit(new_unit)


@router.put("/{unit_id}", response_model=UnitResponse)
def update_unit(unit_id: str, payload: UnitUpdate) -> dict:
    """Update unit details, monthly_rent, ipl_fee, or occupancy status."""
    with store_lock:
        unit = units_db.get(unit_id)
        if not unit:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Unit '{unit_id}' tidak ditemukan.",
            )

        updates = payload.model_dump(exclude_unset=True)

        if "unit_number" in updates and updates["unit_number"] is not None:
            clean_number = updates["unit_number"].strip().upper()
            if not clean_number:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Nomor unit tidak boleh kosong.",
                )
            for other_id, other in units_db.items():
                if other_id != unit_id and other["unit_number"].strip().upper() == clean_number:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"Nomor unit '{clean_number}' sudah digunakan unit lain.",
                    )
            updates["unit_number"] = clean_number

        if "status" in updates and updates["status"] != "Occupied":
            active_res = find_active_resident_for_unit(unit_id)
            if active_res:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Unit {unit['unit_number']} masih ditempati penghuni aktif "
                        f"({active_res['full_name']}). Check-out atau pindahkan penghuni terlebih dahulu."
                    ),
                )

        if "tower" in updates and updates["tower"] is not None:
            updates["tower"] = updates["tower"].strip()
        if "unit_type" in updates and updates["unit_type"] is not None:
            updates["unit_type"] = updates["unit_type"].strip()
        if "facilities" in updates and updates["facilities"] is not None:
            updates["facilities"] = [f.strip() for f in updates["facilities"] if f.strip()]

        unit.update(updates)
        return enrich_unit(unit)


@router.delete("/{unit_id}")
def delete_unit(unit_id: str) -> dict:
    """Delete a unit if no active resident currently occupies it."""
    with store_lock:
        unit = units_db.get(unit_id)
        if not unit:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Unit '{unit_id}' tidak ditemukan.",
            )

        active_res = find_active_resident_for_unit(unit_id)
        if active_res:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Unit {unit['unit_number']} tidak dapat dihapus karena masih ditempati "
                    f"penghuni aktif ({active_res['full_name']})."
                ),
            )

        deleted = units_db.pop(unit_id)
        return {
            "message": f"Unit {deleted['unit_number']} berhasil dihapus.",
            "unit_id": unit_id,
        }
