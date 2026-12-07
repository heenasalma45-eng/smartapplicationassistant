"""Reminder evaluation, urgency classification, and annual/semesterly recurrence logic."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Any

from .db import new_id, row_to_dict, utc_now_iso


def parse_due_datetime(raw: str) -> datetime:
    """Parse ISO date/datetime or common Month DD, YYYY string into UTC datetime."""
    text = raw.strip()
    if len(text) == 10 and text[4] == "-" and text[7] == "-":
        dt = datetime.fromisoformat(text + "T23:59:00+00:00")
        return dt.astimezone(timezone.utc)
    try:
        dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        pass
    for fmt in ("%b %d, %Y", "%B %d, %Y", "%b %d %Y", "%B %d %Y"):
        try:
            dt = datetime.strptime(text, fmt).replace(hour=23, minute=59, tzinfo=timezone.utc)
            return dt
        except ValueError:
            continue
    raise ValueError(f"Unsupported date format: {raw}")


def enrich_reminder(reminder: dict[str, Any], now: datetime | None = None) -> dict[str, Any]:
    """Attach computed urgency and days_remaining for UI and notification polling."""
    ref = now or datetime.now(timezone.utc)
    item = dict(reminder)
    try:
        due = parse_due_datetime(str(item["due_at"]))
    except ValueError:
        item["days_remaining"] = None
        item["urgency"] = "unknown"
        item["should_notify"] = False
        return item

    delta = due - ref
    days_remaining = int(delta.total_seconds() // 86400)
    item["days_remaining"] = days_remaining

    if item.get("status") in {"completed", "dismissed"}:
        item["urgency"] = item["status"]
        item["should_notify"] = False
        return item

    lead_days = item.get("lead_days") or [14, 3, 1]
    if days_remaining < 0:
        urgency = "overdue"
    elif days_remaining <= 2:
        urgency = "urgent"
    elif days_remaining <= max(lead_days):
        urgency = "due_soon"
    else:
        urgency = "upcoming"

    should_notify = days_remaining <= max(lead_days) and item.get("status") == "scheduled"
    item["urgency"] = urgency
    item["should_notify"] = should_notify
    return item


def next_recurrence_due(due_at_iso: str, recurrence: str) -> str | None:
    """Compute the next cycle due timestamp for semesterly or annual reminders."""
    if recurrence not in {"semester", "annual"}:
        return None
    dt = parse_due_datetime(due_at_iso)
    days = 180 if recurrence == "semester" else 365
    return (dt + timedelta(days=days)).replace(microsecond=0).isoformat()


def complete_and_rollover_reminder(
    conn: sqlite3.Connection, reminder_id: str, new_status: str
) -> dict[str, Any] | None:
    """Update reminder status; if recurring and completed, schedule next cycle automatically."""
    row = conn.execute("SELECT * FROM reminders WHERE id = ?", (reminder_id,)).fetchone()
    if not row:
        return None
    current = row_to_dict(row)
    conn.execute("UPDATE reminders SET status = ? WHERE id = ?", (new_status, reminder_id))

    next_created = None
    if new_status == "completed" and current.get("recurrence") in {"semester", "annual"}:
        next_due = next_recurrence_due(current["due_at"], current["recurrence"])
        if next_due:
            next_id = new_id("rem")
            now_iso = utc_now_iso()
            conn.execute(
                """
                INSERT INTO reminders
                    (id, user_id, activity_id, title, category, due_at, lead_days, recurrence, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)
                """,
                (
                    next_id,
                    current["user_id"],
                    current.get("activity_id"),
                    current["title"],
                    current["category"],
                    next_due,
                    json.dumps(current.get("lead_days") or [14, 7, 1]),
                    current["recurrence"],
                    now_iso,
                ),
            )
            next_row = conn.execute("SELECT * FROM reminders WHERE id = ?", (next_id,)).fetchone()
            if next_row:
                next_created = enrich_reminder(row_to_dict(next_row))

    updated_row = conn.execute("SELECT * FROM reminders WHERE id = ?", (reminder_id,)).fetchone()
    result = enrich_reminder(row_to_dict(updated_row))
    if next_created:
        result["next_cycle_reminder"] = next_created
    return result
