"""Pure financial calculators. All outputs are estimates and say so."""
import json
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

D = Decimal
_SLABS = Path(__file__).resolve().parent.parent / "config_data" / "tax_slabs.json"


def q2(x: Decimal) -> float:
    return float(x.quantize(D("0.01"), rounding=ROUND_HALF_UP))


def add_months(d: date, months: int) -> date:
    y, m = divmod(d.month - 1 + months, 12)
    year, month = d.year + y, m + 1
    # clamp day to the length of the target month
    for day in (d.day, 30, 29, 28):
        try:
            return date(year, month, day)
        except ValueError:
            continue
    raise ValueError("invalid date")


def fd_calculate(principal: float, rate_pct: float, tenure_months: int, payout: str = "maturity",
                 monthly_rate_pct: float | None = None, ait_pct: float = 0.0) -> dict:
    """Simple interest, as Sri Lankan banks quote FD rates.

    payout='maturity': interest accrues for the tenure and is paid at the end at rate_pct (p.a.).
    payout='monthly': interest is paid monthly at monthly_rate_pct (or rate_pct if not given).
    AIT (withholding on interest) is applied when ait_pct > 0.
    """
    p = D(str(principal))
    rate = D(str(monthly_rate_pct if payout == "monthly" and monthly_rate_pct is not None else rate_pct))
    gross = p * rate / 100 * D(tenure_months) / 12
    ait = gross * D(str(ait_pct)) / 100
    net = gross - ait
    return {
        "principal": q2(p),
        "rate_pct_used": float(rate),
        "tenure_months": tenure_months,
        "payout": payout,
        "gross_interest": q2(gross),
        "ait_pct": ait_pct,
        "ait": q2(ait),
        "net_interest": q2(net),
        "monthly_gross_interest": q2(gross / tenure_months) if payout == "monthly" else None,
        "maturity_value_gross": q2(p + gross) if payout == "maturity" else q2(p),
        "maturity_value_net_of_ait": q2(p + net) if payout == "maturity" else q2(p),
        "is_estimate": True,
        "assumptions": "Simple interest; rate as entered. Actual bank terms, day-count and tax treatment may differ.",
    }


def load_tax_config() -> dict:
    return json.loads(_SLABS.read_text())


def income_tax_estimate(annual_income: float) -> dict:
    cfg = load_tax_config()
    income = D(str(annual_income))
    relief = D(str(cfg["personal_relief"]))
    taxable = max(D(0), income - relief)
    remaining = taxable
    total = D(0)
    rows = []
    for slab in cfg["slabs"]:
        if remaining <= 0:
            break
        width = remaining if slab["up_to"] is None else min(remaining, D(str(slab["up_to"])))
        tax = width * D(str(slab["rate"]))
        rows.append({"amount": q2(width), "rate": slab["rate"], "tax": q2(tax)})
        total += tax
        remaining -= width
    return {
        "annual_income": q2(income),
        "personal_relief": q2(relief),
        "taxable_income": q2(taxable),
        "tax": q2(total),
        "monthly_apit_equivalent": q2(total / 12),
        "effective_rate": float((total / income).quantize(D("0.0001"))) if income > 0 else 0.0,
        "breakdown": rows,
        "year_of_assessment": cfg["year_of_assessment"],
        "source": cfg["source"],
        "source_url": cfg["source_url"],
        "last_checked": cfg["last_checked"],
        "status": "estimate",
        "caveat": cfg["caveat"],
    }


def business_valuation(annual_earnings: float, net_assets: float, multiple_low: float, multiple_mid: float,
                       multiple_high: float) -> dict:
    e = D(str(annual_earnings))
    na = D(str(net_assets))
    return {
        "earnings_multiple": {
            "low": q2(e * D(str(multiple_low))),
            "mid": q2(e * D(str(multiple_mid))),
            "high": q2(e * D(str(multiple_high))),
            "multiples_used": [multiple_low, multiple_mid, multiple_high],
        },
        "asset_based": q2(na),
        "is_estimate": True,
        "note": "Multiples are inputs you choose (use comparable transactions); they are not market data.",
    }


DUE_DILIGENCE = [
    {"area": "Legal", "items": ["Company registration and constitutional documents", "Ownership and share register",
                                "Material contracts and change-of-control clauses", "Litigation and regulatory notices",
                                "Licences and permits", "Intellectual property ownership"]},
    {"area": "Financial", "items": ["3-5 years audited financial statements", "Management accounts and budgets",
                                    "Debt, guarantees and encumbrances", "Quality of earnings and one-off items",
                                    "Working capital and cash conversion", "Related-party transactions"]},
    {"area": "Tax", "items": ["TIN and filing history (income tax, VAT, APIT, WHT)", "Outstanding assessments or disputes",
                              "Tax clearance status", "Tax losses and incentives"]},
    {"area": "Commercial", "items": ["Customer concentration", "Supplier dependence", "Market position and competitors",
                                     "Pipeline and order book"]},
    {"area": "People", "items": ["Key-person dependence", "Employment contracts and EPF/ETF compliance",
                                  "Pending labour claims", "Payroll and benefits liabilities"]},
    {"area": "Assets & Operations", "items": ["Title deeds and property leases", "Plant, equipment and vehicles condition",
                                              "Insurance coverage", "IT systems and data protection"]},
]
