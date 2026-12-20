"""End-to-end unit and API integration tests for Smart Application Assistant prototype."""

from __future__ import annotations

import json
import os
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

from backend import db, redaction
from backend.server import AssistantRequestHandler
from frontend.server import FrontendRequestHandler


class RedactionTests(unittest.TestCase):
    def test_sanitize_url_strips_sensitive_tokens(self) -> None:
        raw = "https://portal.agnes.edu/login?token=secret123&term=fall&auth=abc#frag"
        cleaned = redaction.sanitize_url_path(raw)
        self.assertNotIn("secret123", cleaned)
        self.assertNotIn("abc", cleaned)
        self.assertNotIn("#frag", cleaned)
        self.assertIn("term=fall", cleaned)

    def test_sanitize_dom_masks_passwords_and_strips_values(self) -> None:
        elements = [
            {
                "el_id": "saa-1",
                "tag": "input",
                "input_type": "password",
                "label": "Portal Password",
                "value": "my-super-secret",
            },
            {
                "el_id": "saa-2",
                "tag": "input",
                "input_type": "text",
                "label": "Card Number",
                "value": "4111 2222 3333 4444",
            },
            {
                "el_id": "saa-3",
                "tag": "input",
                "input_type": "text",
                "label": "Enter Security Captcha",
                "value": "AB12C",
            },
        ]
        cleaned = redaction.sanitize_dom_elements(elements)
        self.assertTrue(cleaned[0]["sensitive"])
        self.assertNotIn("value", cleaned[0])
        self.assertTrue(cleaned[0]["has_value"])
        self.assertEqual(cleaned[0]["text"], "[REDACTED]")
        self.assertTrue(cleaned[1]["sensitive"])
        self.assertNotIn("value", cleaned[1])
        self.assertTrue(cleaned[2]["sensitive"])
        self.assertEqual(cleaned[2]["text"], "[REDACTED]")


class ApiIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._tmpdir = tempfile.TemporaryDirectory()
        cls._db_path = Path(cls._tmpdir.name) / "test_assistant.db"
        os.environ["SAA_DB_PATH"] = str(cls._db_path)
        os.environ["SAA_QUIET"] = "1"
        db.init_db(cls._db_path, seed_demo=True)

        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), AssistantRequestHandler)
        cls.port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()
        cls._tmpdir.cleanup()
        os.environ.pop("SAA_DB_PATH", None)

    def _req(self, method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Content-Type": "application/json"} if body is not None else {}
        req = urllib.request.Request(f"{self.base_url}{path}", data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            with err:
                return err.code, json.loads(err.read().decode("utf-8"))

    def test_health_and_profile_endpoints(self) -> None:
        status, root = self._req("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("Backend API", root["service"])

        status, body = self._req("GET", "/health")
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "ok")

        p_status, prof = self._req("GET", "/api/v1/profile")
        self.assertEqual(p_status, 200)
        self.assertEqual(prof["display_name"], "Heena")
        u_status, updated = self._req("PATCH", "/api/v1/profile", {"display_name": "Heena S."})
        self.assertEqual(u_status, 200)
        self.assertEqual(updated["display_name"], "Heena S.")
        self._req("PATCH", "/api/v1/profile", {"display_name": "Heena"})

    def test_permission_gate_blocks_unpermitted_analysis(self) -> None:
        status, body = self._req(
            "POST",
            "/api/v1/guidance/analyze",
            {"permission_granted": False, "goal": "Course registration", "dom_elements": []},
        )
        self.assertEqual(status, 403)
        self.assertIn("permission", body["error"].lower())

    def test_course_registration_guided_flow_and_activity_tracking(self) -> None:
        # 1. Landing page -> should recommend clicking Student Login at top right corner
        status, step1 = self._req(
            "POST",
            "/api/v1/guidance/analyze",
            {
                "permission_granted": True,
                "goal": "Register for Fall courses",
                "url": "http://localhost:8000/portal/home",
                "page_title": "Agnes University — home",
                "dom_elements": [
                    {
                        "el_id": "saa-1",
                        "tag": "button",
                        "role": "button",
                        "text": "Student Login",
                        "region": "top-right",
                    },
                    {
                        "el_id": "saa-2",
                        "tag": "div",
                        "text": "Fall Course Registration Deadline: 2026-12-10",
                        "region": "center",
                    },
                ],
            },
        )
        self.assertEqual(status, 200)
        self.assertIn("Student Login", step1["next_action"])
        self.assertIn("top right corner", step1["next_action"].lower())
        self.assertEqual(step1["target_element_id"], "saa-1")
        self.assertIsNotNone(step1["matching_past_activity"])
        self.assertTrue(len(step1["detected_deadlines"]) >= 1)

        # 2. Dashboard -> AI Query Assistant ("Where can I find course registration?")
        status, chat_resp = self._req(
            "POST",
            "/api/v1/guidance/chat",
            {
                "session_id": step1["session_id"],
                "goal": "Register for Fall courses",
                "page_title": "Student Services Dashboard",
                "question": "Where can I find course registration?",
                "dom_elements": [
                    {
                        "el_id": "saa-10",
                        "tag": "button",
                        "role": "button",
                        "text": "Open Course Registration",
                        "region": "center",
                    }
                ],
            },
        )
        self.assertEqual(status, 200)
        self.assertIn("Open Course Registration", chat_resp["answer"])
        self.assertEqual(chat_resp["target_element_id"], "saa-10")

        # 3. Save completed activity & auto-schedule next year's reminder
        status, act_resp = self._req(
            "POST",
            "/api/v1/activities",
            {
                "session_id": step1["session_id"],
                "title": "Fall 2026 Course Registration",
                "academic_term": "Fall 2026",
                "create_next_year_reminder": True,
            },
        )
        self.assertEqual(status, 201)
        self.assertIn("created_reminder", act_resp)
        self.assertEqual(act_resp["created_reminder"]["recurrence"], "annual")

    def test_live_screen_share_frame_analysis_without_dom(self) -> None:
        fake_jpeg_b64 = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP///w=="
        status, resp = self._req(
            "POST",
            "/api/v1/guidance/analyze",
            {
                "permission_granted": True,
                "goal": "Complete UUCMS exam application and fee payment",
                "url": "https://uucms.karnataka.gov.in/Login/Index_Eng",
                "page_title": "UUCMS Portal Tab",
                "dom_elements": [],
                "screenshot_base64": fake_jpeg_b64,
                "user_note": "Looking at UUCMS exam fee screen",
            },
        )
        self.assertEqual(status, 200)
        self.assertEqual(resp["detected_page_type"], "uucms_live_guide")
        self.assertIn("Proceed to Pay", resp["next_action"])
        self.assertFalse(resp["vision_active"])
        # Verify raw screenshot base64 is never persisted in session steps
        s_status, sess = self._req("GET", f"/api/v1/sessions/{resp['session_id']}")
        self.assertEqual(s_status, 200)
        self.assertNotIn("/9j/4AAQ", json.dumps(sess))

    def test_uucms_login_dom_and_workflow_qa(self) -> None:
        status, resp = self._req(
            "POST",
            "/api/v1/guidance/analyze",
            {
                "permission_granted": True,
                "goal": "UUCMS Student Login and Course Registration",
                "url": "https://uucms.karnataka.gov.in/Login/Index_Eng",
                "page_title": "UUCMS - The Unified University & College Management System",
                "dom_elements": [
                    {"el_id": "saa-1", "tag": "input", "input_type": "radio", "label": "Student", "region": "center"},
                    {"el_id": "saa-2", "tag": "input", "input_type": "password", "label": "Password", "region": "center"},
                    {"el_id": "saa-3", "tag": "button", "role": "button", "text": "Login", "region": "center"},
                ],
            },
        )
        self.assertEqual(status, 200)
        self.assertEqual(resp["detected_page_type"], "uucms_login")
        self.assertIn("Captcha", resp["next_action"])

        q_status, q_resp = self._req(
            "POST",
            "/api/v1/guidance/chat",
            {
                "goal": "UUCMS Exam Fee",
                "page_title": "UUCMS Student Dashboard",
                "question": "My UUCMS exam fee payment is pending, how do I check payment status?",
                "dom_elements": [],
            },
        )
        self.assertEqual(q_status, 200)
        self.assertIn("Check Payment Status", q_resp["answer"])
        self.assertEqual(q_resp["grounded_in"], "uucms_workflow_guide")

    def test_generic_live_screen_share_without_uucms(self) -> None:
        fake_jpeg_b64 = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP///w=="
        status, resp = self._req(
            "POST",
            "/api/v1/guidance/analyze",
            {
                "permission_granted": True,
                "goal": "Complete scholarship application",
                "url": "screen://live-viewing-window",
                "page_title": "External Scholarship Portal",
                "dom_elements": [],
                "screenshot_base64": fake_jpeg_b64,
            },
        )
        self.assertEqual(status, 200)
        self.assertEqual(resp["detected_page_type"], "live_screen_share")

    def test_reminder_create_and_annual_rollover(self) -> None:
        status, created = self._req(
            "POST",
            "/api/v1/reminders",
            {"title": "Scholarship Renewal", "due_at": "2026-12-20", "recurrence": "annual"},
        )
        self.assertEqual(status, 201)
        rid = created["id"]

        status, completed = self._req("PATCH", f"/api/v1/reminders/{rid}", {"status": "completed"})
        self.assertEqual(status, 200)
        self.assertEqual(completed["status"], "completed")
        self.assertIn("next_cycle_reminder", completed)
        self.assertTrue(completed["next_cycle_reminder"]["due_at"].startswith("2027-12-20"))

        status, deleted = self._req("DELETE", f"/api/v1/reminders/{rid}")
        self.assertEqual(status, 200)
        self.assertEqual(deleted["deleted"], rid)


class FrontendServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        os.environ["SAA_QUIET"] = "1"
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), FrontendRequestHandler)
        cls.port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def test_frontend_serves_ui_and_assets(self) -> None:
        for asset_path in ("/", "/portal.css", "/portal.js", "/shared/redactor.js", "/ext-ui/sidepanel.html"):
            with urllib.request.urlopen(f"{self.base_url}{asset_path}", timeout=5) as resp:
                self.assertEqual(resp.status, 200)
                body = resp.read().decode("utf-8")
                if asset_path == "/":
                    self.assertIn("UUCMS Assistant", body)
                    self.assertIn("You're all set!", body)
                if asset_path == "/portal.js":
                    self.assertIn("const API_BASE", body)


if __name__ == "__main__":
    unittest.main()
