"""Wealth, fixed-deposit, market, unit-trust, tax, business and acquisition computed endpoints."""
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..crud import check_company_access
from ..db import get_db
from ..deps import audit, require
from ..models import Company, Employee, FdRate, Invoice, MarketQuote, User
from ..schemas import Amount, In
from ..services import finance, market, rates, wealth
from ..services.dashboard import local_now

router = APIRouter()
STALE_DAYS = 30


# ---------- Wealth ----------
@router.get("/wealth/summary", tags=["wealth"])
def wealth_summary(user: User = Depends(require("wealth", "r")), db: Session = Depends(get_db)):
    return wealth.wealth_summary(db, user.org_id, rates.lkr_map())


@router.get("/wealth/report", tags=["wealth"])
def wealth_report(user: User = Depends(require("wealth", "r")), db: Session = Depends(get_db)):
    """Point-in-time report built from manual entries."""
    return {"as_of": local_now().isoformat(), "summary": wealth.wealth_summary(db, user.org_id, rates.lkr_map()),
            "fixed_deposits": wealth.fd_positions(db, user.org_id),
            "shares": wealth.stock_positions(db, user.org_id),
            "unit_trusts": wealth.unit_trust_positions(db, user.org_id),
            "reminders": wealth.expiring(db, user.org_id, 90)}


# ---------- Fixed deposits ----------
class FdCalcIn(In):
    principal: Amount
    rate_pct: float = Field(ge=0, le=100)
    tenure_months: int = Field(ge=1, le=120)
    payout: Literal["maturity", "monthly"] = "maturity"
    monthly_rate_pct: float | None = Field(None, ge=0, le=100)
    ait_pct: float = Field(0, ge=0, le=100)


@router.post("/fd/calculate", tags=["fixed-deposits"])
def fd_calculate(body: FdCalcIn, user: User = Depends(require("fd_rates", "r"))):
    return finance.fd_calculate(**body.model_dump())


@router.get("/fd/compare", tags=["fixed-deposits"])
def fd_compare(amount: float = Query(..., ge=0, le=1e15), tenure_months: int = Query(..., ge=1, le=120),
               payout: Literal["maturity", "monthly"] = "maturity", ait_pct: float = Query(0, ge=0, le=100),
               user: User = Depends(require("fd_rates", "r")), db: Session = Depends(get_db)):
    """Compares only rates your organisation has entered, each with its source and verification time."""
    now = datetime.now(UTC)
    rows = db.scalars(select(FdRate).where(FdRate.org_id == user.org_id, FdRate.tenure_months == tenure_months)).all()
    out = []
    for r in rows:
        if payout == "monthly" and r.monthly_rate_pct is None:
            continue
        if r.min_deposit is not None and amount < float(r.min_deposit):
            continue
        calc = finance.fd_calculate(amount, float(r.rate_pct), tenure_months, payout,
                                    float(r.monthly_rate_pct) if r.monthly_rate_pct is not None else None, ait_pct)
        out.append({"bank": r.bank, "bank_type": r.bank_type, "source_url": r.source_url, "verified_at": r.verified_at,
                    "stale": (now - r.verified_at) > timedelta(days=STALE_DAYS),
                    "min_deposit": float(r.min_deposit) if r.min_deposit is not None else None, **calc})
    out.sort(key=lambda x: -x["net_interest"])
    return {"results": out, "count": len(out),
            "note": "Rates are those you entered; re-verify with the bank before depositing. 'stale' = verified over 30 days ago."}


@router.get("/fd/history", tags=["fixed-deposits"])
def fd_rate_history(bank: str = Query(..., max_length=200), tenure_months: int = Query(..., ge=1, le=120),
                    user: User = Depends(require("fd_rates", "r")), db: Session = Depends(get_db)):
    rows = db.scalars(select(FdRate).where(FdRate.org_id == user.org_id, FdRate.bank == bank,
                                           FdRate.tenure_months == tenure_months).order_by(FdRate.verified_at)).all()
    return [{"verified_at": r.verified_at, "rate_pct": float(r.rate_pct), "source_url": r.source_url} for r in rows]


@router.get("/fd/maturities", tags=["fixed-deposits"])
def fd_maturities(days: int = Query(90, ge=1, le=3650), user: User = Depends(require("wealth", "r")),
                  db: Session = Depends(get_db)):
    return wealth.upcoming_maturities(db, user.org_id, days)


# ---------- Markets ----------
@router.get("/markets/reference", tags=["markets"])
def markets_reference(user: User = Depends(require("markets", "r"))):
    """Reference USD/LKR (and other) rates and gold price, each with source, mode and timestamp."""
    return rates.reference()


@router.get("/markets/status", tags=["markets"])
def markets_status(user: User = Depends(require("markets", "r"))):
    return market.provider_statuses()


@router.get("/markets/snapshot", tags=["markets"])
def markets_snapshot(user: User = Depends(require("markets", "r")), db: Session = Depends(get_db)):
    prov = market.active_provider()
    rows = prov.latest(db, user.org_id, ("index", "stock"))
    stocks = [r for r in rows if r["kind"] == "stock"]
    movers = [r for r in stocks if r["change_pct"] is not None]
    return {"provider": prov.status(), "indices": [r for r in rows if r["kind"] == "index"],
            "gainers": sorted([r for r in movers if r["change_pct"] > 0], key=lambda r: -r["change_pct"])[:10],
            "losers": sorted([r for r in movers if r["change_pct"] < 0], key=lambda r: r["change_pct"])[:10],
            "most_active": sorted([r for r in stocks if r["volume"]], key=lambda r: -r["volume"])[:10],
            "total_turnover": sum(r["turnover"] or 0 for r in stocks),
            "market_status": "unknown (no live feed connected)"}


@router.get("/markets/history", tags=["markets"])
def markets_history(symbol: str = Query(..., max_length=200), days: int = Query(365, ge=1, le=3650),
                    user: User = Depends(require("markets", "r")), db: Session = Depends(get_db)):
    since = datetime.now(UTC) - timedelta(days=days)
    rows = db.scalars(select(MarketQuote).where(MarketQuote.org_id == user.org_id, MarketQuote.symbol == symbol,
                                                MarketQuote.as_of >= since).order_by(MarketQuote.as_of)).all()
    return [{"as_of": r.as_of, "price": float(r.price), "data_mode": r.data_mode, "source": r.source} for r in rows]


@router.get("/markets/portfolio", tags=["markets"])
def markets_portfolio(user: User = Depends(require("wealth", "r")), db: Session = Depends(get_db)):
    pos = wealth.stock_positions(db, user.org_id)
    cost = sum(p["cost"] for p in pos)
    priced = [p for p in pos if p["pnl"] is not None]
    return {"positions": pos, "total_cost": round(cost, 2), "total_value": round(sum(p["value"] for p in pos), 2),
            "total_pnl_priced_positions": round(sum(p["pnl"] for p in priced), 2),
            "note": "P&L is computed from manually entered quotes only; unpriced positions are carried at cost."}


@router.get("/unit-trusts/positions", tags=["unit-trusts"])
def ut_positions(user: User = Depends(require("wealth", "r")), db: Session = Depends(get_db)):
    return wealth.unit_trust_positions(db, user.org_id)


@router.get("/unit-trusts/performance", tags=["unit-trusts"])
def ut_performance(days: int = Query(365, ge=1, le=3650), user: User = Depends(require("markets", "r")),
                   db: Session = Depends(get_db)):
    """Return between the first and last NAV entry in the window, for each fund with 2+ NAV entries."""
    since = datetime.now(UTC) - timedelta(days=days)
    rows = db.scalars(select(MarketQuote).where(MarketQuote.org_id == user.org_id, MarketQuote.kind == "unit_trust_nav",
                                                MarketQuote.as_of >= since).order_by(MarketQuote.as_of)).all()
    by: dict[str, list[MarketQuote]] = {}
    for r in rows:
        by.setdefault(r.symbol, []).append(r)
    out = []
    for fund, qs in by.items():
        if len(qs) < 2:
            continue
        first, last = qs[0], qs[-1]
        out.append({"fund": fund, "from": first.as_of, "to": last.as_of, "first_nav": float(first.price),
                    "last_nav": float(last.price), "return_pct": round((float(last.price) / float(first.price) - 1) * 100, 2),
                    "points": len(qs), "data_modes": sorted({q.data_mode for q in qs}),
                    "note": "Price return only (NAV change); distributions not included."})
    return sorted(out, key=lambda x: -x["return_pct"])


# ---------- Tax ----------
class TaxEstimateIn(In):
    annual_income: Amount


@router.get("/tax/config", tags=["tax"])
def tax_config(user: User = Depends(require("tax", "r"))):
    return finance.load_tax_config()


@router.post("/tax/estimate", tags=["tax"])
def tax_estimate(body: TaxEstimateIn, user: User = Depends(require("tax", "r"))):
    return finance.income_tax_estimate(body.annual_income)


# ---------- Business ----------
@router.get("/companies/{company_id}/summary", tags=["companies"])
def company_summary(company_id: str, user: User = Depends(require("business", "r")), db: Session = Depends(get_db)):
    check_company_access(db, user, company_id, True)
    co = db.get(Company, company_id)

    def total(direction: str, *status):
        stmt = select(func.coalesce(func.sum(Invoice.amount), 0)).where(
            Invoice.org_id == user.org_id, Invoice.company_id == company_id, Invoice.direction == direction,
            Invoice.status != "void", Invoice.approval_status == "approved")
        if status:
            stmt = stmt.where(Invoice.status.in_(status))
        return float(db.scalar(stmt) or 0)

    emp = db.execute(select(func.count(), func.coalesce(func.sum(Employee.monthly_salary), 0)).where(
        Employee.org_id == user.org_id, Employee.company_id == company_id)).one()
    revenue, spend = total("receivable"), total("payable")
    return {"company": {"id": co.id, "name": co.name, "currency": co.currency},  # type: ignore[union-attr]
            "revenue_invoiced": revenue, "expenditure_invoiced": spend, "net_invoiced": revenue - spend,
            "receivables_outstanding": total("receivable", "draft", "sent"),
            "payables_outstanding": total("payable", "draft", "sent"),
            "headcount": emp[0], "monthly_payroll": float(emp[1]),
            "basis": "Invoice records only (approved, non-void); not a full ledger."}


@router.post("/invoices/{invoice_id}/decision", tags=["invoices"])
def invoice_decision(invoice_id: str, request: Request, decision: Literal["approve", "reject"] = Query(...),
                     user: User = Depends(require("business", "w")), db: Session = Depends(get_db)):
    if user.role != "owner":
        raise HTTPException(403, "Only the owner can approve or reject")
    inv = db.get(Invoice, invoice_id)
    if not inv or inv.org_id != user.org_id:
        raise HTTPException(404, "Not found")
    inv.approval_status = "approved" if decision == "approve" else "rejected"
    audit(db, user, f"invoices.{decision}", "invoices", inv.id, request=request)
    db.commit()
    return {"id": inv.id, "approval_status": inv.approval_status}


# ---------- Acquisition ----------
class ValuationIn(In):
    annual_earnings: float = Field(ge=-1e15, le=1e15)
    net_assets: float = Field(ge=-1e15, le=1e15)
    multiple_low: float = Field(gt=0, le=100)
    multiple_mid: float = Field(gt=0, le=100)
    multiple_high: float = Field(gt=0, le=100)


@router.post("/acquisition/valuation", tags=["acquisition"])
def valuation(body: ValuationIn, user: User = Depends(require("acquisition", "r"))):
    return finance.business_valuation(**body.model_dump())


@router.get("/acquisition/due-diligence", tags=["acquisition"])
def due_diligence(user: User = Depends(require("acquisition", "r"))):
    return finance.DUE_DILIGENCE
