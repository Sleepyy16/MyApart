"""Pydantic v2 request and response schemas for MyAPART (AptCloud) REST API."""

from typing import Literal, Optional
from pydantic import BaseModel, Field

UnitStatus = Literal["Available", "Occupied", "Maintenance"]
ResidentStatus = Literal["Active", "Inactive"]
BillingStatus = Literal["Paid", "Unpaid"]
BillingEffectiveStatus = Literal["Paid", "Unpaid", "Overdue"]


# ---------------------------------------------------------------------------
# Units (Kamar / Unit Apartemen)
# ---------------------------------------------------------------------------
class UnitBase(BaseModel):
    unit_number: str = Field(..., min_length=1, max_length=20, description="Nomor unit/kamar, misal A01")
    tower: str = Field(default="Tower A", min_length=1, max_length=50)
    floor: int = Field(..., ge=1, le=100)
    unit_type: str = Field(..., min_length=1, max_length=30, description="Tipe unit: Standar, AC, VIP")
    monthly_rent: int = Field(..., ge=0, description="Tarif sewa dasar bulanan (Rp)")
    ipl_fee: int = Field(default=0, ge=0, description="Biaya IPL bulanan (Rp)")
    facilities: list[str] = Field(default_factory=list)
    status: UnitStatus = Field(default="Available")


class UnitCreate(UnitBase):
    pass


class UnitUpdate(BaseModel):
    unit_number: Optional[str] = Field(default=None, min_length=1, max_length=20)
    tower: Optional[str] = Field(default=None, min_length=1, max_length=50)
    floor: Optional[int] = Field(default=None, ge=1, le=100)
    unit_type: Optional[str] = Field(default=None, min_length=1, max_length=30)
    monthly_rent: Optional[int] = Field(default=None, ge=0)
    ipl_fee: Optional[int] = Field(default=None, ge=0)
    facilities: Optional[list[str]] = None
    status: Optional[UnitStatus] = None


class UnitResponse(UnitBase):
    unit_id: str
    total_monthly_rate: int
    resident_id: Optional[str] = None
    resident_name: Optional[str] = None


# ---------------------------------------------------------------------------
# Residents (Penghuni Apartemen)
# ---------------------------------------------------------------------------
class ResidentBase(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=100)
    email: str = Field(..., min_length=3, max_length=120)
    phone: str = Field(..., min_length=5, max_length=30)
    nik: str = Field(default="", max_length=30)
    unit_id: Optional[str] = Field(default=None)
    move_in_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    status: ResidentStatus = Field(default="Active")


class ResidentCreate(ResidentBase):
    pass


class ResidentUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    email: Optional[str] = Field(default=None, min_length=3, max_length=120)
    phone: Optional[str] = Field(default=None, min_length=5, max_length=30)
    nik: Optional[str] = Field(default=None, max_length=30)
    unit_id: Optional[str] = None
    move_in_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    status: Optional[ResidentStatus] = None


class ResidentResponse(ResidentBase):
    resident_id: str
    unit_number: Optional[str] = None
    tower: Optional[str] = None
    unit_type: Optional[str] = None
    unit_monthly_rate: Optional[int] = None


# ---------------------------------------------------------------------------
# Billings (Tagihan & Pembayaran)
# ---------------------------------------------------------------------------
class BillingCreate(BaseModel):
    resident_id: str = Field(..., min_length=1)
    unit_id: Optional[str] = Field(default=None)
    period: str = Field(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    due_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    monthly_rent: Optional[int] = Field(default=None, ge=0)
    ipl_fee: Optional[int] = Field(default=None, ge=0)
    notes: str = Field(default="")


class BillingUpdate(BaseModel):
    due_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    monthly_rent: Optional[int] = Field(default=None, ge=0)
    ipl_fee: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None
    status: Optional[BillingStatus] = None
    payment_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    payment_method: Optional[str] = None
    paid_amount: Optional[int] = Field(default=None, ge=0)


class BillingPayRequest(BaseModel):
    payment_method: str = Field(default="Transfer", min_length=1, max_length=50)
    payment_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    paid_amount: Optional[int] = Field(default=None, ge=0)
    notes: Optional[str] = None


class BillingGenerateRequest(BaseModel):
    period: str = Field(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    due_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class BillingResponse(BaseModel):
    billing_id: str
    unit_id: str
    resident_id: str
    period: str
    monthly_rent: int
    ipl_fee: int
    total_amount: int
    due_date: str
    status: BillingStatus
    effective_status: BillingEffectiveStatus
    is_overdue: bool
    days_overdue: int
    payment_date: Optional[str] = None
    payment_method: Optional[str] = None
    paid_amount: int = 0
    notes: str = ""
    unit_number: str
    tower: str
    unit_type: str
    resident_name: str
    resident_phone: str
    resident_email: str
