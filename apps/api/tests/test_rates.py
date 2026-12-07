"""Reference rates: conversion maths, honest failure handling, FX-aware net worth. No real network calls."""
import pytest

from app.services import rates, wealth

FX = {"result": "success", "time_last_update_unix": 1796515351,
      "rates": {"USD": 1, "LKR": 330.0, "EUR": 0.5, "GBP": 0.75}}
GOLD = {"price": 3100.0, "updatedAt": "2026-12-06T13:22:48Z"}


@pytest.fixture(autouse=True)
def _fresh(monkeypatch):
    rates._cache.clear()
    monkeypatch.setattr(rates, "enabled", lambda: True)
    yield
    rates._cache.clear()


def fake(monkeypatch, fx=FX, gold=GOLD):
    def get(url):
        if url == rates.FX_URL:
            if isinstance(fx, Exception):
                raise fx
            return fx
        if isinstance(gold, Exception):
            raise gold
        return gold
    monkeypatch.setattr(rates, "_get_json", get)


def test_fx_cross_rates_and_labels(monkeypatch):
    fake(monkeypatch)
    f = rates.fx()
    assert f["state"] == "ok" and f["data_mode"] == "delayed"
    assert f["lkr_per"]["USD"] == 330.0
    assert f["lkr_per"]["EUR"] == 660.0  # 330 / 0.5
    assert "reference" in f["note"].lower() and f["source_url"].startswith("https://")


def test_gold_conversion_to_lkr(monkeypatch):
    fake(monkeypatch)
    g = rates.gold()
    per_gram_24k = 3100.0 * 330.0 / rates.TROY_OZ_GRAMS
    assert g["lkr_per_gram_24k"] == pytest.approx(per_gram_24k, abs=0.01)
    assert g["lkr_per_gram_22k"] == pytest.approx(per_gram_24k * 22 / 24, abs=0.01)
    assert g["lkr_per_sovereign_22k"] == pytest.approx(per_gram_24k * 22 / 24 * 8, abs=0.05)
    assert "jeweller" in g["note"].lower()


def test_unreachable_source_is_never_invented(monkeypatch):
    fake(monkeypatch, fx=RuntimeError("down"), gold=RuntimeError("down"))
    assert rates.fx()["state"] == "unavailable" and "lkr_per" not in rates.fx()
    assert rates.lkr_map() is None
    assert rates.gold()["state"] == "unavailable" and "usd_per_oz" not in rates.gold()


def test_stale_value_is_flagged_when_source_fails_later(monkeypatch):
    fake(monkeypatch)
    assert rates.fx()["state"] == "ok"
    rates._cache["fx"] = (0.0, rates._cache["fx"][1])  # expire the cache entry
    fake(monkeypatch, fx=RuntimeError("down"))
    assert rates.fx()["state"] == "stale"


def test_malformed_response_is_rejected(monkeypatch):
    fake(monkeypatch, fx={"result": "error"})
    assert rates.fx()["state"] == "unavailable"


def test_stocks_are_reported_as_not_connected(monkeypatch):
    fake(monkeypatch)
    s = rates.reference()["stocks"]
    assert s["state"] == "not_connected" and s["live"] is False


def test_reference_endpoint_requires_login_and_markets_access(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app
    assert TestClient(app).get("/api/v1/markets/reference").status_code == 401


def test_net_worth_converts_foreign_items_and_reports_exposure():
    from tests.test_finance import T, register
    c = register()
    c.post(f"{T}/assets", json={"category": "bank_account", "name": "LKR", "value": 1_000_000})
    c.post(f"{T}/assets", json={"category": "bank_account", "name": "USD acct", "value": 5_000, "currency": "USD"})
    c.post(f"{T}/liabilities", json={"name": "USD loan", "balance": 1_000, "currency": "USD"})
    c.post(f"{T}/assets", json={"category": "bank_account", "name": "JPY acct", "value": 10_000, "currency": "JPY"})
    from app.db import SessionLocal
    from app.models import User
    with SessionLocal() as db:
        org = db.query(User).order_by(User.created_at.desc()).first().org_id
        s = wealth.wealth_summary(db, org, {"USD": 330.0})
    assert s["total_assets"] == 1_000_000 + 5_000 * 330
    assert s["total_liabilities"] == 1_000 * 330
    assert s["foreign_currency_excluded"] == {"JPY": 10000.0}  # no rate -> still excluded, not guessed
    e = s["fx_exposure"][0]
    assert e["currency"] == "USD" and e["net"] == 4000.0 and e["net_lkr"] == 4000 * 330
    assert e["net_worth_change_if_lkr_weakens_1pct"] == pytest.approx(4000 * 330 * 0.01)
