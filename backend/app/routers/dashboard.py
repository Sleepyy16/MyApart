"""Dashboard Summary, Arrears Recap, Health Check & Reset router."""

import re
import socket
import time
from typing import Optional
from fastapi import APIRouter, HTTPException, Query, status

from app.store import (
    SERVER_START_TIME,
    billings_db,
    enrich_billing,
    enrich_unit,
    find_active_resident_for_unit,
    get_reference_date,
    reset_store,
    residents_db,
    store_lock,
    units_db,
)

router = APIRouter(tags=["Dashboard & System"])

MONTH_LABELS_SHORT = [
    "",
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
]


def _last_n_periods(end_period: str, count: int = 6) -> list[str]:
    if not re.match(r"^\d{4}-(0[1-9]|1[0-2])$", end_period):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Format period harus YYYY-MM (misal 2026-11).",
        )
    year_s, month_s = end_period.split("-")
    year = int(year_s)
    month = int(month_s)
    periods: list[str] = []
    for _ in range(count):
        periods.append(f"{year:04d}-{month:02d}")
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    periods.reverse()
    return periods


def _period_label(period: str) -> str:
    year_s, month_s = period.split("-")
    return f"{MONTH_LABELS_SHORT[int(month_s)]} {year_s}"


@router.get("/summary")
def get_dashboard_summary(
    period: str = Query(default="2026-11", pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
) -> dict:
    """[Cross-Entity Summary] Aggregate Units, Residents, and Billings for Dashboard."""
    with store_lock:
        all_units = [enrich_unit(u) for u in units_db.values()]
        all_residents = list(residents_db.values())
        all_billings = [enrich_billing(b) for b in billings_db.values()]

    all_units.sort(key=lambda u: u["unit_number"].upper())

    total_units = len(all_units)
    occupied_units = sum(1 for u in all_units if u["status"] == "Occupied")
    available_units = sum(1 for u in all_units if u["status"] == "Available")
    maintenance_units = sum(1 for u in all_units if u["status"] == "Maintenance")
    occupancy_percentage = round((occupied_units / total_units) * 100) if total_units else 0

    active_residents_count = sum(1 for r in all_residents if r["status"] == "Active")
    full_potential_revenue = sum(u["total_monthly_rate"] for u in all_units)

    # Selected period billing metrics
    period_billings = [b for b in all_billings if b["period"] == period]
    period_paid = [b for b in period_billings if b["status"] == "Paid"]
    period_unpaid = [b for b in period_billings if b["status"] != "Paid"]
    period_revenue = sum(b["total_amount"] for b in period_paid)
    period_target = sum(b["total_amount"] for b in period_billings)

    # All-time arrears metrics
    all_unpaid = [b for b in all_billings if b["status"] != "Paid"]
    all_overdue = [b for b in all_unpaid if b["is_overdue"]]
    total_arrears_all_periods = sum(b["total_amount"] for b in all_unpaid)

    # 6-month trend ending at `period`
    trend_periods = _last_n_periods(period, 6)
    monthly_trend = []
    for p in trend_periods:
        p_bills = [b for b in all_billings if b["period"] == p]
        monthly_trend.append(
            {
                "period": p,
                "label": _period_label(p),
                "collected": sum(b["total_amount"] for b in p_bills if b["status"] == "Paid"),
                "unpaid": sum(b["total_amount"] for b in p_bills if b["status"] != "Paid"),
            }
        )

    # Peta Status Unit (Units + Active Residents + Period Billings)
    period_billing_by_unit = {b["unit_id"]: b for b in period_billings}
    unit_status_map = []
    for u in all_units:
        bill = period_billing_by_unit.get(u["unit_id"])
        if u["status"] == "Occupied":
            if bill and bill["status"] == "Paid":
                map_state = "paid"
                badge_label = "Lunas"
            elif bill and bill["status"] != "Paid":
                map_state = "unpaid"
                badge_label = "Tunggak"
            else:
                map_state = "unbilled"
                badge_label = "Belum Ditagih"
        elif u["status"] == "Maintenance":
            map_state = "maintenance"
            badge_label = "Perbaikan"
        else:
            map_state = "available"
            badge_label = "Kosong"

        unit_status_map.append(
            {
                "unit_id": u["unit_id"],
                "unit_number": u["unit_number"],
                "tower": u["tower"],
                "floor": u["floor"],
                "unit_type": u["unit_type"],
                "total_monthly_rate": u["total_monthly_rate"],
                "unit_status": u["status"],
                "resident_id": u["resident_id"],
                "resident_name": u["resident_name"],
                "billing_id": bill["billing_id"] if bill else None,
                "billing_status": bill["effective_status"] if bill else None,
                "map_state": map_state,
                "badge_label": badge_label,
            }
        )

    available_units_list = [u for u in all_units if u["status"] == "Available"]

    return {
        "period": period,
        "reference_date": get_reference_date().isoformat(),
        "occupancy": {
            "occupied": occupied_units,
            "total": total_units,
            "available": available_units,
            "maintenance": maintenance_units,
            "percentage": occupancy_percentage,
            "active_residents": active_residents_count,
        },
        "available_summary": {
            "count": available_units,
            "full_potential_revenue": full_potential_revenue,
        },
        "period_revenue": {
            "collected": period_revenue,
            "target": period_target,
            "paid_count": len(period_paid),
            "total_billings_count": len(period_billings),
            "unpaid_count": len(period_unpaid),
        },
        "arrears": {
            "total_amount": total_arrears_all_periods,
            "unpaid_count_all": len(all_unpaid),
            "overdue_count_all": len(all_overdue),
            "unpaid_count_period": len(period_unpaid),
            "overdue_count_period": sum(1 for b in period_unpaid if b["is_overdue"]),
        },
        "monthly_trend": monthly_trend,
        "unit_status_map": unit_status_map,
        "available_units": available_units_list,
    }


@router.get("/arrears")
def get_arrears_recap(
    status_filter: str = Query(default="Unpaid", alias="status"),
    period: Optional[str] = Query(default=None),
) -> dict:
    """Aggregate arrears per resident plus filtered billing rows."""
    with store_lock:
        all_billings = [enrich_billing(b) for b in billings_db.values()]

    # Per-resident summary always aggregates all unpaid billings (or period-scoped if period given)
    unpaid_scope = [b for b in all_billings if b["status"] != "Paid"]
    if period:
        unpaid_scope = [b for b in unpaid_scope if b["period"] == period.strip()]

    grouped: dict[str, dict] = {}
    for b in unpaid_scope:
        rid = b["resident_id"]
        if rid not in grouped:
            grouped[rid] = {
                "resident_id": rid,
                "resident_name": b["resident_name"],
                "unit_id": b["unit_id"],
                "unit_number": b["unit_number"],
                "resident_phone": b["resident_phone"],
                "unpaid_count": 0,
                "oldest_period": b["period"],
                "total_unpaid": 0,
            }
        entry = grouped[rid]
        entry["unpaid_count"] += 1
        entry["total_unpaid"] += b["total_amount"]
        if b["period"] < entry["oldest_period"]:
            entry["oldest_period"] = b["period"]

    resident_summary = sorted(
        grouped.values(), key=lambda x: (-x["total_unpaid"], x["resident_name"])
    )

    # Filtered billing list based on `status` and `period`
    filtered = all_billings
    if period:
        filtered = [b for b in filtered if b["period"] == period.strip()]

    st_l = status_filter.strip().lower()
    if st_l == "unpaid":
        filtered = [b for b in filtered if b["status"] != "Paid"]
    elif st_l == "paid":
        filtered = [b for b in filtered if b["status"] == "Paid"]
    elif st_l == "overdue":
        filtered = [b for b in filtered if b["effective_status"] == "Overdue"]

    filtered.sort(key=lambda b: (b["period"], b["unit_number"]), reverse=True)

    return {
        "total_arrears_amount": sum(b["total_amount"] for b in unpaid_scope),
        "delinquent_residents_count": len(resident_summary),
        "displayed_billings_count": len(filtered),
        "status_filter": status_filter,
        "period_filter": period or "",
        "resident_summary": resident_summary,
        "filtered_billings": filtered,
    }


@router.get("/health")
def health_check() -> dict:
    """Cloud load-balancer health check endpoint (AWS ALB / ECS / EC2)."""
    with store_lock:
        counts = {
            "units": len(units_db),
            "residents": len(residents_db),
            "billings": len(billings_db),
        }

    return {
        "status": "healthy",
        "app": "MyAPART (AptCloud)",
        "version": "1.0.0",
        "instance_hostname": socket.gethostname(),
        "storage_mode": "in-memory-python-dict",
        "reference_date": get_reference_date().isoformat(),
        "counts": counts,
        "uptime_seconds": round(time.time() - SERVER_START_TIME, 2),
    }


@router.post("/reset")
def reset_demo_data() -> dict:
    """Reset in-memory Python dicts back to initial demo seed."""
    reset_store()
    with store_lock:
        counts = {
            "units": len(units_db),
            "residents": len(residents_db),
            "billings": len(billings_db),
        }
    return {
        "message": "Data in-memory berhasil di-reset ke kondisi awal demo.",
        "counts": counts,
    }
