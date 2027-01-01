"""HTTP JSON API Server for Smart Application Assistant (pure backend)."""

from __future__ import annotations

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse

from .db import DEFAULT_USER_ID, get_conn, init_db, new_id, row_to_dict, utc_now_iso
from .llm_gateway import LLMGateway
from .redaction import sanitize_dom_elements, sanitize_url_path
from .reminder_engine import complete_and_rollover_reminder, enrich_reminder, parse_due_datetime

LLM = LLMGateway()


class AssistantRequestHandler(BaseHTTPRequestHandler):
    server_version = "SmartApplicationAssistant/0.1"

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get("SAA_QUIET") != "1":
            super().log_message(format, *args)

    def _send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-LLM-Provider, X-LLM-Api-Key")

    def _send_json(self, status: int, payload: Any) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        if length > 8 * 1024 * 1024:
            raise ValueError("Payload exceeds 8MB limit")
        raw = self.rfile.read(length)
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("JSON body must be an object")
        return data

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path == "/":
            self._send_json(
                200,
                {
                    "service": "Smart Application Assistant Backend API",
                    "health": "/health",
                    "frontend_url": "http://127.0.0.1:3000",
                },
            )
            return

        if path == "/health":
            self._send_json(
                200,
                {
                    "status": "ok",
                    "llm_provider": LLM.provider_name,
                    "vision_configured": bool(LLM.gemini_key or LLM.openai_key),
                },
            )
            return

        if path == "/api/v1/profile":
            with get_conn() as conn:
                row = conn.execute("SELECT * FROM users WHERE id = ?", (DEFAULT_USER_ID,)).fetchone()
            self._send_json(200, row_to_dict(row) if row else {"id": DEFAULT_USER_ID, "display_name": "Heena"})
            return

        if path == "/api/v1/qa/dataset":
            model = LLM.qa_retriever.get_model()
            modules = sorted({d["module"] for d in model.get("documents", []) if d.get("module")})
            pairs = [
                {
                    "id": d["id"],
                    "module": d["module"],
                    "question": d["question"],
                    "answer": d["answer"],
                }
                for d in model.get("documents", [])
            ]
            self._send_json(
                200,
                {
                    "model_type": model.get("model_type"),
                    "trained_at": model.get("trained_at"),
                    "num_records": model.get("num_records"),
                    "vocab_size": model.get("vocab_size"),
                    "eval_metrics": model.get("eval_metrics"),
                    "modules": modules,
                    "qa_pairs": pairs,
                },
            )
            return

        if path == "/api/v1/activities":
            domain_filter = (query.get("portal_domain", [""])[0]).strip().lower()
            category_filter = (query.get("category", [""])[0]).strip().lower()
            with get_conn() as conn:
                rows = conn.execute(
                    "SELECT * FROM academic_activities WHERE user_id = ? ORDER BY completed_at DESC",
                    (DEFAULT_USER_ID,),
                ).fetchall()
            activities = [row_to_dict(r) for r in rows]
            if domain_filter:
                activities = [a for a in activities if domain_filter in a.get("portal_domain", "").lower()]
            if category_filter:
                activities = [a for a in activities if a.get("category", "").lower() == category_filter]
            self._send_json(200, {"activities": activities})
            return

        if path == "/api/v1/reminders":
            status_filter = (query.get("status", [""])[0]).strip().lower()
            with get_conn() as conn:
                rows = conn.execute(
                    "SELECT * FROM reminders WHERE user_id = ? ORDER BY due_at ASC",
                    (DEFAULT_USER_ID,),
                ).fetchall()
            reminders = [enrich_reminder(row_to_dict(r)) for r in rows]
            if status_filter:
                reminders = [r for r in reminders if r.get("status") == status_filter]
            self._send_json(200, {"reminders": reminders})
            return

        if path.startswith("/api/v1/sessions/"):
            session_id = path.removeprefix("/api/v1/sessions/").strip("/")
            with get_conn() as conn:
                s_row = conn.execute("SELECT * FROM procedure_sessions WHERE id = ?", (session_id,)).fetchone()
                if not s_row:
                    self._send_json(404, {"error": "Session not found"})
                    return
                steps = conn.execute(
                    "SELECT * FROM procedure_steps WHERE session_id = ? ORDER BY step_number ASC",
                    (session_id,),
                ).fetchall()
            session = row_to_dict(s_row)
            session["steps"] = [row_to_dict(st) for st in steps]
            self._send_json(200, session)
            return

        self._send_json(404, {"error": f"Unknown route: {path}"})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        try:
            body = self._read_json()
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
            return

        if path == "/api/v1/sessions":
            goal = str(body.get("goal", "")).strip() or "Complete online application"
            category = str(body.get("category", "other")).strip() or "other"
            portal_domain = str(body.get("portal_domain", "")).strip()
            sid = new_id("sess")
            now = utc_now_iso()
            with get_conn() as conn:
                conn.execute(
                    """
                    INSERT INTO procedure_sessions (id, user_id, goal, category, portal_domain, status, started_at)
                    VALUES (?, ?, ?, ?, ?, 'active', ?)
                    """,
                    (sid, DEFAULT_USER_ID, goal, category, portal_domain, now),
                )
                row = conn.execute("SELECT * FROM procedure_sessions WHERE id = ?", (sid,)).fetchone()
            self._send_json(201, row_to_dict(row))
            return

        if path == "/api/v1/guidance/analyze":
            if not body.get("permission_granted", True):
                self._send_json(403, {"error": "Explicit user permission is required before analyzing screen."})
                return

            session_id = str(body.get("session_id", "")).strip()
            raw_url = str(body.get("url", ""))
            clean_url = sanitize_url_path(raw_url)
            page_title = str(body.get("page_title", ""))
            goal = str(body.get("goal", "")).strip()
            dom_elements = sanitize_dom_elements(body.get("dom_elements") or [])
            screenshot_b64 = body.get("screenshot_base64")  # Held in memory only; never persisted
            user_note = str(body.get("user_note", ""))

            with get_conn() as conn:
                if not session_id:
                    session_id = new_id("sess")
                    conn.execute(
                        """
                        INSERT INTO procedure_sessions (id, user_id, goal, category, portal_domain, status, started_at)
                        VALUES (?, ?, ?, ?, ?, 'active', ?)
                        """,
                        (
                            session_id,
                            DEFAULT_USER_ID,
                            goal or "Navigate portal",
                            _infer_category(goal),
                            urlparse(clean_url).hostname or "",
                            utc_now_iso(),
                        ),
                    )
                else:
                    s_row = conn.execute("SELECT goal FROM procedure_sessions WHERE id = ?", (session_id,)).fetchone()
                    if s_row and not goal:
                        goal = s_row["goal"]

                act_rows = conn.execute(
                    "SELECT * FROM academic_activities WHERE user_id = ? ORDER BY completed_at DESC",
                    (DEFAULT_USER_ID,),
                ).fetchall()
                past_activities = [row_to_dict(r) for r in act_rows]

                step_cnt_row = conn.execute(
                    "SELECT COUNT(*) AS cnt FROM procedure_steps WHERE session_id = ?",
                    (session_id,),
                ).fetchone()
                step_num = (step_cnt_row["cnt"] if step_cnt_row else 0) + 1

                override_provider = str(self.headers.get("X-LLM-Provider", "")).strip()
                override_api_key = str(self.headers.get("X-LLM-Api-Key", "")).strip()

                analysis = LLM.analyze_screen(
                    goal=goal or "Navigate portal",
                    page_url=clean_url,
                    page_title=page_title,
                    dom_elements=dom_elements,
                    past_activities=past_activities,
                    step_count=step_num,
                    screenshot_base64=screenshot_b64,
                    user_note=user_note,
                    override_provider=override_provider,
                    override_api_key=override_api_key,
                )

                step_id = new_id("step")
                conn.execute(
                    """
                    INSERT INTO procedure_steps
                        (id, session_id, step_number, page_url_path, screen_summary, instruction_text, target_hint, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        step_id,
                        session_id,
                        step_num,
                        clean_url,
                        analysis.get("screen_summary", ""),
                        analysis.get("next_action", ""),
                        analysis.get("target_hint", ""),
                        utc_now_iso(),
                    ),
                )

            analysis["session_id"] = session_id
            analysis["step_id"] = step_id
            analysis["step_number"] = step_num
            analysis.setdefault("provider", LLM.provider_name)
            self._send_json(200, analysis)
            return

        if path == "/api/v1/guidance/chat":
            question = str(body.get("question", "")).strip()
            if not question:
                self._send_json(400, {"error": "question is required"})
                return
            session_id = body.get("session_id")
            goal = str(body.get("goal", ""))
            page_title = str(body.get("page_title", ""))
            dom_elements = sanitize_dom_elements(body.get("dom_elements") or [])
            screenshot_b64 = body.get("screenshot_base64")
            override_provider = str(self.headers.get("X-LLM-Provider", "")).strip()
            override_api_key = str(self.headers.get("X-LLM-Api-Key", "")).strip()

            with get_conn() as conn:
                act_rows = conn.execute(
                    "SELECT * FROM academic_activities WHERE user_id = ? ORDER BY completed_at DESC",
                    (DEFAULT_USER_ID,),
                ).fetchall()
                past_activities = [row_to_dict(r) for r in act_rows]

                result = LLM.answer_query(
                    question=question,
                    goal=goal,
                    page_title=page_title,
                    dom_elements=dom_elements,
                    past_activities=past_activities,
                    screenshot_base64=screenshot_b64,
                    override_provider=override_provider,
                    override_api_key=override_api_key,
                )

                now = utc_now_iso()
                valid_session_id = None
                if session_id:
                    exists = conn.execute("SELECT id FROM procedure_sessions WHERE id = ?", (session_id,)).fetchone()
                    if exists:
                        valid_session_id = session_id
                conn.execute(
                    "INSERT INTO chat_messages (id, session_id, user_id, role, content, created_at) VALUES (?, ?, ?, 'user', ?, ?)",
                    (new_id("msg"), valid_session_id, DEFAULT_USER_ID, question, now),
                )
                conn.execute(
                    "INSERT INTO chat_messages (id, session_id, user_id, role, content, created_at) VALUES (?, ?, ?, 'assistant', ?, ?)",
                    (new_id("msg"), valid_session_id, DEFAULT_USER_ID, result["answer"], now),
                )

            self._send_json(200, result)
            return

        if path == "/api/v1/qa/train":
            new_pairs = body.get("qa_pairs") or []
            if new_pairs and not isinstance(new_pairs, list):
                self._send_json(400, {"error": "qa_pairs must be a list of {question, answer, module?}"})
                return
            model = LLM.qa_retriever.retrain(new_pairs=new_pairs)
            self._send_json(
                200,
                {
                    "status": "trained",
                    "model_type": model.get("model_type"),
                    "trained_at": model.get("trained_at"),
                    "num_records": model.get("num_records"),
                    "vocab_size": model.get("vocab_size"),
                    "eval_metrics": model.get("eval_metrics"),
                },
            )
            return

        if path == "/api/v1/guidance/feedback":
            step_id = str(body.get("step_id", "")).strip()
            feedback = str(body.get("feedback", "")).strip()
            if feedback not in {"helpful", "unclear", "none"}:
                self._send_json(400, {"error": "feedback must be helpful, unclear, or none"})
                return
            with get_conn() as conn:
                cur = conn.execute("UPDATE procedure_steps SET user_feedback = ? WHERE id = ?", (feedback, step_id))
                if cur.rowcount == 0:
                    self._send_json(404, {"error": "Step not found"})
                    return
            self._send_json(200, {"step_id": step_id, "user_feedback": feedback})
            return

        if path == "/api/v1/profile":
            with get_conn() as conn:
                row = conn.execute("SELECT * FROM users WHERE id = ?", (DEFAULT_USER_ID,)).fetchone()
            self._send_json(200, row_to_dict(row) if row else {"id": DEFAULT_USER_ID, "display_name": "Heena"})
            return

        if path == "/api/v1/qa/dataset":
            model = LLM.qa_retriever.get_model()
            modules = sorted({d["module"] for d in model.get("documents", []) if d.get("module")})
            pairs = [
                {
                    "id": d["id"],
                    "module": d["module"],
                    "question": d["question"],
                    "answer": d["answer"],
                }
                for d in model.get("documents", [])
            ]
            self._send_json(
                200,
                {
                    "model_type": model.get("model_type"),
                    "trained_at": model.get("trained_at"),
                    "num_records": model.get("num_records"),
                    "vocab_size": model.get("vocab_size"),
                    "eval_metrics": model.get("eval_metrics"),
                    "modules": modules,
                    "qa_pairs": pairs,
                },
            )
            return

        if path == "/api/v1/activities":
            title = str(body.get("title", "")).strip()
            if not title:
                self._send_json(400, {"error": "title is required"})
                return
            category = str(body.get("category", "")).strip() or _infer_category(title)
            portal_domain = str(body.get("portal_domain", "localhost")).strip()
            academic_term = str(body.get("academic_term", "Current Term")).strip()
            window_start = body.get("window_start")
            window_end = body.get("window_end")
            summary_steps = body.get("summary_steps") or []
            notes = str(body.get("notes", "")).strip()
            session_id = body.get("session_id")
            create_next_year_reminder = bool(body.get("create_next_year_reminder", False))

            aid = new_id("act")
            now = utc_now_iso()
            with get_conn() as conn:
                if session_id and not summary_steps:
                    st_rows = conn.execute(
                        "SELECT instruction_text FROM procedure_steps WHERE session_id = ? ORDER BY step_number ASC",
                        (session_id,),
                    ).fetchall()
                    summary_steps = [r["instruction_text"] for r in st_rows]
                if session_id:
                    conn.execute(
                        "UPDATE procedure_sessions SET status = 'completed', completed_at = ? WHERE id = ?",
                        (now, session_id),
                    )

                conn.execute(
                    """
                    INSERT INTO academic_activities
                        (id, user_id, title, category, portal_domain, academic_term,
                         window_start, window_end, summary_steps, notes, completed_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        aid,
                        DEFAULT_USER_ID,
                        title,
                        category,
                        portal_domain,
                        academic_term,
                        window_start,
                        window_end,
                        json.dumps(summary_steps),
                        notes,
                        now,
                    ),
                )

                created_reminder = None
                if create_next_year_reminder:
                    base_date = window_start or window_end or now[:10]
                    try:
                        due_dt = parse_due_datetime(str(base_date))
                    except ValueError:
                        due_dt = parse_due_datetime(now[:10])
                    from datetime import timedelta

                    next_year_due = (due_dt + timedelta(days=350)).replace(microsecond=0).isoformat()
                    rid = new_id("rem")
                    conn.execute(
                        """
                        INSERT INTO reminders
                            (id, user_id, activity_id, title, category, due_at, lead_days, recurrence, status, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, '[14, 7, 1]', 'annual', 'scheduled', ?)
                        """,
                        (rid, DEFAULT_USER_ID, aid, f"Prepare for next {title}", category, next_year_due, now),
                    )
                    r_row = conn.execute("SELECT * FROM reminders WHERE id = ?", (rid,)).fetchone()
                    if r_row:
                        created_reminder = enrich_reminder(row_to_dict(r_row))

                row = conn.execute("SELECT * FROM academic_activities WHERE id = ?", (aid,)).fetchone()
                res = row_to_dict(row)
                if created_reminder:
                    res["created_reminder"] = created_reminder
            self._send_json(201, res)
            return

        if path == "/api/v1/reminders":
            title = str(body.get("title", "")).strip()
            due_raw = str(body.get("due_at", "")).strip()
            if not title or not due_raw:
                self._send_json(400, {"error": "title and due_at are required"})
                return
            try:
                due_iso = parse_due_datetime(due_raw).replace(microsecond=0).isoformat()
            except ValueError as exc:
                self._send_json(400, {"error": str(exc)})
                return

            category = str(body.get("category", "")).strip() or _infer_category(title)
            recurrence = str(body.get("recurrence", "none")).strip()
            if recurrence not in {"none", "semester", "annual"}:
                self._send_json(400, {"error": "recurrence must be none, semester, or annual"})
                return
            lead_days = body.get("lead_days") or [14, 7, 1]
            rid = new_id("rem")
            now = utc_now_iso()
            with get_conn() as conn:
                conn.execute(
                    """
                    INSERT INTO reminders
                        (id, user_id, activity_id, title, category, due_at, lead_days, recurrence, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)
                    """,
                    (
                        rid,
                        DEFAULT_USER_ID,
                        body.get("activity_id"),
                        title,
                        category,
                        due_iso,
                        json.dumps(lead_days),
                        recurrence,
                        now,
                    ),
                )
                row = conn.execute("SELECT * FROM reminders WHERE id = ?", (rid,)).fetchone()
            self._send_json(201, enrich_reminder(row_to_dict(row)))
            return

        self._send_json(404, {"error": f"Unknown route: {path}"})

    def do_PATCH(self) -> None:
        path = urlparse(self.path).path
        try:
            body = self._read_json()
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
            return

        if path == "/api/v1/profile":
            display_name = str(body.get("display_name", "")).strip()
            email = str(body.get("email", "")).strip()
            with get_conn() as conn:
                if display_name:
                    conn.execute("UPDATE users SET display_name = ? WHERE id = ?", (display_name[:60], DEFAULT_USER_ID))
                if email:
                    conn.execute("UPDATE users SET email = ? WHERE id = ?", (email[:120], DEFAULT_USER_ID))
                row = conn.execute("SELECT * FROM users WHERE id = ?", (DEFAULT_USER_ID,)).fetchone()
            self._send_json(200, row_to_dict(row) if row else {})
            return

        if not path.startswith("/api/v1/reminders/"):
            self._send_json(404, {"error": f"Unknown route: {path}"})
            return
        reminder_id = path.removeprefix("/api/v1/reminders/").strip("/")

        new_status = str(body.get("status", "")).strip()
        if new_status not in {"scheduled", "notified", "completed", "dismissed"}:
            self._send_json(400, {"error": "Invalid reminder status"})
            return

        with get_conn() as conn:
            result = complete_and_rollover_reminder(conn, reminder_id, new_status)
        if not result:
            self._send_json(404, {"error": "Reminder not found"})
            return
        self._send_json(200, result)

    def do_DELETE(self) -> None:
        path = urlparse(self.path).path
        if not path.startswith("/api/v1/reminders/"):
            self._send_json(404, {"error": f"Unknown route: {path}"})
            return
        reminder_id = path.removeprefix("/api/v1/reminders/").strip("/")
        with get_conn() as conn:
            cur = conn.execute("DELETE FROM reminders WHERE id = ?", (reminder_id,))
        if cur.rowcount == 0:
            self._send_json(404, {"error": "Reminder not found"})
            return
        self._send_json(200, {"deleted": reminder_id})


def _infer_category(text: str) -> str:
    low = text.lower()
    if "course" in low or "regist" in low or "enroll" in low:
        return "course_registration"
    if "exam" in low:
        return "exam_form"
    if "scholar" in low:
        return "scholarship"
    if "fee" in low or "tuition" in low or "pay" in low:
        return "fee_payment"
    if "assign" in low:
        return "assignment"
    return "other"


def run_server(host: str = "127.0.0.1", port: int = 8000) -> None:
    init_db()
    server = ThreadingHTTPServer((host, port), AssistantRequestHandler)
    print(f"Smart Application Assistant Backend API running at http://{host}:{port} (LLM provider: {LLM.provider_name})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.server_close()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    host = os.environ.get("HOST", "127.0.0.1")
    run_server(host=host, port=port)
