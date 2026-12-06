"""Market-data provider abstraction.

No live CSE feed is bundled. The CSE does not offer an open public real-time API; production use needs an
authorised data licence. Until a licensed provider is configured, the only provider is ManualProvider, which
serves figures a user typed in, each labelled with its data_mode, source and as_of.
"""
from datetime import UTC, datetime
from typing import Protocol

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import MarketQuote


class MarketDataProvider(Protocol):
    name: str
    live: bool

    def status(self) -> dict: ...
    def latest(self, db: Session, org_id: str, kinds: tuple[str, ...]) -> list[dict]: ...


class ManualProvider:
    name = "manual"
    live = False

    def status(self) -> dict:
        return {"provider": self.name, "state": "active", "live": False,
                "detail": "Manually entered figures. Not live market data."}

    def latest(self, db: Session, org_id: str, kinds: tuple[str, ...]) -> list[dict]:
        rows = db.scalars(select(MarketQuote).where(MarketQuote.org_id == org_id, MarketQuote.kind.in_(kinds))
                          .order_by(MarketQuote.as_of.desc())).all()
        seen: dict[str, MarketQuote] = {}
        for r in rows:
            seen.setdefault(f"{r.kind}:{r.symbol}", r)
        now = datetime.now(UTC)
        return [{
            "kind": r.kind, "symbol": r.symbol, "price": float(r.price),
            "sell_price": float(r.sell_price) if r.sell_price is not None else None,
            "change_pct": float(r.change_pct) if r.change_pct is not None else None,
            "volume": float(r.volume) if r.volume is not None else None,
            "turnover": float(r.turnover) if r.turnover is not None else None,
            "as_of": r.as_of, "data_mode": r.data_mode, "source": r.source,
            "age_hours": round((now - r.as_of).total_seconds() / 3600, 1),
        } for r in seen.values()]


class CseLicensedProvider:
    """Placeholder for a licensed CSE feed. Intentionally not implemented."""
    name = "cse_licensed"
    live = True

    def status(self) -> dict:
        return {"provider": self.name, "state": "pending_integration", "live": True,
                "detail": "Requires an authorised CSE data licence and API credentials. Not configured."}

    def latest(self, db, org_id, kinds):  # pragma: no cover
        raise NotImplementedError("Licensed CSE provider is not configured")


def active_provider() -> MarketDataProvider:
    return ManualProvider()


def provider_statuses() -> list[dict]:
    return [ManualProvider().status(), CseLicensedProvider().status()]
