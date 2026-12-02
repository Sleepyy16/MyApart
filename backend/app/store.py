"""In-memory Python dictionary data store (NO DATABASE) for MyAPART (AptCloud).

All persistence data is stored strictly in in-memory Python dicts (`units_db`,
`residents_db`, `billings_db`) protected by a threading lock (`store_lock`).
"""

from copy import deepcopy
from datetime import date
import os
import threading
import time
from typing import Optional

SERVER_START_TIME = time.time()
store_lock = threading.Lock()

# ---------------------------------------------------------------------------
# Seed Templates (aligned 100% with the MyAPART UI mockups & Tugas-9 spec)
# ---------------------------------------------------------------------------
SEED_UNITS: dict[str, dict] = {
    "unit-a01": {
        "unit_id": "unit-a01",
        "unit_number": "A01",
        "tower": "Tower A",
        "floor": 1,
        "unit_type": "Standar",
        "monthly_rent": 700000,
        "ipl_fee": 100000,
        "facilities": ["Kasur", "Lemari", "Meja Belajar", "WiFi"],
        "status": "Occupied",
    },
    "unit-a02": {
        "unit_id": "unit-a02",
        "unit_number": "A02",
        "tower": "Tower A",
        "floor": 1,
        "unit_type": "Standar",
        "monthly_rent": 700000,
        "ipl_fee": 100000,
        "facilities": ["Kasur", "Lemari", "Meja Belajar", "WiFi"],
        "status": "Occupied",
    },
    "unit-a03": {
        "unit_id": "unit-a03",
        "unit_number": "A03",
        "tower": "Tower A",
        "floor": 1,
        "unit_type": "Standar",
        "monthly_rent": 750000,
        "ipl_fee": 100000,
        "facilities": ["Kasur", "Lemari", "Meja Belajar", "WiFi", "Kamar Mandi Dalam"],
        "status": "Available",
    },
    "unit-a04": {
        "unit_id": "unit-a04",
        "unit_number": "A04",
        "tower": "Tower A",
        "floor": 1,
        "unit_type": "AC",
        "monthly_rent": 1050000,
        "ipl_fee": 150000,
        "facilities": ["Kasur", "Lemari", "AC", "Meja Belajar", "WiFi", "Kamar Mandi Dalam"],
        "status": "Occupied",
    },
    "unit-a05": {
        "unit_id": "unit-a05",
        "unit_number": "A05",
        "tower": "Tower A",
        "floor": 1,
        "unit_type": "AC",
        "monthly_rent": 1050000,
        "ipl_fee": 150000,
        "facilities": ["Kasur", "Lemari", "AC", "Meja Belajar", "WiFi", "Kamar Mandi Dalam"],
        "status": "Occupied",
    },
    "unit-b01": {
        "unit_id": "unit-b01",
        "unit_number": "B01",
        "tower": "Tower B",
        "floor": 2,
        "unit_type": "AC",
        "monthly_rent": 1100000,
        "ipl_fee": 150000,
        "facilities": ["Kasur", "Lemari", "AC", "Meja Belajar", "WiFi", "Kamar Mandi Dalam"],
        "status": "Occupied",
    },
    "unit-b02": {
        "unit_id": "unit-b02",
        "unit_number": "B02",
        "tower": "Tower B",
        "floor": 2,
        "unit_type": "AC",
        "monthly_rent": 1100000,
        "ipl_fee": 150000,
        "facilities": ["Kasur", "Lemari", "AC", "Meja Belajar", "WiFi", "Kamar Mandi Dalam"],
        "status": "Occupied",
    },
    "unit-b03": {
        "unit_id": "unit-b03",
        "unit_number": "B03",
        "tower": "Tower B",
        "floor": 2,
        "unit_type": "AC",
        "monthly_rent": 1100000,
        "ipl_fee": 150000,
        "facilities": ["Kasur", "Lemari", "AC", "Meja Belajar", "WiFi", "Kamar Mandi Dalam"],
        "status": "Available",
    },
    "unit-b04": {
        "unit_id": "unit-b04",
        "unit_number": "B04",
        "tower": "Tower B",
        "floor": 2,
        "unit_type": "VIP",
        "monthly_rent": 1500000,
        "ipl_fee": 250000,
        "facilities": [
            "Kasur Queen",
            "Lemari",
            "AC",
            "Smart TV",
            "Water Heater",
            "WiFi",
            "Kamar Mandi Dalam",
            "Balkon",
        ],
        "status": "Occupied",
    },
    "unit-b05": {
        "unit_id": "unit-b05",
        "unit_number": "B05",
        "tower": "Tower B",
        "floor": 2,
        "unit_type": "VIP",
        "monthly_rent": 1500000,
        "ipl_fee": 250000,
        "facilities": [
            "Kasur Queen",
            "Lemari",
            "AC",
            "Smart TV",
            "Water Heater",
            "WiFi",
            "Kamar Mandi Dalam",
            "Balkon",
        ],
        "status": "Available",
    },
}

SEED_RESIDENTS: dict[str, dict] = {
    "res-001": {
        "resident_id": "res-001",
        "full_name": "Budi Santoso",
        "email": "budi.santoso@email.com",
        "phone": "081234567801",
        "nik": "3273011204010001",
        "unit_id": "unit-a01",
        "move_in_date": "2026-01-10",
        "status": "Active",
    },
    "res-002": {
        "resident_id": "res-002",
        "full_name": "Rizky Pratama",
        "email": "rizky.pratama@email.com",
        "phone": "081234567802",
        "nik": "3273021508020004",
        "unit_id": "unit-a02",
        "move_in_date": "2026-02-01",
        "status": "Active",
    },
    "res-003": {
        "resident_id": "res-003",
        "full_name": "Siti Nurhaliza",
        "email": "siti.nurhaliza@email.com",
        "phone": "081234567803",
        "nik": "3273032209030002",
        "unit_id": "unit-a04",
        "move_in_date": "2026-03-05",
        "status": "Active",
    },
    "res-004": {
        "resident_id": "res-004",
        "full_name": "Andi Wijaya",
        "email": "andi.wijaya@email.com",
        "phone": "081234567804",
        "nik": "3273041011000007",
        "unit_id": "unit-a05",
        "move_in_date": "2026-04-12",
        "status": "Active",
    },
    "res-005": {
        "resident_id": "res-005",
        "full_name": "Dewi Lestari",
        "email": "dewi.lestari@email.com",
        "phone": "081234567805",
        "nik": "3273050507020003",
        "unit_id": "unit-b01",
        "move_in_date": "2026-05-01",
        "status": "Active",
    },
    "res-006": {
        "resident_id": "res-006",
        "full_name": "Fajar Nugroho",
        "email": "fajar.nugroho@email.com",
        "phone": "081234567806",
        "nik": "3273061803010009",
        "unit_id": "unit-b02",
        "move_in_date": "2026-06-15",
        "status": "Active",
    },
    "res-007": {
        "resident_id": "res-007",
        "full_name": "Nadia Putri",
        "email": "nadia.putri@email.com",
        "phone": "081234567807",
        "nik": "3273072712010005",
        "unit_id": "unit-b04",
        "move_in_date": "2026-07-01",
        "status": "Active",
    },
    "res-008": {
        "resident_id": "res-008",
        "full_name": "Hendra Kusuma",
        "email": "hendra.kusuma@email.com",
        "phone": "081234567808",
        "nik": "3273080905990006",
        "unit_id": None,
        "move_in_date": "2025-11-01",
        "status": "Inactive",
    },
}


def _make_seed_billing(
    billing_id: str,
    unit_id: str,
    resident_id: str,
    period: str,
    due_date: str,
    status: str,
    payment_date: Optional[str] = None,
    payment_method: Optional[str] = None,
    notes: str = "",
) -> dict:
    unit = SEED_UNITS[unit_id]
    resident = SEED_RESIDENTS[resident_id]
    monthly_rent = unit["monthly_rent"]
    ipl_fee = unit["ipl_fee"]
    total_amount = monthly_rent + ipl_fee
    return {
        "billing_id": billing_id,
        "unit_id": unit_id,
        "resident_id": resident_id,
        "period": period,
        "monthly_rent": monthly_rent,
        "ipl_fee": ipl_fee,
        "total_amount": total_amount,
        "due_date": due_date,
        "status": status,
        "payment_date": payment_date,
        "payment_method": payment_method,
        "paid_amount": total_amount if status == "Paid" else 0,
        "notes": notes,
        "unit_number_snapshot": unit["unit_number"],
        "tower_snapshot": unit["tower"],
        "unit_type_snapshot": unit["unit_type"],
        "resident_name_snapshot": resident["full_name"],
        "resident_phone_snapshot": resident["phone"],
        "resident_email_snapshot": resident["email"],
    }


SEED_BILLINGS: dict[str, dict] = {
    # --- 2026-09 (All 7 Occupied Units Paid = Rp 8.250.000) ---
    "bill-001": _make_seed_billing(
        "bill-001", "unit-a01", "res-001", "2026-09", "2026-09-10", "Paid", "2026-09-04", "Transfer"
    ),
    "bill-002": _make_seed_billing(
        "bill-002", "unit-a02", "res-002", "2026-09", "2026-09-10", "Paid", "2026-09-06", "Transfer"
    ),
    "bill-003": _make_seed_billing(
        "bill-003", "unit-a04", "res-003", "2026-09", "2026-09-10", "Paid", "2026-09-05", "QRIS"
    ),
    "bill-004": _make_seed_billing(
        "bill-004", "unit-a05", "res-004", "2026-09", "2026-09-10", "Paid", "2026-09-08", "Transfer"
    ),
    "bill-005": _make_seed_billing(
        "bill-005", "unit-b01", "res-005", "2026-09", "2026-09-10", "Paid", "2026-09-07", "QRIS"
    ),
    "bill-006": _make_seed_billing(
        "bill-006", "unit-b02", "res-006", "2026-09", "2026-09-10", "Paid", "2026-09-03", "Transfer"
    ),
    "bill-007": _make_seed_billing(
        "bill-007", "unit-b04", "res-007", "2026-09", "2026-09-10", "Paid", "2026-09-09", "QRIS"
    ),
    # --- 2026-10 (5 Paid = Rp 6.200.000, 2 Unpaid = Rp 2.050.000) ---
    "bill-008": _make_seed_billing(
        "bill-008", "unit-a01", "res-001", "2026-10", "2026-10-10", "Paid", "2026-10-05", "Transfer"
    ),
    "bill-009": _make_seed_billing(
        "bill-009", "unit-a02", "res-002", "2026-10", "2026-10-10", "Unpaid", None, None, "Tunggakan bulan ke-1"
    ),
    "bill-010": _make_seed_billing(
        "bill-010", "unit-a04", "res-003", "2026-10", "2026-10-10", "Paid", "2026-10-07", "QRIS"
    ),
    "bill-011": _make_seed_billing(
        "bill-011", "unit-a05", "res-004", "2026-10", "2026-10-10", "Paid", "2026-10-08", "Transfer"
    ),
    "bill-012": _make_seed_billing(
        "bill-012", "unit-b01", "res-005", "2026-10", "2026-10-10", "Unpaid", None, None, "Tunggakan bulan ke-1"
    ),
    "bill-013": _make_seed_billing(
        "bill-013", "unit-b02", "res-006", "2026-10", "2026-10-10", "Paid", "2026-10-04", "Transfer"
    ),
    "bill-014": _make_seed_billing(
        "bill-014", "unit-b04", "res-007", "2026-10", "2026-10-10", "Paid", "2026-10-06", "QRIS"
    ),
    # --- 2026-11 (3 Paid = Rp 3.250.000, 4 Unpaid = Rp 5.000.000) ---
    "bill-015": _make_seed_billing(
        "bill-015", "unit-b04", "res-007", "2026-11", "2026-11-10", "Unpaid", None, None, "Menunggu pembayaran"
    ),
    "bill-016": _make_seed_billing(
        "bill-016", "unit-b02", "res-006", "2026-11", "2026-11-10", "Paid", "2026-11-03", "Transfer"
    ),
    "bill-017": _make_seed_billing(
        "bill-017", "unit-b01", "res-005", "2026-11", "2026-11-10", "Unpaid", None, None, "Tunggakan bulan ke-2"
    ),
    "bill-018": _make_seed_billing(
        "bill-018", "unit-a05", "res-004", "2026-11", "2026-11-10", "Unpaid", None, None, "Menunggu pembayaran"
    ),
    "bill-019": _make_seed_billing(
        "bill-019", "unit-a04", "res-003", "2026-11", "2026-11-10", "Paid", "2026-11-07", "QRIS"
    ),
    "bill-020": _make_seed_billing(
        "bill-020", "unit-a02", "res-002", "2026-11", "2026-11-10", "Unpaid", None, None, "Tunggakan bulan ke-2"
    ),
    "bill-021": _make_seed_billing(
        "bill-021", "unit-a01", "res-001", "2026-11", "2026-11-10", "Paid", "2026-11-05", "Transfer"
    ),
}

# Active in-memory stores (NO DATABASE)
units_db: dict[str, dict] = {}
residents_db: dict[str, dict] = {}
billings_db: dict[str, dict] = {}

_counters = {"unit": 10, "resident": 8, "billing": 21}


def reset_store() -> None:
    """Restore all 3 in-memory Python dicts to initial demo state."""
    with store_lock:
        units_db.clear()
        units_db.update(deepcopy(SEED_UNITS))

        residents_db.clear()
        residents_db.update(deepcopy(SEED_RESIDENTS))

        billings_db.clear()
        billings_db.update(deepcopy(SEED_BILLINGS))

        _counters["unit"] = len(SEED_UNITS)
        _counters["resident"] = len(SEED_RESIDENTS)
        _counters["billing"] = len(SEED_BILLINGS)


def get_reference_date() -> date:
    """Return reference date for overdue calculation.

    Defaults to 2026-11-25 to match the Tugas-9 mockup screenshots; set
    REFERENCE_DATE=today in environment variables to use live server clock.
    """
    raw = os.getenv("REFERENCE_DATE", "2026-11-25").strip()
    if raw.lower() == "today":
        return date.today()
    try:
        return date.fromisoformat(raw)
    except ValueError:
        return date(2026, 11, 25)


def compute_overdue(status: str, due_date_str: str) -> tuple[bool, int, str]:
    """Compute (is_overdue, days_overdue, effective_status) against reference date."""
    if status == "Paid":
        return False, 0, "Paid"
    try:
        due = date.fromisoformat(due_date_str)
    except ValueError:
        return False, 0, "Unpaid"
    ref = get_reference_date()
    diff = (ref - due).days
    if diff > 0:
        return True, diff, "Overdue"
    return False, 0, "Unpaid"


def next_unit_id(unit_number: str) -> str:
    slug = "".join(ch.lower() for ch in unit_number if ch.isalnum())
    candidate = f"unit-{slug}" if slug else ""
    if candidate and candidate not in units_db:
        return candidate
    _counters["unit"] += 1
    return f"unit-{_counters['unit']:03d}"


def next_resident_id() -> str:
    while True:
        _counters["resident"] += 1
        candidate = f"res-{_counters['resident']:03d}"
        if candidate not in residents_db:
            return candidate


def next_billing_id() -> str:
    while True:
        _counters["billing"] += 1
        candidate = f"bill-{_counters['billing']:03d}"
        if candidate not in billings_db:
            return candidate


def find_active_resident_for_unit(unit_id: str) -> Optional[dict]:
    """Find the active resident currently assigned to a given unit_id."""
    for res in residents_db.values():
        if res["status"] == "Active" and res.get("unit_id") == unit_id:
            return res
    return None


def enrich_unit(unit: dict) -> dict:
    """Return a fresh Unit dict enriched with total_monthly_rate & active resident."""
    res = find_active_resident_for_unit(unit["unit_id"])
    return {
        "unit_id": unit["unit_id"],
        "unit_number": unit["unit_number"],
        "tower": unit["tower"],
        "floor": unit["floor"],
        "unit_type": unit["unit_type"],
        "monthly_rent": unit["monthly_rent"],
        "ipl_fee": unit["ipl_fee"],
        "total_monthly_rate": unit["monthly_rent"] + unit["ipl_fee"],
        "facilities": list(unit.get("facilities", [])),
        "status": unit["status"],
        "resident_id": res["resident_id"] if res else None,
        "resident_name": res["full_name"] if res else None,
    }


def enrich_resident(resident: dict) -> dict:
    """Return a fresh Resident dict enriched with current unit details."""
    unit_id = resident.get("unit_id")
    unit = units_db.get(unit_id) if unit_id else None
    return {
        "resident_id": resident["resident_id"],
        "full_name": resident["full_name"],
        "email": resident["email"],
        "phone": resident["phone"],
        "nik": resident.get("nik", ""),
        "unit_id": unit_id,
        "move_in_date": resident["move_in_date"],
        "status": resident["status"],
        "unit_number": unit["unit_number"] if unit else None,
        "tower": unit["tower"] if unit else None,
        "unit_type": unit["unit_type"] if unit else None,
        "unit_monthly_rate": (unit["monthly_rent"] + unit["ipl_fee"]) if unit else None,
    }


def enrich_billing(billing: dict) -> dict:
    """Return a fresh Billing dict enriched with unit/resident join & overdue info."""
    unit = units_db.get(billing["unit_id"])
    res = residents_db.get(billing["resident_id"])
    is_overdue, days_overdue, effective_status = compute_overdue(
        billing["status"], billing["due_date"]
    )
    return {
        "billing_id": billing["billing_id"],
        "unit_id": billing["unit_id"],
        "resident_id": billing["resident_id"],
        "period": billing["period"],
        "monthly_rent": billing["monthly_rent"],
        "ipl_fee": billing["ipl_fee"],
        "total_amount": billing["total_amount"],
        "due_date": billing["due_date"],
        "status": billing["status"],
        "effective_status": effective_status,
        "is_overdue": is_overdue,
        "days_overdue": days_overdue,
        "payment_date": billing.get("payment_date"),
        "payment_method": billing.get("payment_method"),
        "paid_amount": billing.get("paid_amount", 0),
        "notes": billing.get("notes", ""),
        "unit_number": unit["unit_number"] if unit else billing.get("unit_number_snapshot", "-"),
        "tower": unit["tower"] if unit else billing.get("tower_snapshot", "-"),
        "unit_type": unit["unit_type"] if unit else billing.get("unit_type_snapshot", "-"),
        "resident_name": res["full_name"] if res else billing.get("resident_name_snapshot", "-"),
        "resident_phone": res["phone"] if res else billing.get("resident_phone_snapshot", "-"),
        "resident_email": res["email"] if res else billing.get("resident_email_snapshot", "-"),
    }


# Initialize in-memory store on module import
reset_store()
