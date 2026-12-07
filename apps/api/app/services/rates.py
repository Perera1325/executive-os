"""Reference exchange rates and gold price, fetched from public sources and cached.

Honest labelling matters here:
* FX comes from ExchangeRate-API's free open endpoint (https://www.exchangerate-api.com). It updates about once a
  day, so it is a *daily reference rate*, not a bank buying/selling rate and not tick-by-tick.
* Gold is the international spot price (XAU/USD) from gold-api.com, converted to LKR with the FX rate above.
  Sri Lankan jeweller (Pettah) prices include premiums and differ from this figure.
If a source cannot be reached nothing is invented: the last good value is returned flagged as stale, or the
state is "unavailable".
"""
import time
from datetime import UTC, datetime

import httpx

from ..config import get_settings

FX_URL = "https://open.er-api.com/v6/latest/USD"
GOLD_URL = "https://api.gold-api.com/price/XAU"
TROY_OZ_GRAMS = 31.1034768
SOVEREIGN_GRAMS = 8.0  # one Sri Lankan "pawn"/sovereign of 22K gold
CURRENCIES = ("USD", "EUR", "GBP", "AUD", "INR", "AED", "SGD", "JPY", "CAD", "CNY", "SAR", "QAR", "KWD")
FX_TTL = 3 * 3600
GOLD_TTL = 600
FAIL_TTL = 60

_cache: dict[str, tuple[float, dict | None]] = {}


def enabled() -> bool:
    return get_settings().live_rates


def _get_json(url: str) -> dict:
    r = httpx.get(url, timeout=4.0, headers={"User-Agent": "ExecutiveOS/1.0 (+https://github.com/Perera1325/executive-os)"})
    r.raise_for_status()
    return r.json()


def _cached(key: str, ttl: int, fetch) -> tuple[dict | None, bool]:
    """Return (payload, is_stale). Failures are remembered briefly so a dead source is not hammered."""
    now = time.time()
    hit = _cache.get(key)
    if hit and now - hit[0] < (ttl if hit[1] is not None else FAIL_TTL):
        return hit[1], False
    try:
        data = fetch()
    except Exception:  # network error, bad JSON, schema change: never crash the page
        old = hit[1] if hit and hit[1] is not None else _cache.get(key + ":last", (0, None))[1]
        _cache[key] = (now, None)
        return old, old is not None
    _cache[key] = (now, data)
    _cache[key + ":last"] = (now, data)
    return data, False


def _fetch_fx() -> dict:
    raw = _get_json(FX_URL)
    if raw.get("result") != "success" or "LKR" not in raw.get("rates", {}):
        raise ValueError("unexpected FX response")
    rates = raw["rates"]
    lkr_per = {c: round(rates["LKR"] / rates[c], 4) for c in CURRENCIES if c in rates and rates[c]}
    as_of = datetime.fromtimestamp(raw["time_last_update_unix"], UTC)
    return {"lkr_per": lkr_per, "as_of": as_of}


def fx() -> dict:
    if not enabled():
        return {"state": "disabled", "detail": "Live reference rates are switched off (EOS_LIVE_RATES=false)."}
    data, stale = _cached("fx", FX_TTL, _fetch_fx)
    if data is None:
        return {"state": "unavailable", "detail": "Exchange-rate source could not be reached. No rate is shown."}
    return {"state": "stale" if stale else "ok", "base": "LKR", "lkr_per": data["lkr_per"], "as_of": data["as_of"],
            "data_mode": "delayed", "source": "ExchangeRate-API (open.er-api.com)",
            "source_url": "https://www.exchangerate-api.com",
            "note": "Daily reference rate. Not a bank buying/selling rate; banks and money changers differ."}


def lkr_map() -> dict[str, float] | None:
    """LKR value of one unit of each currency, or None when no rate is available."""
    f = fx()
    return f["lkr_per"] if f.get("state") in ("ok", "stale") else None


def gold() -> dict:
    if not enabled():
        return {"state": "disabled", "detail": "Live reference rates are switched off (EOS_LIVE_RATES=false)."}
    data, stale = _cached("gold", GOLD_TTL, lambda: _get_json(GOLD_URL))
    if data is None or "price" not in data:
        return {"state": "unavailable", "detail": "Gold price source could not be reached. No price is shown."}
    usd_oz = float(data["price"])
    out = {"state": "stale" if stale else "ok", "usd_per_oz": round(usd_oz, 2),
           "as_of": data.get("updatedAt"), "data_mode": "reference", "source": "gold-api.com (international spot XAU/USD)",
           "source_url": "https://gold-api.com",
           "note": "International spot price converted to LKR. Sri Lankan jeweller prices include premiums and "
                   "differ from this figure; use it as a benchmark only."}
    rate = (lkr_map() or {}).get("USD")
    if rate:
        g24 = usd_oz * rate / TROY_OZ_GRAMS
        g22 = g24 * 22 / 24
        out.update({"usd_lkr_used": rate, "lkr_per_gram_24k": round(g24, 2), "lkr_per_gram_22k": round(g22, 2),
                    "lkr_per_sovereign_22k": round(g22 * SOVEREIGN_GRAMS, 2)})
    return out


def reference() -> dict:
    return {"fx": fx(), "gold": gold(), "stocks": {
        "state": "not_connected", "live": False,
        "detail": "Live CSE prices need an authorised CSE data licence or licensed vendor. "
                  "Share and index figures remain manual entries until one is connected."}}
