from datetime import UTC, date, datetime, timedelta

from app.services import finance

from .conftest import register

T = "/api/v1"


def test_fd_calculation_simple_interest_with_and_without_ait():
    r = finance.fd_calculate(1_000_000, 10, 12)
    assert r["gross_interest"] == 100_000 and r["maturity_value_gross"] == 1_100_000
    r = finance.fd_calculate(1_000_000, 10, 12, ait_pct=10)
    assert r["ait"] == 10_000 and r["net_interest"] == 90_000 and r["maturity_value_net_of_ait"] == 1_090_000
    m = finance.fd_calculate(1_200_000, 9, 12, "monthly", monthly_rate_pct=8.5)
    assert m["monthly_gross_interest"] == 8_500 and m["rate_pct_used"] == 8.5
    assert r["is_estimate"] is True


def test_income_tax_estimate_matches_2025_26_slabs():
    assert finance.income_tax_estimate(1_800_000)["tax"] == 0
    assert finance.income_tax_estimate(2_800_000)["tax"] == 60_000
    # 3.5M: taxable 1.7M = 1.0M@6% + 0.5M@18% + 0.2M@24%
    e = finance.income_tax_estimate(3_500_000)
    assert e["tax"] == 198_000 and e["status"] == "estimate" and e["source_url"].startswith("https://")
    # 10M: taxable 8.2M = 60k + 90k + 120k + 150k + (8.2M-2.5M... balance 5.7M@36%)
    assert finance.income_tax_estimate(10_000_000)["tax"] == 60_000 + 90_000 + 120_000 + 150_000 + 5_700_000 * 0.36


def test_add_months_clamps_month_end():
    assert finance.add_months(date(2026, 1, 31), 1) == date(2026, 2, 28)
    assert finance.add_months(date(2026, 11, 15), 3) == date(2027, 2, 15)


def test_fd_compare_uses_only_entered_rates_with_sources_and_flags_stale():
    c = register()
    assert c.get(f"{T}/fd/compare?amount=1000000&tenure_months=12").json()["results"] == []  # nothing fabricated
    now = datetime.now(UTC)
    base = {"tenure_months": 12, "source_url": "https://bank.example/rates"}
    c.post(f"{T}/fd-rates", json={**base, "bank": "Fresh Bank", "rate_pct": 9, "verified_at": now.isoformat()})
    c.post(f"{T}/fd-rates", json={**base, "bank": "Old Bank", "rate_pct": 11, "min_deposit": 5_000_000,
                                  "verified_at": (now - timedelta(days=60)).isoformat()})
    c.post(f"{T}/fd-rates", json={**base, "bank": "Stale Bank", "rate_pct": 10,
                                  "verified_at": (now - timedelta(days=45)).isoformat()})
    res = c.get(f"{T}/fd/compare?amount=1000000&tenure_months=12").json()["results"]
    assert [r["bank"] for r in res] == ["Stale Bank", "Fresh Bank"]  # Old Bank excluded: min deposit
    assert res[0]["stale"] is True and res[1]["stale"] is False and res[0]["source_url"]
    assert c.post(f"{T}/fd-rates", json={**base, "bank": "B", "rate_pct": 9, "verified_at": "2026-01-01T00:00:00",
                                          }).status_code == 422  # naive datetime refused
    assert c.post(f"{T}/fd-rates", json={"bank": "B", "tenure_months": 12, "rate_pct": 9, "source_url": "javascript:alert(1)",
                                         "verified_at": now.isoformat()}).status_code == 422


def test_net_worth_foreign_currency_and_valuation_basis():
    c = register()
    c.post(f"{T}/assets", json={"category": "bank_account", "name": "Savings", "value": 1_000_000})
    c.post(f"{T}/assets", json={"category": "real_estate", "name": "Land", "value": 9_000_000})
    c.post(f"{T}/assets", json={"category": "bank_account", "name": "USD acct", "value": 5_000, "currency": "USD"})
    c.post(f"{T}/liabilities", json={"name": "Loan", "balance": 2_500_000})
    c.post(f"{T}/fixed-deposits", json={"bank": "X", "principal": 500_000, "rate_pct": 9, "start_date": str(date.today()),
                                        "tenure_months": 6})
    c.post(f"{T}/stock-holdings", json={"symbol": "ABC.N0000", "quantity": 100, "avg_cost": 50})
    s = c.get(f"{T}/wealth/summary").json()
    assert s["total_assets"] == 1_000_000 + 9_000_000 + 500_000 + 5_000  # shares at cost (no quote)
    assert s["net_worth"] == s["total_assets"] - 2_500_000
    assert s["foreign_currency_excluded"] == {"USD": 5000.0}
    assert any("valued at cost" in n for n in s["notes"])
    # entering a quote re-values the position and labels the data mode
    c.post(f"{T}/market-quotes", json={"kind": "stock", "symbol": "ABC.N0000", "price": 60,
                                       "as_of": datetime.now(UTC).isoformat(), "data_mode": "delayed", "source": "broker screen"})
    p = c.get(f"{T}/markets/portfolio").json()
    pos = p["positions"][0]
    assert pos["value"] == 6000 and pos["pnl"] == 1000 and pos["data_mode"] == "delayed"
    assert c.get(f"{T}/wealth/summary").json()["total_assets"] == s["total_assets"] + 1000


def test_markets_never_pretend_to_be_live():
    c = register()
    snap = c.get(f"{T}/markets/snapshot").json()
    assert snap["provider"]["live"] is False and "no live feed" in snap["market_status"]
    states = {p["provider"]: p["state"] for p in c.get(f"{T}/markets/status").json()}
    assert states == {"manual": "active", "cse_licensed": "pending_integration"}
    now = datetime.now(UTC)
    for sym, chg, vol in (("AAA", 2.5, 1000), ("BBB", -3.1, 5000), ("CCC", 0.4, 200)):
        c.post(f"{T}/market-quotes", json={"kind": "stock", "symbol": sym, "price": 10, "change_pct": chg, "volume": vol,
                                           "as_of": now.isoformat(), "data_mode": "simulated"})
    snap = c.get(f"{T}/markets/snapshot").json()
    assert [g["symbol"] for g in snap["gainers"]] == ["AAA", "CCC"] and snap["losers"][0]["symbol"] == "BBB"
    assert snap["most_active"][0]["symbol"] == "BBB" and snap["gainers"][0]["data_mode"] == "simulated"


def test_unit_trust_performance_from_entered_navs():
    c = register()
    now = datetime.now(UTC)
    for days, nav in ((300, 20.0), (100, 21.0), (1, 22.0)):
        c.post(f"{T}/market-quotes", json={"kind": "unit_trust_nav", "symbol": "Fund A", "price": nav,
                                           "as_of": (now - timedelta(days=days)).isoformat(), "data_mode": "manual"})
    perf = c.get(f"{T}/unit-trusts/performance?days=365").json()
    assert perf[0]["fund"] == "Fund A" and perf[0]["return_pct"] == 10.0 and perf[0]["points"] == 3


def test_company_summary_and_valuation_and_tax_endpoints():
    c = register()
    co = c.post(f"{T}/companies", json={"name": "Co"}).json()
    base = {"company_id": co["id"], "issue_date": "2026-01-01", "status": "sent"}
    c.post(f"{T}/invoices", json={**base, "number": "1", "direction": "receivable", "amount": 1000})
    c.post(f"{T}/invoices", json={**base, "number": "2", "direction": "payable", "amount": 400})
    c.post(f"{T}/invoices", json={**base, "number": "3", "direction": "receivable", "amount": 999, "approval_status": "pending"})
    c.post(f"{T}/employees", json={"company_id": co["id"], "name": "E", "monthly_salary": 150000})
    s = c.get(f"{T}/companies/{co['id']}/summary").json()
    assert s["revenue_invoiced"] == 1000 and s["expenditure_invoiced"] == 400 and s["monthly_payroll"] == 150000
    v = c.post(f"{T}/acquisition/valuation", json={"annual_earnings": 10_000_000, "net_assets": 20_000_000,
                                                    "multiple_low": 3, "multiple_mid": 4, "multiple_high": 5}).json()
    assert v["earnings_multiple"]["mid"] == 40_000_000 and v["asset_based"] == 20_000_000 and v["is_estimate"]
    assert len(c.get(f"{T}/acquisition/due-diligence").json()) >= 5
    assert c.post(f"{T}/tax/estimate", json={"annual_income": 2_800_000}).json()["tax"] == 60_000
    assert c.get(f"{T}/tax/config").json()["year_of_assessment"] == "2025/2026"
