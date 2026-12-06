import io
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from app.services import nlp_time
from app.services.news import parse_feed

from .conftest import add_user, register

T = "/api/v1"
MSG = "Schedule a meeting with Nimal Perera tomorrow at 10 AM and remind me 30 minutes before"


def ask(c, text, cid=None):
    return c.post(f"{T}/assistant/messages", json={"text": text, "conversation_id": cid}).json()


def test_assistant_prepares_but_never_executes_until_confirmed():
    c = register()
    r = ask(c, MSG)
    assert "not yet created" in r["reply"] and r["pending_action"]["status"] == "pending"
    assert "30 min before" in r["pending_action"]["summary"] and "Meeting with Nimal Perera" in r["pending_action"]["summary"]
    assert c.get(f"{T}/appointments").json() == []  # nothing created yet
    out = c.post(f"{T}/assistant/actions/{r['pending_action']['id']}/confirm").json()
    assert out["status"] == "confirmed"
    appts = c.get(f"{T}/appointments").json()
    assert len(appts) == 1 and appts[0]["reminder_minutes"] == 30
    # a confirmed action cannot be replayed
    assert c.post(f"{T}/assistant/actions/{r['pending_action']['id']}/confirm").status_code == 404


def test_assistant_detects_conflicts_and_supports_cancel():
    c = register()
    first = ask(c, MSG)
    c.post(f"{T}/assistant/actions/{first['pending_action']['id']}/confirm")
    second = ask(c, "Schedule a meeting tomorrow at 10:30 AM")
    assert "Conflict" in second["reply"]
    assert c.post(f"{T}/assistant/actions/{second['pending_action']['id']}/cancel").json()["status"] == "cancelled"
    assert len(c.get(f"{T}/appointments").json()) == 1


def test_assistant_asks_for_missing_time_and_rejects_past():
    c = register()
    assert "When should" in ask(c, "Schedule a meeting tomorrow")["reply"]
    assert ask(c, "Schedule a meeting tomorrow")["pending_action"] is None


def test_booking_is_only_prepared_never_claimed():
    c = register()
    r = ask(c, "Book a hotel in Kandy on Friday at 2 PM")
    assert "No booking is made" in r["reply"]
    c.post(f"{T}/assistant/actions/{r['pending_action']['id']}/confirm")
    a = c.get(f"{T}/appointments").json()[0]
    assert a["booking_status"] == "prepared" and a["kind"] == "travel"


def test_assistant_respects_roles_and_privacy():
    owner = register()
    owner.post(f"{T}/assets", json={"category": "other", "name": "Gold", "value": 123456})
    sec = add_user(owner, "sec@example.com", "secretary")
    r = ask(sec, "What is my net worth?")
    assert "doesn't have access" in r["reply"] and "123" not in r["reply"]
    assert "123,456" in ask(owner, "What is my net worth?")["reply"]
    # conversations are private to their user
    cid = ask(owner, "hello")["conversation_id"]
    assert sec.get(f"{T}/assistant/conversations/{cid}/messages").status_code == 404
    # nobody can confirm someone else's action
    pa = ask(owner, MSG)["pending_action"]
    assert sec.post(f"{T}/assistant/actions/{pa['id']}/confirm").status_code == 404


def test_assistant_market_answer_is_labelled_not_live():
    c = register()
    assert "not connected" in ask(c, "Show today's CSE market summary")["reply"]
    c.post(f"{T}/market-quotes", json={"kind": "index", "symbol": "ASPI", "price": 100, "data_mode": "manual",
                                       "as_of": datetime.now(UTC).isoformat()})
    r = ask(c, "Show today's CSE market summary")["reply"]
    assert "ASPI" in r and "manual" in r


def test_nlp_time_parser():
    tz = ZoneInfo("Asia/Colombo")
    now = datetime(2026, 12, 6, 9, 0, tzinfo=tz)  # a Sunday
    p = nlp_time.parse_schedule("meeting tomorrow at 10 AM for 90 minutes, remind me 1 hour before", now)
    assert p["start"] == datetime(2026, 12, 7, 10, 0, tzinfo=tz) and p["duration_min"] == 90 and p["reminder_minutes"] == 60
    assert nlp_time.parse_schedule("call on friday at 3:30 pm", now)["start"] == datetime(2026, 12, 11, 15, 30, tzinfo=tz)
    assert nlp_time.parse_schedule("meeting at 14:00 today", now)["start"].hour == 14
    assert nlp_time.parse_schedule("meeting tomorrow", now) is None
    assert nlp_time.parse_schedule("meeting at 25:00 tomorrow", now) is None
    assert nlp_time.parse_schedule("meeting tomorrow at 13 pm", now) is None


def pdf(n=100):
    return b"%PDF-1.4\n" + b"x" * n


def up(c, name, data, **form):
    return c.post(f"{T}/documents", files={"file": (name, io.BytesIO(data), "application/octet-stream")}, data=form)


def test_document_upload_validation():
    c = register()
    assert up(c, "ok.pdf", pdf()).status_code == 201
    assert up(c, "evil.exe", b"MZ" + b"0" * 50).status_code == 415
    assert up(c, "fake.pdf", b"<script>alert(1)</script>").status_code == 415  # content/extension mismatch
    assert up(c, "report.html", b"<html></html>").status_code == 415
    assert up(c, "../../etc/passwd.pdf", pdf()).json()["name"] == "passwd.pdf"  # path stripped
    assert up(c, "a.pdf", pdf(), category="nonsense").status_code == 422
    assert up(c, "a.pdf", pdf(), allowed_roles="admin").status_code == 422
    assert up(c, "z.docx", b"PK\x03\x04" + b"0" * 20).status_code == 201


def test_document_size_limit(monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "max_upload_mb", 1)
    c = register()
    assert up(c, "big.pdf", pdf(1024 * 1024 + 10)).status_code == 413


def test_document_access_roles_download_audit_and_isolation():
    owner = register("o@example.com", "Org A")
    sec = add_user(owner, "sec@example.com", "secretary")
    other = register("x@example.com", "Org B")
    private = up(owner, "will.pdf", pdf(), category="legal").json()
    shared = up(owner, "agenda.pdf", pdf(), allowed_roles="owner,secretary").json()
    assert {d["name"] for d in sec.get(f"{T}/documents").json()} == {"agenda.pdf"}
    assert sec.get(f"{T}/documents/{private['id']}/download").status_code == 404
    r = sec.get(f"{T}/documents/{shared['id']}/download")
    assert r.status_code == 200 and r.headers["x-content-type-options"] == "nosniff" and r.content.startswith(b"%PDF")
    assert other.get(f"{T}/documents").json() == []
    assert other.get(f"{T}/documents/{shared['id']}/download").status_code == 404
    assert "documents.download" in [a["action"] for a in owner.get(f"{T}/audit?limit=100").json()]
    assert "storage_key" not in private
    # secretary cannot grant access beyond own role + owner, nor delete the owner's document
    assert up(sec, "s.pdf", pdf(), allowed_roles="accountant").status_code == 403
    assert sec.delete(f"{T}/documents/{shared['id']}").status_code == 403
    assert owner.delete(f"{T}/documents/{shared['id']}").status_code == 204


def test_document_search_and_expiry_filter():
    c = register()
    up(c, "lease.pdf", pdf(), category="contract", tags="lease,colombo", expires_on="2026-12-20")
    up(c, "deed.pdf", pdf(), category="legal", expires_on="2030-01-01")
    assert [d["name"] for d in c.get(f"{T}/documents?q=colombo").json()] == ["lease.pdf"]
    assert [d["name"] for d in c.get(f"{T}/documents?expiring_within_days=30").json()] == ["lease.pdf"]
    assert [d["name"] for d in c.get(f"{T}/documents?category=legal").json()] == ["deed.pdf"]


def test_news_not_configured_and_feed_sanitisation():
    c = register()
    assert c.get(f"{T}/news").json()["status"] == "not_configured"
    xml = b"""<rss><channel>
      <item><title>Rates &lt;b&gt;fall&lt;/b&gt;</title><link>https://news.example/a</link><pubDate>Mon, 06 Dec 2026 05:00:00 GMT</pubDate>
        <description>&lt;script&gt;alert(1)&lt;/script&gt;Central bank cuts</description></item>
      <item><title>Bad link</title><link>javascript:alert(1)</link></item>
    </channel></rss>"""
    items = parse_feed(xml, "news.example")
    assert len(items) == 1 and items[0]["title"] == "Rates fall" and "<" not in items[0]["summary"]
    assert items[0]["link"] == "https://news.example/a" and items[0]["published_at"].year == 2026


def test_news_rejects_xml_entity_attacks():
    import pytest
    from defusedxml.common import DefusedXmlException
    bomb = b'<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;">]><rss><channel><item><title>&b;</title></item></channel></rss>'
    with pytest.raises(DefusedXmlException):
        parse_feed(bomb, "x")


def test_dashboard_aggregates_only_permitted_sections_and_briefing():
    owner = register()
    owner.post(f"{T}/assets", json={"category": "other", "name": "Cash", "value": 1000})
    d = owner.get(f"{T}/dashboard").json()
    assert {"schedule", "wealth", "markets", "tax", "approvals", "briefing"} <= d.keys()
    assert any("net worth" in line.lower() for line in d["briefing"]["lines"])
    sec = add_user(owner, "sec@example.com", "secretary")
    sd = sec.get(f"{T}/dashboard").json()
    assert "wealth" not in sd and "tax" not in sd and "schedule" in sd
    assert owner.patch(f"{T}/auth/preferences", json={"widgets": ["schedule", "wealth"], "theme": "dark"}).status_code == 200
    assert owner.get(f"{T}/dashboard").json()["widgets"] == ["schedule", "wealth"]
    assert owner.patch(f"{T}/auth/preferences", json={"widgets": ["evil"]}).status_code == 422


def test_health_and_security_headers():
    c = register()
    assert c.get("/healthz").json() == {"status": "ok"} and c.get("/readyz").json() == {"status": "ready"}
    h = c.get(f"{T}/auth/me").headers
    assert h["x-frame-options"] == "DENY" and h["x-content-type-options"] == "nosniff" and "x-request-id" in h
    assert "no-store" in h["cache-control"]
