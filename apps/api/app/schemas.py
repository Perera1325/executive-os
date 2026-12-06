"""Input schemas. extra=forbid blocks mass-assignment (org_id, id, etc. can never be set by clients)."""
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

Str = Annotated[str, Field(min_length=1, max_length=200)]
Short = Annotated[str, Field(max_length=300)]
Text = Annotated[str, Field(max_length=5000)]
Amount = Annotated[float, Field(ge=0, le=1e15)]
Currency = Annotated[str, Field(pattern=r"^[A-Z]{3}$")]
Id = Annotated[str, Field(min_length=32, max_length=32, pattern=r"^[0-9a-f]{32}$")]


class In(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    @model_validator(mode="after")
    def _require_timezone(self):
        for name in type(self).model_fields:
            v = getattr(self, name)
            if isinstance(v, datetime) and v.tzinfo is None:
                raise ValueError(f"{name} must include a timezone offset, e.g. 2026-12-07T10:00:00+05:30")
        return self


class TaskIn(In):
    title: Str
    notes: Text | None = None
    due_at: datetime | None = None
    remind_at: datetime | None = None
    status: Literal["open", "done"] = "open"
    priority: Literal["low", "normal", "high"] = "normal"


class AppointmentIn(In):
    title: Str
    kind: Literal["meeting", "visitor", "travel", "reservation", "other"] = "meeting"
    start_at: datetime
    end_at: datetime
    location: Short | None = None
    attendees: Text | None = None
    reminder_minutes: int | None = Field(None, ge=0, le=10080)
    minutes_text: Annotated[str, Field(max_length=20000)] | None = None
    status: Literal["confirmed", "cancelled"] = "confirmed"
    booking_status: Literal["not_applicable", "prepared", "confirmed_by_provider"] = "not_applicable"

    @model_validator(mode="after")
    def order(self):
        if self.end_at <= self.start_at:
            raise ValueError("end_at must be after start_at")
        return self


class ContactIn(In):
    name: Str
    organisation: Short | None = None
    email: EmailStr | None = None
    phone: Annotated[str, Field(max_length=50)] | None = None
    kind: Literal["general", "visitor", "seller", "advisor"] = "general"
    notes: Text | None = None


class NoteIn(In):
    title: Str
    body: Annotated[str, Field(max_length=20000)] | None = None


class NotificationIn(In):
    title: Str
    body: Text | None = None
    is_read: bool = False


class AssetIn(In):
    category: Literal["bank_account", "real_estate", "vehicle", "business_ownership", "other"]
    name: Str
    value: Amount = 0
    currency: Currency = "LKR"
    as_of: date | None = None
    monthly_rental_income: Amount | None = None
    insurance_expiry: date | None = None
    next_maintenance_on: date | None = None
    notes: Text | None = None


class AssetValuationIn(In):
    asset_id: Id
    value: Amount
    as_of: date


class LiabilityIn(In):
    name: Str
    kind: Literal["loan", "mortgage", "credit_card", "lease", "other"] = "loan"
    balance: Amount = 0
    currency: Currency = "LKR"
    interest_rate: Annotated[float, Field(ge=0, le=200)] | None = None
    monthly_payment: Amount | None = None


class FixedDepositIn(In):
    bank: Str
    principal: Amount
    rate_pct: Annotated[float, Field(ge=0, le=100)]
    start_date: date
    tenure_months: Annotated[int, Field(ge=1, le=120)]
    payout: Literal["maturity", "monthly"] = "maturity"
    auto_renew: bool = False
    currency: Currency = "LKR"
    note: Short | None = None


class StockHoldingIn(In):
    symbol: Annotated[str, Field(min_length=1, max_length=30)]
    company_name: Short | None = None
    quantity: Annotated[float, Field(gt=0, le=1e12)]
    avg_cost: Annotated[float, Field(ge=0, le=1e9)]


class UnitTrustHoldingIn(In):
    fund_name: Str
    manager: Short | None = None
    risk_category: Literal["low", "moderate", "high"] | None = None
    units: Annotated[float, Field(gt=0, le=1e12)]
    avg_cost_price: Annotated[float, Field(ge=0, le=1e9)]


class MarketQuoteIn(In):
    kind: Literal["stock", "index", "unit_trust_nav"]
    symbol: Str
    price: Annotated[float, Field(ge=0, le=1e12)]
    sell_price: Annotated[float, Field(ge=0, le=1e12)] | None = None
    change_pct: Annotated[float, Field(ge=-100, le=1000)] | None = None
    volume: Annotated[float, Field(ge=0, le=1e15)] | None = None
    turnover: Amount | None = None
    as_of: datetime
    data_mode: Literal["manual", "delayed", "historical", "simulated"] = "manual"
    source: Short | None = None


class WatchlistIn(In):
    symbol: Annotated[str, Field(min_length=1, max_length=30)]
    note: Short | None = None


class FdRateIn(In):
    bank: Str
    bank_type: Literal["licensed_commercial_bank", "licensed_specialised_bank", "finance_company"] = "licensed_commercial_bank"
    tenure_months: Annotated[int, Field(ge=1, le=120)]
    rate_pct: Annotated[float, Field(ge=0, le=100)]
    monthly_rate_pct: Annotated[float, Field(ge=0, le=100)] | None = None
    min_deposit: Amount | None = None
    source_url: Annotated[str, Field(max_length=500, pattern=r"^https?://\S+$")]
    verified_at: datetime


class TaxRecordIn(In):
    company_id: Id | None = None
    kind: Literal["income", "apit", "vat", "wht", "payment", "other"]
    period: Annotated[str, Field(min_length=1, max_length=30)]
    amount: Amount
    status: Literal["estimate", "verified", "paid"] = "estimate"
    paid_on: date | None = None
    reference: Annotated[str, Field(max_length=100)] | None = None
    category: Annotated[str, Field(max_length=60)] | None = None
    notes: Text | None = None


class TaxDeadlineIn(In):
    title: Str
    kind: Literal["income", "apit", "vat", "wht", "other"] = "other"
    due_date: date
    source_url: Annotated[str, Field(max_length=500, pattern=r"^https?://")] | None = None
    is_verified: bool = False
    status: Literal["upcoming", "done"] = "upcoming"


class CompanyIn(In):
    name: Str
    registration_no: Annotated[str, Field(max_length=100)] | None = None
    tin: Annotated[str, Field(max_length=50)] | None = None
    industry: Annotated[str, Field(max_length=100)] | None = None
    currency: Currency = "LKR"
    branches: Text | None = None


class PartyIn(In):
    company_id: Id
    kind: Literal["customer", "supplier"]
    name: Str
    email: EmailStr | None = None
    phone: Annotated[str, Field(max_length=50)] | None = None


class InvoiceIn(In):
    company_id: Id
    party_id: Id | None = None
    number: Annotated[str, Field(min_length=1, max_length=50)]
    direction: Literal["receivable", "payable"]
    amount: Amount
    currency: Currency = "LKR"
    issue_date: date
    due_date: date | None = None
    status: Literal["draft", "sent", "paid", "void"] = "draft"
    approval_status: Literal["pending", "approved", "rejected"] = "approved"


class EmployeeIn(In):
    company_id: Id
    name: Str
    job_title: Annotated[str, Field(max_length=100)] | None = None
    monthly_salary: Amount = 0
    joined_on: date | None = None


class OpportunityIn(In):
    kind: Literal["business", "franchise", "property", "investment"]
    title: Str
    stage: Literal["lead", "contacted", "due_diligence", "offer", "closed", "dropped"] = "lead"
    listing_status: Literal["sample", "unverified", "verified"] = "unverified"
    asking_price: Amount | None = None
    location: Short | None = None
    source_url: Annotated[str, Field(max_length=500, pattern=r"^https?://")] | None = None
    seller_contact_id: Id | None = None
    notes: Text | None = None
