"""News via RSS/Atom feeds the operator configures (EOS_NEWS_FEEDS). External content is untrusted:
tags are stripped, sizes capped, and only http(s) links are kept. No feeds are bundled."""
import html
import re
import time
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

import httpx
from defusedxml import ElementTree as ET

from ..config import get_settings

_CACHE: dict[str, tuple[float, list[dict]]] = {}
TTL = 600
MAX_BYTES = 1_000_000


def _clean(text: str | None, limit: int) -> str:
    text = re.sub(r"<[^>]+>", "", html.unescape(text or ""))
    return re.sub(r"\s+", " ", text).strip()[:limit]


def _safe_link(link: str | None) -> str | None:
    if not link:
        return None
    u = urlparse(link.strip())
    return link.strip()[:500] if u.scheme in ("http", "https") and u.netloc else None


def _parse_date(s: str | None) -> datetime | None:
    if not s:
        return None
    try:
        d = parsedate_to_datetime(s)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError:
            return None
    return d if d.tzinfo else d.replace(tzinfo=UTC)


def parse_feed(xml_bytes: bytes, source: str) -> list[dict]:
    root = ET.fromstring(xml_bytes)
    items = []
    for it in root.iter():
        tag = it.tag.split("}")[-1]
        if tag not in ("item", "entry"):
            continue
        def child(*names, it=it):
            for n in names:  # NB: never use `or` on Elements; childless elements are falsy
                for c in it:
                    if c.tag.split("}")[-1] == n:
                        return c
            return None

        title, link_el = child("title"), child("link")
        link = (link_el.get("href") if link_el is not None and link_el.get("href") else
                (link_el.text if link_el is not None else None))
        pub, desc = child("pubDate", "published", "updated"), child("description", "summary")
        items.append({
            "title": _clean(title.text if title is not None else "", 300),
            "link": _safe_link(link),
            "summary": _clean(desc.text if desc is not None else "", 500),
            "published_at": _parse_date(pub.text if pub is not None else None),
            "source": source,
        })
    return [i for i in items if i["title"] and i["link"]][:50]


def fetch_news() -> dict:
    feeds = [f.strip() for f in get_settings().news_feeds.split(",") if f.strip()]
    if not feeds:
        return {"status": "not_configured", "items": [],
                "detail": "No news feeds configured. Set EOS_NEWS_FEEDS to RSS/Atom URLs you are permitted to use."}
    items, errors = [], []
    for url in feeds:
        cached = _CACHE.get(url)
        if cached and time.time() - cached[0] < TTL:
            items += cached[1]
            continue
        try:
            with httpx.Client(timeout=8, follow_redirects=False) as c:
                r = c.get(url, headers={"User-Agent": "ExecutiveOS/0.1"})
                r.raise_for_status()
                if len(r.content) > MAX_BYTES:
                    raise ValueError("feed too large")
                parsed = parse_feed(r.content, urlparse(url).netloc)
            _CACHE[url] = (time.time(), parsed)
            items += parsed
        except Exception as e:  # noqa: BLE001 - report per-feed failure, keep serving others
            errors.append({"feed": urlparse(url).netloc, "error": type(e).__name__})
    items.sort(key=lambda i: i["published_at"] or datetime.min.replace(tzinfo=UTC), reverse=True)
    return {"status": "ok" if items else "error", "items": items[:60], "errors": errors}
