"""SQLite database initialization and data access helpers for Smart Application Assistant."""

from __future__ import annotations

import json
import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "data" / "assistant.db"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def get_db_path() -> Path:
    env_path = os.environ.get("SAA_DB_PATH")
    return Path(env_path) if env_path else DEFAULT_DB_PATH


@contextmanager
def get_conn(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    notification_prefs TEXT NOT NULL DEFAULT '{"lead_days":[14,7,1],"browser":true}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS procedure_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    goal TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'other',
    portal_domain TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    started_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS procedure_steps (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES procedure_sessions(id) ON DELETE CASCADE,
    step_number INTEGER NOT NULL,
    page_url_path TEXT NOT NULL,
    screen_summary TEXT NOT NULL,
    instruction_text TEXT NOT NULL,
    target_hint TEXT NOT NULL DEFAULT '',
    user_feedback TEXT NOT NULL DEFAULT 'none',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS academic_activities (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'other',
    portal_domain TEXT NOT NULL DEFAULT '',
    academic_term TEXT NOT NULL DEFAULT '',
    window_start TEXT,
    window_end TEXT,
    summary_steps TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    completed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_id TEXT REFERENCES academic_activities(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'other',
    due_at TEXT NOT NULL,
    lead_days TEXT NOT NULL DEFAULT '[14,3,1]',
    recurrence TEXT NOT NULL DEFAULT 'none',
    status TEXT NOT NULL DEFAULT 'scheduled',
    last_notified_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT REFERENCES procedure_sessions(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""

DEFAULT_USER_ID = "user-demo-001"


def init_db(db_path: Path | None = None, seed_demo: bool = True) -> None:
    """Initialize schema and seed baseline demo history/reminders if empty."""
    with get_conn(db_path) as conn:
        conn.executescript(SCHEMA_SQL)

        existing = conn.execute("SELECT id FROM users WHERE id = ?", (DEFAULT_USER_ID,)).fetchone()
        if not existing:
            now = utc_now_iso()
            conn.execute(
                """
                INSERT INTO users (id, email, display_name, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (DEFAULT_USER_ID, "student@agnes.edu", "Demo Student", now),
            )

            if seed_demo:
                _seed_demo_records(conn, now)


def _seed_demo_records(conn: sqlite3.Connection, now_iso: str) -> None:
    today = date.today()
    last_year_start = (today - timedelta(days=360)).isoformat()
    last_year_end = (today - timedelta(days=345)).isoformat()

    act_reg_id = "act-fall-2025-reg"
    conn.execute(
        """
        INSERT INTO academic_activities
            (id, user_id, title, category, portal_domain, academic_term,
             window_start, window_end, summary_steps, notes, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            act_reg_id,
            DEFAULT_USER_ID,
            "Course Registration (Previous Year)",
            "course_registration",
            "localhost",
            "Fall 2025",
            last_year_start,
            last_year_end,
            json.dumps(
                [
                    "Click 'Student Login' at the top right corner of Agnes University Portal.",
                    "Sign in with your Student ID and password.",
                    "Open 'Course Registration' from the Student Dashboard.",
                    "Select required core + elective courses (max 18 credits) and submit.",
                ]
            ),
            "Keep your advisor approval code ready before submitting electives.",
            f"{last_year_end}T16:30:00+00:00",
        ),
    )

    act_sch_id = "act-2025-scholarship"
    conn.execute(
        """
        INSERT INTO academic_activities
            (id, user_id, title, category, portal_domain, academic_term,
             window_start, window_end, summary_steps, notes, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            act_sch_id,
            DEFAULT_USER_ID,
            "Merit Scholarship Renewal",
            "scholarship",
            "localhost",
            "2025-2026",
            (today - timedelta(days=330)).isoformat(),
            (today - timedelta(days=310)).isoformat(),
            json.dumps(
                [
                    "Log into Student Portal and open 'Scholarship Applications'.",
                    "Confirm GPA details and upload latest transcript reference.",
                    "Review declaration and submit before deadline.",
                ]
            ),
            "Transcript PDF and income certificate were required.",
            f"{(today - timedelta(days=310)).isoformat()}T14:00:00+00:00",
        ),
    )

    act_uucms_id = "act-uucms-2025-exam"
    conn.execute(
        """
        INSERT INTO academic_activities
            (id, user_id, title, category, portal_domain, academic_term,
             window_start, window_end, summary_steps, notes, completed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            act_uucms_id,
            DEFAULT_USER_ID,
            "UUCMS Course Registration & Exam Fee Payment",
            "exam_form",
            "uucms.karnataka.gov.in",
            "2025-2026",
            (today - timedelta(days=190)).isoformat(),
            (today - timedelta(days=175)).isoformat(),
            json.dumps(
                [
                    "Log in at https://uucms.karnataka.gov.in/Login/Index_Eng as Student (enter Captcha manually).",
                    "Open Academics -> Course Registration to verify NEP/SEP subjects.",
                    "Open Examination -> Exam Application Form -> Proceed to Pay and download receipt.",
                ]
            ),
            "Download the Fee Payment Receipt immediately; use Check Payment Status if transaction shows Pending.",
            f"{(today - timedelta(days=175)).isoformat()}T15:20:00+00:00",
        ),
    )

    # Seed upcoming reminders so the Reminders tab is immediately meaningful
    reminders = [
        (
            "rem-course-reg",
            act_reg_id,
            "Course Registration Window Closing",
            "course_registration",
            (today + timedelta(days=5)).isoformat() + "T23:59:00+00:00",
            json.dumps([14, 7, 1]),
            "annual",
            "scheduled",
        ),
        (
            "rem-exam-form",
            None,
            "End-Semester Examination Form Submission",
            "exam_form",
            (today + timedelta(days=12)).isoformat() + "T23:59:00+00:00",
            json.dumps([14, 5, 1]),
            "semester",
            "scheduled",
        ),
        (
            "rem-tuition-fee",
            None,
            "Semester Tuition Fee Payment Due",
            "fee_payment",
            (today + timedelta(days=2)).isoformat() + "T17:00:00+00:00",
            json.dumps([7, 2, 1]),
            "semester",
            "scheduled",
        ),
    ]
    for rid, aid, title, cat, due_at, leads, rec, status in reminders:
        conn.execute(
            """
            INSERT INTO reminders
                (id, user_id, activity_id, title, category, due_at, lead_days, recurrence, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (rid, DEFAULT_USER_ID, aid, title, cat, due_at, leads, rec, status, now_iso),
        )


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10]}"


def row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    for json_col in ("summary_steps", "lead_days", "notification_prefs"):
        if json_col in data and isinstance(data[json_col], str):
            try:
                data[json_col] = json.loads(data[json_col])
            except json.JSONDecodeError:
                pass
    return data
