from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..deps import accessible_company_ids, can
from ..models import (
    Appointment,
    AuditLog,
    Invoice,
    PendingAction,
    Task,
    TaxDeadline,
    User,
)
from . import market, rates, wealth

DEFAULT_WIDGETS = ["schedule", "reminders", "wealth", "maturities", "markets", "tax", "approvals", "activity", "briefing"]


def local_now() -> datetime:
    return datetime.now(ZoneInfo(get_settings().timezone))


def build_dashboard(db: Session, user: User) -> dict:
    now = local_now()
    org = user.org_id
    out: dict = {"user": {"name": user.full_name, "role": user.role}, "now": now.isoformat(),
                 "timezone": get_settings().timezone}
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    if can(user.role, "schedule", "r"):
        appts = db.scalars(select(Appointment).where(
            Appointment.org_id == org, Appointment.status == "confirmed",
            Appointment.start_at >= day_start, Appointment.start_at < day_start + timedelta(days=7))
            .order_by(Appointment.start_at)).all()
        today_end = day_start + timedelta(days=1)
        out["schedule"] = {
            "today": [_appt(a) for a in appts if a.start_at < today_end],
            "upcoming": [_appt(a) for a in appts if a.start_at >= today_end][:10],
        }
        tasks = db.scalars(select(Task).where(
            Task.org_id == org, Task.status == "open",
            (Task.due_at < now + timedelta(days=3)) | (Task.remind_at < now + timedelta(days=1)))
            .order_by(Task.due_at)).all()
        out["reminders"] = [{"id": t.id, "title": t.title, "due_at": t.due_at, "priority": t.priority} for t in tasks[:15]]

    if can(user.role, "wealth", "r"):
        out["wealth"] = wealth.wealth_summary(db, org, rates.lkr_map())
        out["maturities"] = wealth.upcoming_maturities(db, org, 90)
        out["asset_reminders"] = wealth.expiring(db, org, 60)

    if can(user.role, "markets", "r"):
        prov = market.active_provider()
        out["markets"] = {"status": prov.status(), "indices": prov.latest(db, org, ("index",))}

    if can(user.role, "tax", "r"):
        rows = db.scalars(select(TaxDeadline).where(
            TaxDeadline.org_id == org, TaxDeadline.status == "upcoming",
            TaxDeadline.due_date >= now.date(), TaxDeadline.due_date <= now.date() + timedelta(days=60))
            .order_by(TaxDeadline.due_date)).all()
        out["tax"] = [{"id": r.id, "title": r.title, "due_date": r.due_date, "is_verified": r.is_verified} for r in rows]

    approvals = db.scalar(select(func.count()).select_from(PendingAction).where(
        PendingAction.org_id == org, PendingAction.user_id == user.id, PendingAction.status == "pending")) or 0
    inv_pending = 0
    if can(user.role, "business", "r"):
        stmt = select(func.count()).select_from(Invoice).where(Invoice.org_id == org, Invoice.approval_status == "pending")
        ids = accessible_company_ids(db, user)
        if ids is not None:
            stmt = stmt.where(Invoice.company_id.in_(ids))
        inv_pending = db.scalar(stmt) or 0
    out["approvals"] = {"assistant_actions": approvals, "invoices": inv_pending}

    stmt = select(AuditLog).where(AuditLog.org_id == org).order_by(AuditLog.created_at.desc()).limit(10)
    if user.role not in ("owner", "admin"):
        stmt = stmt.where(AuditLog.user_id == user.id)
    out["activity"] = [{"action": a.action, "resource": a.resource, "at": a.created_at} for a in db.scalars(stmt)]

    out["briefing"] = compose_briefing(out)
    prefs = user.preferences or {}
    out["widgets"] = prefs.get("widgets", DEFAULT_WIDGETS)
    return out


def _appt(a: Appointment) -> dict:
    return {"id": a.id, "title": a.title, "kind": a.kind, "start_at": a.start_at, "end_at": a.end_at,
            "location": a.location, "reminder_minutes": a.reminder_minutes, "booking_status": a.booking_status}


def compose_briefing(d: dict) -> dict:
    """Rule-based briefing built only from data the user may see. Facts, no invention."""
    lines: list[str] = []
    if "schedule" in d:
        n = len(d["schedule"]["today"])
        lines.append(f"{n} appointment{'s' if n != 1 else ''} today." if n else "No appointments today.")
        if d["schedule"]["today"]:
            first = d["schedule"]["today"][0]
            lines.append(f"First: {first['title']} at {first['start_at'].astimezone(ZoneInfo(d['timezone'])):%H:%M}.")
    if d.get("reminders"):
        lines.append(f"{len(d['reminders'])} task reminder(s) need attention.")
    if "wealth" in d:
        w = d["wealth"]
        lines.append(f"Estimated net worth (LKR, manual entries): {w['net_worth']:,.2f}.")
    if d.get("maturities"):
        m = d["maturities"][0]
        lines.append(f"{len(d['maturities'])} fixed deposit(s) mature within 90 days; next: {m['bank']} on {m['maturity_date']}.")
    if d.get("tax"):
        t = d["tax"][0]
        lines.append(f"Next tax deadline: {t['title']} on {t['due_date']}"
                     f"{'' if t['is_verified'] else ' (not verified against IRD)'}.")
    if "markets" in d and not d["markets"]["indices"]:
        lines.append("No market figures entered; live CSE data is not connected.")
    if d["approvals"]["assistant_actions"]:
        lines.append(f"{d['approvals']['assistant_actions']} assistant action(s) await your confirmation.")
    return {"generated_by": "rules", "lines": lines or ["Nothing needs your attention."]}
