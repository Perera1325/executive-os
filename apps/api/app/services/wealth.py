from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import (
    Asset,
    FixedDeposit,
    Liability,
    MarketQuote,
    StockHolding,
    UnitTrustHolding,
)
from .finance import add_months


def _latest_quote(db: Session, org_id: str, kind: str, symbol: str) -> MarketQuote | None:
    return db.scalars(select(MarketQuote).where(MarketQuote.org_id == org_id, MarketQuote.kind == kind,
                                                MarketQuote.symbol == symbol)
                      .order_by(MarketQuote.as_of.desc())).first()


def stock_positions(db: Session, org_id: str) -> list[dict]:
    out = []
    for h in db.scalars(select(StockHolding).where(StockHolding.org_id == org_id)):
        qt = _latest_quote(db, org_id, "stock", h.symbol)
        cost = float(h.quantity) * float(h.avg_cost)
        value = float(h.quantity) * float(qt.price) if qt else cost
        out.append({"id": h.id, "symbol": h.symbol, "company_name": h.company_name, "quantity": float(h.quantity),
                    "avg_cost": float(h.avg_cost), "cost": q2_f(cost), "value": q2_f(value),
                    "pnl": q2_f(value - cost) if qt else None,
                    "pnl_pct": round((value - cost) / cost * 100, 2) if qt and cost else None,
                    "price": float(qt.price) if qt else None,
                    "price_as_of": qt.as_of if qt else None, "data_mode": qt.data_mode if qt else None,
                    "valuation_basis": "manual quote" if qt else "cost (no quote entered)"})
    return out


def unit_trust_positions(db: Session, org_id: str) -> list[dict]:
    out = []
    for h in db.scalars(select(UnitTrustHolding).where(UnitTrustHolding.org_id == org_id)):
        qt = _latest_quote(db, org_id, "unit_trust_nav", h.fund_name)
        cost = float(h.units) * float(h.avg_cost_price)
        price = float(qt.sell_price if qt and qt.sell_price is not None else qt.price) if qt else None
        value = float(h.units) * price if price is not None else cost
        out.append({"id": h.id, "fund_name": h.fund_name, "manager": h.manager, "risk_category": h.risk_category,
                    "units": float(h.units), "avg_cost_price": float(h.avg_cost_price), "cost": q2_f(cost),
                    "value": q2_f(value), "pnl": q2_f(value - cost) if qt else None,
                    "pnl_pct": round((value - cost) / cost * 100, 2) if qt and cost else None,
                    "price": price, "price_as_of": qt.as_of if qt else None,
                    "data_mode": qt.data_mode if qt else None,
                    "valuation_basis": "manual NAV (sell price)" if qt else "cost (no NAV entered)"})
    return out


def q2_f(x: float) -> float:
    return round(x, 2)


def fd_positions(db: Session, org_id: str, today: date | None = None) -> list[dict]:
    today = today or date.today()
    out = []
    for fd in db.scalars(select(FixedDeposit).where(FixedDeposit.org_id == org_id)):
        maturity = add_months(fd.start_date, fd.tenure_months)
        out.append({"id": fd.id, "bank": fd.bank, "principal": float(fd.principal), "rate_pct": float(fd.rate_pct),
                    "currency": fd.currency, "start_date": fd.start_date, "maturity_date": maturity,
                    "days_to_maturity": (maturity - today).days, "payout": fd.payout, "auto_renew": fd.auto_renew})
    return sorted(out, key=lambda x: x["maturity_date"])


def upcoming_maturities(db: Session, org_id: str, days: int = 90, today: date | None = None) -> list[dict]:
    today = today or date.today()
    return [p for p in fd_positions(db, org_id, today) if 0 <= p["days_to_maturity"] <= days]


def wealth_summary(db: Session, org_id: str, fx: dict[str, float] | None = None) -> dict:
    """LKR net worth.

    Without `fx`, foreign-currency items are listed separately and excluded from the totals (no rate assumed).
    With `fx` (LKR per 1 unit of each currency, from services.rates), they are converted at that rate and the
    exposure to each currency is reported.
    """
    cats: dict[str, float] = {}
    foreign: dict[str, float] = {}
    notes: list[str] = []
    fx = fx or {}
    fx_assets: dict[str, float] = {}
    fx_liabs: dict[str, float] = {}

    def add_foreign(cur: str, amount: float, category: str) -> None:
        if cur in fx:
            fx_assets[cur] = fx_assets.get(cur, 0) + amount
            cats[category] = cats.get(category, 0) + amount * fx[cur]
        else:
            foreign[cur] = foreign.get(cur, 0) + amount

    for a in db.scalars(select(Asset).where(Asset.org_id == org_id)):
        if a.currency == "LKR":
            cats[a.category] = cats.get(a.category, 0) + float(a.value)
        else:
            add_foreign(a.currency, float(a.value), a.category)
    for fd in fd_positions(db, org_id):
        if fd["currency"] == "LKR":
            cats["fixed_deposits"] = cats.get("fixed_deposits", 0) + fd["principal"]
        else:
            add_foreign(fd["currency"], fd["principal"], "fixed_deposits")
    stocks = stock_positions(db, org_id)
    if stocks:
        cats["shares"] = sum(s["value"] for s in stocks)
        if any(s["price"] is None for s in stocks):
            notes.append("Some shares are valued at cost because no quote has been entered.")
        notes.append("Share values use manually entered quotes (not live market data).")
    uts = unit_trust_positions(db, org_id)
    if uts:
        cats["unit_trusts"] = sum(u["value"] for u in uts)
        if any(u["price"] is None for u in uts):
            notes.append("Some unit trusts are valued at cost because no NAV has been entered.")

    liabilities_lkr = 0.0
    for liab in db.scalars(select(Liability).where(Liability.org_id == org_id)):
        if liab.currency == "LKR":
            liabilities_lkr += float(liab.balance)
        elif liab.currency in fx:
            fx_liabs[liab.currency] = fx_liabs.get(liab.currency, 0) + float(liab.balance)
            liabilities_lkr += float(liab.balance) * fx[liab.currency]
        else:
            foreign[f"liability_{liab.currency}"] = foreign.get(f"liability_{liab.currency}", 0) + float(liab.balance)
    if foreign:
        notes.append("Foreign-currency items without an exchange rate are excluded from the LKR totals.")
    exposure = []
    for cur in sorted(set(fx_assets) | set(fx_liabs)):
        net = fx_assets.get(cur, 0) - fx_liabs.get(cur, 0)
        exposure.append({"currency": cur, "assets": round(fx_assets.get(cur, 0), 2),
                         "liabilities": round(fx_liabs.get(cur, 0), 2), "net": round(net, 2),
                         "lkr_rate": fx[cur], "net_lkr": round(net * fx[cur], 2),
                         "net_worth_change_if_lkr_weakens_1pct": round(net * fx[cur] * 0.01, 2)})
    if exposure:
        notes.append("Foreign-currency items are converted at a daily reference rate, not a bank rate.")

    total_assets = sum(cats.values())
    allocation = [{"category": k, "value": round(v, 2), "pct": round(v / total_assets * 100, 1) if total_assets else 0}
                  for k, v in sorted(cats.items(), key=lambda kv: -kv[1])]
    return {"currency": "LKR", "total_assets": round(total_assets, 2), "total_liabilities": round(liabilities_lkr, 2),
            "net_worth": round(total_assets - liabilities_lkr, 2), "allocation": allocation,
            "foreign_currency_excluded": {k: round(v, 2) for k, v in foreign.items()},
            "fx_exposure": exposure,
            "notes": notes, "basis": "Manual entries; not verified against bank or broker records."}


def expiring(db: Session, org_id: str, days: int = 60, today: date | None = None) -> list[dict]:
    """Insurance and maintenance reminders from assets."""
    today = today or date.today()
    horizon = today + timedelta(days=days)
    out = []
    for a in db.scalars(select(Asset).where(Asset.org_id == org_id)):
        if a.insurance_expiry and today <= a.insurance_expiry <= horizon:
            out.append({"asset": a.name, "what": "insurance expires", "date": a.insurance_expiry})
        if a.next_maintenance_on and today <= a.next_maintenance_on <= horizon:
            out.append({"asset": a.name, "what": "maintenance due", "date": a.next_maintenance_on})
    return sorted(out, key=lambda x: x["date"])
