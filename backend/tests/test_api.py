"""Automated pytest API test suite for MyAPART (AptCloud)."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.store import reset_store


@pytest.fixture(autouse=True)
def clean_store():
    """Reset the in-memory Python dicts before every test."""
    reset_store()
    yield
    reset_store()


client = TestClient(app)


def test_health_and_initial_seed_metrics():
    health = client.get("/api/health")
    assert health.status_code == 200
    h_data = health.json()
    assert h_data["status"] == "healthy"
    assert h_data["storage_mode"] == "in-memory-python-dict"
    assert h_data["counts"] == {"units": 10, "residents": 8, "billings": 21}

    summary = client.get("/api/summary?period=2026-11")
    assert summary.status_code == 200
    s = summary.json()
    assert s["occupancy"]["occupied"] == 7
    assert s["occupancy"]["total"] == 10
    assert s["occupancy"]["percentage"] == 70
    assert s["available_summary"]["count"] == 3
    assert s["available_summary"]["full_potential_revenue"] == 12_100_000
    assert s["period_revenue"]["collected"] == 3_250_000
    assert s["period_revenue"]["target"] == 8_250_000
    assert s["arrears"]["total_amount"] == 7_050_000
    assert s["arrears"]["unpaid_count_all"] == 6
    assert s["arrears"]["overdue_count_all"] == 6


def test_units_crud_and_guards():
    # Create Unit
    res = client.post(
        "/api/units",
        json={
            "unit_number": "C01",
            "tower": "Tower C",
            "floor": 3,
            "unit_type": "VIP",
            "monthly_rent": 1600000,
            "ipl_fee": 250000,
            "facilities": ["Kasur Queen", "AC", "WiFi"],
            "status": "Available",
        },
    )
    assert res.status_code == 201
    created = res.json()
    assert created["total_monthly_rate"] == 1_850_000
    unit_id = created["unit_id"]

    # Duplicate unit_number rejected
    dup = client.post(
        "/api/units",
        json={
            "unit_number": "c01",
            "tower": "Tower C",
            "floor": 3,
            "unit_type": "VIP",
            "monthly_rent": 1600000,
            "ipl_fee": 250000,
            "facilities": [],
            "status": "Available",
        },
    )
    assert dup.status_code == 409

    # Update Unit
    upd = client.put(
        f"/api/units/{unit_id}",
        json={"monthly_rent": 1700000, "status": "Maintenance"},
    )
    assert upd.status_code == 200
    assert upd.json()["total_monthly_rate"] == 1_950_000
    assert upd.json()["status"] == "Maintenance"

    # Cannot delete occupied unit A01
    occ_del = client.delete("/api/units/unit-a01")
    assert occ_del.status_code == 409

    # Delete newly created unoccupied unit
    deleted = client.delete(f"/api/units/{unit_id}")
    assert deleted.status_code == 200


def test_residents_cross_entity_checkin_move_checkout():
    # Check-In into available unit A03
    create_res = client.post(
        "/api/residents",
        json={
            "full_name": "Rani Kusuma",
            "email": "rani@email.com",
            "phone": "081299998888",
            "nik": "3273090101010001",
            "unit_id": "unit-a03",
            "move_in_date": "2026-11-25",
            "status": "Active",
        },
    )
    assert create_res.status_code == 201
    res_id = create_res.json()["resident_id"]

    # Verify unit A03 automatically became Occupied
    unit_a03 = client.get("/api/units/unit-a03").json()
    assert unit_a03["status"] == "Occupied"
    assert unit_a03["resident_name"] == "Rani Kusuma"

    # Cannot check-in another resident into occupied A03
    conflict_res = client.post(
        "/api/residents",
        json={
            "full_name": "Orang Lain",
            "email": "lain@email.com",
            "phone": "081200000000",
            "unit_id": "unit-a03",
            "move_in_date": "2026-11-25",
            "status": "Active",
        },
    )
    assert conflict_res.status_code == 409

    # Move resident from A03 to B03
    move_res = client.put(f"/api/residents/{res_id}", json={"unit_id": "unit-b03"})
    assert move_res.status_code == 200
    assert client.get("/api/units/unit-a03").json()["status"] == "Available"
    assert client.get("/api/units/unit-b03").json()["status"] == "Occupied"

    # Check-Out (Delete resident) frees B03
    del_res = client.delete(f"/api/residents/{res_id}")
    assert del_res.status_code == 200
    assert del_res.json()["freed_unit_number"] == "B03"
    assert client.get("/api/units/unit-b03").json()["status"] == "Available"


def test_billings_autocalc_batch_generate_and_payment():
    # Auto-calculate invoice for Budi (res-001 -> unit-a01: 700k + 100k = 800k) for 2026-12
    bill = client.post(
        "/api/billings",
        json={"resident_id": "res-001", "period": "2026-12"},
    )
    assert bill.status_code == 201
    b_data = bill.json()
    assert b_data["monthly_rent"] == 700_000
    assert b_data["ipl_fee"] == 100_000
    assert b_data["total_amount"] == 800_000
    assert b_data["unit_number"] == "A01"

    # Batch generate for 2026-12 skips A01 (already billed) and creates 6 remaining occupied units
    gen = client.post("/api/billings/generate", json={"period": "2026-12"})
    assert gen.status_code == 200
    assert gen.json()["created_count"] == 6
    assert gen.json()["skipped_count"] == 1

    # Pay invoice bill-020 (Rizky Pratama A02 Nov 2026: 800k)
    pay = client.put(
        "/api/billings/bill-020/pay",
        json={
            "payment_method": "QRIS",
            "payment_date": "2026-11-25",
            "notes": "Lunas via QRIS",
        },
    )
    assert pay.status_code == 200
    assert pay.json()["status"] == "Paid"
    assert pay.json()["paid_amount"] == 800_000

    # All-period arrears: 7_050_000 - 800_000 (paid) + 8_250_000 (2026-12 generated) = 14_500_000 (12 unpaid)
    arrears = client.get("/api/arrears?status=Unpaid")
    assert arrears.status_code == 200
    assert arrears.json()["total_arrears_amount"] == 14_500_000
    assert arrears.json()["displayed_billings_count"] == 12

    # Period 2026-11 arrears specifically drops from 5_000_000 to 4_200_000 (3 unpaid)
    arrears_nov = client.get("/api/arrears?status=Unpaid&period=2026-11")
    assert arrears_nov.status_code == 200
    assert arrears_nov.json()["total_arrears_amount"] == 4_200_000
    assert arrears_nov.json()["displayed_billings_count"] == 3

    # Reset restores original counts
    rst = client.post("/api/reset")
    assert rst.status_code == 200
    assert rst.json()["counts"] == {"units": 10, "residents": 8, "billings": 21}
