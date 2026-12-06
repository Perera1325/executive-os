"""Database schema. Every business table carries org_id (tenant isolation)."""
import uuid
from datetime import UTC, date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def uid() -> str:
    return uuid.uuid4().hex


def utcnow() -> datetime:
    return datetime.now(UTC)


Money = Numeric(18, 2)
DT = DateTime(timezone=True)


class OrgOwned:
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DT, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DT, default=utcnow, onupdate=utcnow)


class Organization(Base):
    __tablename__ = "organizations"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DT, default=utcnow)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    org_id: Mapped[str] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(200))
    password_hash: Mapped[str] = mapped_column(String(300))
    role: Mapped[str] = mapped_column(String(20))  # owner | secretary | accountant | admin
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    mfa_secret_enc: Mapped[str | None] = mapped_column(String(300), nullable=True)
    failed_logins: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DT, nullable=True)
    preferences: Mapped[dict] = mapped_column(JSON, default=dict)  # theme, language, dashboard widgets
    created_at: Mapped[datetime] = mapped_column(DT, default=utcnow)


class SessionRow(Base):
    __tablename__ = "sessions"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # sha256 of the cookie token
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DT, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DT)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(300), nullable=True)


class Company(OrgOwned, Base):
    __tablename__ = "companies"
    name: Mapped[str] = mapped_column(String(200))
    registration_no: Mapped[str | None] = mapped_column(String(100), nullable=True)
    tin: Mapped[str | None] = mapped_column(String(50), nullable=True)
    industry: Mapped[str | None] = mapped_column(String(100), nullable=True)
    currency: Mapped[str] = mapped_column(String(3), default="LKR")
    branches: Mapped[str | None] = mapped_column(Text, nullable=True)


class CompanyAccess(Base):
    """Grants a non-owner user access to one company's data."""
    __tablename__ = "company_access"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"), primary_key=True)


# ---------- Personal secretary ----------
class Task(OrgOwned, Base):
    __tablename__ = "tasks"
    title: Mapped[str] = mapped_column(String(200))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    due_at: Mapped[datetime | None] = mapped_column(DT, nullable=True)
    remind_at: Mapped[datetime | None] = mapped_column(DT, nullable=True)
    status: Mapped[str] = mapped_column(String(10), default="open")
    priority: Mapped[str] = mapped_column(String(10), default="normal")


class Appointment(OrgOwned, Base):
    __tablename__ = "appointments"
    title: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(20), default="meeting")  # meeting|visitor|travel|reservation|other
    start_at: Mapped[datetime] = mapped_column(DT, index=True)
    end_at: Mapped[datetime] = mapped_column(DT)
    location: Mapped[str | None] = mapped_column(String(300), nullable=True)
    attendees: Mapped[str | None] = mapped_column(Text, nullable=True)
    reminder_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    minutes_text: Mapped[str | None] = mapped_column(Text, nullable=True)  # meeting minutes
    status: Mapped[str] = mapped_column(String(12), default="confirmed")
    booking_status: Mapped[str] = mapped_column(String(20), default="not_applicable")  # prepared|confirmed_by_provider


class Contact(OrgOwned, Base):
    __tablename__ = "contacts"
    name: Mapped[str] = mapped_column(String(200))
    organisation: Mapped[str | None] = mapped_column(String(200), nullable=True)
    email: Mapped[str | None] = mapped_column(String(254), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    kind: Mapped[str] = mapped_column(String(20), default="general")  # general|visitor|seller|advisor
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class Note(OrgOwned, Base):
    __tablename__ = "notes"
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str | None] = mapped_column(Text, nullable=True)


class Notification(OrgOwned, Base):
    __tablename__ = "notifications"
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)


# ---------- Wealth ----------
class Asset(OrgOwned, Base):
    __tablename__ = "assets"
    category: Mapped[str] = mapped_column(String(30))  # bank_account|real_estate|vehicle|business_ownership|other
    name: Mapped[str] = mapped_column(String(200))
    value: Mapped[float] = mapped_column(Money, default=0)
    currency: Mapped[str] = mapped_column(String(3), default="LKR")
    as_of: Mapped[date | None] = mapped_column(Date, nullable=True)
    monthly_rental_income: Mapped[float | None] = mapped_column(Money, nullable=True)
    insurance_expiry: Mapped[date | None] = mapped_column(Date, nullable=True)
    next_maintenance_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class AssetValuation(OrgOwned, Base):
    __tablename__ = "asset_valuations"
    asset_id: Mapped[str] = mapped_column(ForeignKey("assets.id", ondelete="CASCADE"), index=True)
    value: Mapped[float] = mapped_column(Money)
    as_of: Mapped[date] = mapped_column(Date)


class Liability(OrgOwned, Base):
    __tablename__ = "liabilities"
    name: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(30), default="loan")
    balance: Mapped[float] = mapped_column(Money, default=0)
    currency: Mapped[str] = mapped_column(String(3), default="LKR")
    interest_rate: Mapped[float | None] = mapped_column(Numeric(7, 3), nullable=True)
    monthly_payment: Mapped[float | None] = mapped_column(Money, nullable=True)


class FixedDeposit(OrgOwned, Base):
    __tablename__ = "fixed_deposits"
    bank: Mapped[str] = mapped_column(String(200))
    principal: Mapped[float] = mapped_column(Money)
    rate_pct: Mapped[float] = mapped_column(Numeric(7, 3))
    start_date: Mapped[date] = mapped_column(Date)
    tenure_months: Mapped[int] = mapped_column(Integer)
    payout: Mapped[str] = mapped_column(String(10), default="maturity")  # maturity|monthly
    auto_renew: Mapped[bool] = mapped_column(Boolean, default=False)
    currency: Mapped[str] = mapped_column(String(3), default="LKR")
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)  # never store account numbers


class StockHolding(OrgOwned, Base):
    __tablename__ = "stock_holdings"
    symbol: Mapped[str] = mapped_column(String(30))
    company_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    quantity: Mapped[float] = mapped_column(Numeric(18, 4))
    avg_cost: Mapped[float] = mapped_column(Numeric(18, 4))


class UnitTrustHolding(OrgOwned, Base):
    __tablename__ = "unit_trust_holdings"
    fund_name: Mapped[str] = mapped_column(String(200))
    manager: Mapped[str | None] = mapped_column(String(200), nullable=True)
    risk_category: Mapped[str | None] = mapped_column(String(30), nullable=True)
    units: Mapped[float] = mapped_column(Numeric(18, 4))
    avg_cost_price: Mapped[float] = mapped_column(Numeric(18, 4))


class MarketQuote(OrgOwned, Base):
    """Manually entered market data. Always labelled with its data_mode and source."""
    __tablename__ = "market_quotes"
    kind: Mapped[str] = mapped_column(String(20))  # stock|index|unit_trust_nav
    symbol: Mapped[str] = mapped_column(String(200), index=True)
    price: Mapped[float] = mapped_column(Numeric(18, 4))
    sell_price: Mapped[float | None] = mapped_column(Numeric(18, 4), nullable=True)
    change_pct: Mapped[float | None] = mapped_column(Numeric(9, 4), nullable=True)
    volume: Mapped[float | None] = mapped_column(Numeric(18, 0), nullable=True)
    turnover: Mapped[float | None] = mapped_column(Money, nullable=True)
    as_of: Mapped[datetime] = mapped_column(DT)
    data_mode: Mapped[str] = mapped_column(String(12), default="manual")  # manual|delayed|historical|simulated
    source: Mapped[str | None] = mapped_column(String(300), nullable=True)


class WatchlistItem(OrgOwned, Base):
    __tablename__ = "watchlist"
    __table_args__ = (UniqueConstraint("org_id", "symbol"),)
    symbol: Mapped[str] = mapped_column(String(30))
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)


class FdRate(OrgOwned, Base):
    """Bank FD rates entered with a source link and verification time. None are pre-seeded."""
    __tablename__ = "fd_rates"
    bank: Mapped[str] = mapped_column(String(200))
    bank_type: Mapped[str] = mapped_column(String(30), default="licensed_commercial_bank")
    tenure_months: Mapped[int] = mapped_column(Integer)
    rate_pct: Mapped[float] = mapped_column(Numeric(7, 3))  # annual, interest at maturity
    monthly_rate_pct: Mapped[float | None] = mapped_column(Numeric(7, 3), nullable=True)
    min_deposit: Mapped[float | None] = mapped_column(Money, nullable=True)
    source_url: Mapped[str] = mapped_column(String(500))
    verified_at: Mapped[datetime] = mapped_column(DT)


# ---------- Tax ----------
class TaxRecord(OrgOwned, Base):
    __tablename__ = "tax_records"
    company_id: Mapped[str | None] = mapped_column(ForeignKey("companies.id", ondelete="SET NULL"), nullable=True, index=True)
    kind: Mapped[str] = mapped_column(String(20))  # income|apit|vat|wht|payment|other
    period: Mapped[str] = mapped_column(String(30))
    amount: Mapped[float] = mapped_column(Money)
    status: Mapped[str] = mapped_column(String(12), default="estimate")  # estimate|verified|paid
    paid_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    category: Mapped[str | None] = mapped_column(String(60), nullable=True)  # expense categorisation
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class TaxDeadline(OrgOwned, Base):
    __tablename__ = "tax_deadlines"
    title: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(20), default="other")
    due_date: Mapped[date] = mapped_column(Date, index=True)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)  # verified against an IRD source
    status: Mapped[str] = mapped_column(String(10), default="upcoming")


# ---------- Business ----------
class Party(OrgOwned, Base):
    __tablename__ = "parties"
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # customer|supplier
    name: Mapped[str] = mapped_column(String(200))
    email: Mapped[str | None] = mapped_column(String(254), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(50), nullable=True)


class Invoice(OrgOwned, Base):
    __tablename__ = "invoices"
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"), index=True)
    party_id: Mapped[str | None] = mapped_column(ForeignKey("parties.id", ondelete="SET NULL"), nullable=True)
    number: Mapped[str] = mapped_column(String(50))
    direction: Mapped[str] = mapped_column(String(12))  # receivable (revenue) | payable (expenditure)
    amount: Mapped[float] = mapped_column(Money)
    currency: Mapped[str] = mapped_column(String(3), default="LKR")
    issue_date: Mapped[date] = mapped_column(Date)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(10), default="draft")  # draft|sent|paid|void
    approval_status: Mapped[str] = mapped_column(String(10), default="approved")  # pending|approved|rejected


class Employee(OrgOwned, Base):
    __tablename__ = "employees"
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    job_title: Mapped[str | None] = mapped_column(String(100), nullable=True)
    monthly_salary: Mapped[float] = mapped_column(Money, default=0)
    joined_on: Mapped[date | None] = mapped_column(Date, nullable=True)


class Opportunity(OrgOwned, Base):
    __tablename__ = "opportunities"
    kind: Mapped[str] = mapped_column(String(20))  # business|franchise|property|investment
    title: Mapped[str] = mapped_column(String(200))
    stage: Mapped[str] = mapped_column(String(20), default="lead")  # lead|contacted|due_diligence|offer|closed|dropped
    listing_status: Mapped[str] = mapped_column(String(10), default="unverified")  # sample|unverified|verified
    asking_price: Mapped[float | None] = mapped_column(Money, nullable=True)
    location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    seller_contact_id: Mapped[str | None] = mapped_column(ForeignKey("contacts.id", ondelete="SET NULL"), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


# ---------- Documents ----------
class Document(OrgOwned, Base):
    __tablename__ = "documents"
    company_id: Mapped[str | None] = mapped_column(ForeignKey("companies.id", ondelete="SET NULL"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    category: Mapped[str] = mapped_column(String(30), default="other")
    tags: Mapped[str | None] = mapped_column(String(300), nullable=True)
    mime: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64))
    storage_key: Mapped[str] = mapped_column(String(100))
    allowed_roles: Mapped[list] = mapped_column(JSON, default=list)
    expires_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    uploaded_by: Mapped[str] = mapped_column(String(32))


# ---------- Assistant ----------
class Conversation(OrgOwned, Base):
    __tablename__ = "conversations"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200), default="New conversation")


class Message(OrgOwned, Base):
    __tablename__ = "messages"
    conversation_id: Mapped[str] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(10))  # user|assistant
    content: Mapped[str] = mapped_column(Text)


class PendingAction(OrgOwned, Base):
    """Consequential operations the assistant prepared; nothing runs until the user confirms."""
    __tablename__ = "pending_actions"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(40))
    summary: Mapped[str] = mapped_column(String(500))
    payload: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending|confirmed|cancelled
    decided_at: Mapped[datetime | None] = mapped_column(DT, nullable=True)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_org_created", "org_id", "created_at"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    org_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    user_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    action: Mapped[str] = mapped_column(String(60))
    resource: Mapped[str | None] = mapped_column(String(60), nullable=True)
    resource_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    detail: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DT, default=utcnow)
