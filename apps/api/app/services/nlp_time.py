"""Small, deterministic natural-language scheduling parser (English). Returns None when unsure; never guesses."""
import re
from datetime import date, datetime, timedelta

WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
UNIT = {"m": 1, "min": 1, "mins": 1, "minute": 1, "minutes": 1, "h": 60, "hr": 60, "hrs": 60, "hour": 60, "hours": 60}


def _minutes(n: str, unit: str) -> int:
    return int(n) * UNIT[unit.lower()]


def parse_day(t: str, now: datetime) -> date | None:
    today = now.date()
    if "day after tomorrow" in t:
        return today + timedelta(days=2)
    if re.search(r"\btomorrow\b", t):
        return today + timedelta(days=1)
    if re.search(r"\btoday\b", t):
        return today
    m = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", t)
    if m:
        try:
            return date.fromisoformat(m.group(1))
        except ValueError:
            return None
    m = re.search(r"\b(?:next\s+|on\s+|this\s+)?(" + "|".join(WEEKDAYS) + r")\b", t)
    if m:
        ahead = (WEEKDAYS.index(m.group(1)) - now.weekday()) % 7 or 7
        return today + timedelta(days=ahead)
    return None


def parse_clock(t: str) -> tuple[int, int] | None:
    m = re.search(r"\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", t) or \
        re.search(r"\bat\s+(\d{1,2})(?::(\d{2}))?\b(?!\s*(?:minutes?|mins?|hours?|hrs?))", t)
    if not m:
        return None
    hour, minute, ap = int(m.group(1)), int(m.group(2) or 0), (m.group(3) if m.lastindex and m.lastindex >= 3 else None)
    if ap:
        if not 1 <= hour <= 12:
            return None
        hour = hour % 12 + (12 if ap == "pm" else 0)
    if hour > 23 or minute > 59:
        return None
    return hour, minute


def parse_schedule(text: str, now: datetime) -> dict | None:
    t = text.lower()
    day, clock = parse_day(t, now), parse_clock(t)
    if day is None or clock is None:
        return None
    start = datetime(day.year, day.month, day.day, clock[0], clock[1], tzinfo=now.tzinfo)
    dur = 60
    m = re.search(r"\bfor\s+(\d+)\s*(minutes?|mins?|hours?|hrs?|h)\b", t)
    if m:
        dur = max(5, min(_minutes(m.group(1), m.group(2)), 720))
    reminder = None
    m = re.search(r"\bremind(?:er)?(?:\s+me)?\s+(\d+)\s*(minutes?|mins?|hours?|hrs?)\s+before\b", t)
    if m:
        reminder = min(_minutes(m.group(1), m.group(2)), 10080)
    return {"start": start, "end": start + timedelta(minutes=dur), "duration_min": dur, "reminder_minutes": reminder}


def parse_title(text: str, default: str) -> str:
    m = re.search(r"\b(meeting|call|appointment|lunch|dinner)\s+with\s+([A-Za-z][\w .'\-]{0,60}?)"
                  r"(?=\s+(?:tomorrow|today|on|at|next|this|for|and|remind)\b|[.,;]|$)", text, re.I)
    if m:
        return f"{m.group(1).capitalize()} with {m.group(2).strip()}"[:200]
    return default
