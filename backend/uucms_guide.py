"""UUCMS (Unified University & College Management System, Karnataka) workflow guide & analyzer."""

from __future__ import annotations

from typing import Any

UUCMS_PORTAL_URL = "https://uucms.karnataka.gov.in/Login/Index_Eng"

UUCMS_WORKFLOWS: list[dict[str, Any]] = [
    {
        "id": "uucms_login",
        "keywords": ["login", "sign in", "register here", "new user", "captcha", "admission"],
        "title": "UUCMS Student Login & New Registration",
        "menu_path": "uucms.karnataka.gov.in -> Login -> Student",
        "steps": [
            "Open https://uucms.karnataka.gov.in/Login/Index_Eng in Chrome or Edge.",
            "Select the 'Student' role option (or click 'New Users? Register Here' if applying fresh for UG/PG admission).",
            "Enter your UUCMS Registration Number / User ID and Password yourself.",
            "Type the security Captcha code shown on screen manually and click 'Login'.",
        ],
        "required_inputs": [
            "UUCMS Registration Number / User ID",
            "Password (kept private — enter directly)",
            "Security Captcha code (enter manually)",
        ],
        "warnings": [
            "Never share your UUCMS password or ask the assistant to solve the Captcha — enter both directly.",
        ],
    },
    {
        "id": "uucms_course_reg",
        "keywords": ["course", "subject", "nep", "sep", "cbcs", "enroll", "registration"],
        "title": "UUCMS Course / Subject Registration",
        "menu_path": "Academics -> Course Registration (or Student Course Details)",
        "steps": [
            "Log into the UUCMS Student Portal.",
            "Open 'Academics' in the main menu and select 'Course Registration' (or 'Student Course Details').",
            "Choose your Scheme (NEP / SEP / CBCS) and current Term / Semester.",
            "Review auto-populated core subjects, select your Open Electives / Skill Enhancement papers per department rules, click 'Save', and submit for college approval.",
        ],
        "required_inputs": [
            "Academic Scheme (NEP / SEP / CBCS) and Semester",
            "Chosen Open Elective / Skill Enhancement subjects",
        ],
        "warnings": [
            "Verify subject codes with your department guidelines before submitting for college approval.",
        ],
    },
    {
        "id": "uucms_exam_fee",
        "keywords": ["exam", "fee", "payment", "pay", "pending", "failed", "receipt", "hall ticket", "admit"],
        "title": "UUCMS Exam Application, Fee Payment & Pending Payment Check",
        "menu_path": "Examination -> Exam Application Form / Student Fee Payment Transaction Details",
        "steps": [
            "Open 'Examination' (or 'Fee Payment') on your UUCMS dashboard.",
            "Review the pre-filled Exam Application Form (subjects, paper codes, marks card/backlog fees) and click 'Proceed to Pay'.",
            "Pay via UPI/QR, Net Banking, Debit Card, or Credit Card without refreshing or pressing Back.",
            "Download and save the 'Fee Payment Receipt / Print Exam Application' immediately.",
            "If a payment failed or shows Pending: go to Exam Menu -> 'Student fee payment transaction details', enter your ID/USN, and click 'Check Payment Status' before paying again.",
        ],
        "required_inputs": [
            "Verified Exam Subjects & Paper Codes",
            "UPI / Net Banking / Card details (entered privately on payment gateway)",
        ],
        "warnings": [
            "Do NOT refresh or press Back during payment processing.",
            "If payment looks pending, always run 'Check Payment Status' before attempting a duplicate payment.",
        ],
    },
    {
        "id": "uucms_results_attendance",
        "keywords": ["result", "grade", "marks", "internal", "attendance", "revaluation", "photocopy"],
        "title": "UUCMS Attendance, Internal Marks, Results & Revaluation",
        "menu_path": "Academics / Examination -> Attendance / Internal Marks / Results",
        "steps": [
            "Log into UUCMS Student Dashboard.",
            "Check 'Attendance' and 'Internal Assessments' under Academics to review faculty-submitted records.",
            "Open 'Examination -> Results / Grade Card' to view or download semester scorecards.",
            "During active revaluation windows, select 'Apply for Revaluation / Photocopy' under Examination.",
        ],
        "required_inputs": ["Academic Term / Semester selection"],
        "warnings": ["Revaluation applications have strict university deadline windows."],
    },
    {
        "id": "uucms_ssp_scholarship",
        "keywords": ["scholarship", "ssp", "caste", "income", "aadhaar", "rd number"],
        "title": "UUCMS & Karnataka State Scholarship Portal (SSP) Sync",
        "menu_path": "Student Profile -> Personal & Enrollment Details (for SSP)",
        "steps": [
            "Note your exact UUCMS Student Registration Number / ID from your UUCMS dashboard.",
            "Verify that your Name, Date of Birth, Category, and RD Numbers in UUCMS match your Aadhaar and Caste/Income certificates.",
            "Apply for post-matric scholarships on the Karnataka State Scholarship Portal (SSP) using your UUCMS ID.",
        ],
        "required_inputs": [
            "UUCMS Student ID / Registration Number",
            "Aadhaar & Caste/Income RD Numbers matching UUCMS records",
        ],
        "warnings": [
            "Mismatches between UUCMS profile details and Aadhaar/RD certificates can delay SSP verification.",
        ],
    },
]


def is_uucms_context(url: str, page_title: str, goal: str, user_note: str = "", question: str = "") -> bool:
    combined = f"{url} {page_title} {goal} {user_note} {question}".lower()
    return "uucms" in combined or "uccms" in combined or "uucms.karnataka.gov.in" in combined


def match_uucms_workflow(text: str) -> dict[str, Any]:
    low = text.lower()
    best = UUCMS_WORKFLOWS[0]
    best_score = -1
    for wf in UUCMS_WORKFLOWS:
        score = sum(1 for kw in wf["keywords"] if kw in low)
        if score > best_score:
            best_score = score
            best = wf
    return best if best_score > 0 else UUCMS_WORKFLOWS[0]


def analyze_uucms_dom_or_screen(
    *,
    goal: str,
    page_url: str,
    page_title: str,
    dom_elements: list[dict[str, Any]],
    screenshot_base64: str | None,
    user_note: str,
) -> dict[str, Any] | None:
    """Provide specialized UUCMS guidance when UUCMS URL or context is active."""
    if not is_uucms_context(page_url, page_title, goal, user_note):
        return None

    combined_text = " ".join(
        [
            goal,
            page_title,
            user_note,
            " ".join(str(el.get("text", "")) for el in dom_elements),
        ]
    ).lower()

    # Check if we actually have UUCMS DOM elements (Extension running on uucms.karnataka.gov.in)
    if dom_elements:
        # Detect UUCMS Login Page
        has_password = any(str(el.get("input_type", "")).lower() == "password" for el in dom_elements)
        student_radio = next(
            (el for el in dom_elements if "student" in str(el.get("text", "") or el.get("label", "")).lower()),
            None,
        )
        if has_password or "index_eng" in page_url.lower():
            wf = UUCMS_WORKFLOWS[0]
            login_btn = next(
                (
                    el
                    for el in dom_elements
                    if el.get("tag") in {"button", "input", "a"}
                    and any(k in str(el.get("text", "") or el.get("aria_label", "")).lower() for k in ("login", "sign in"))
                ),
                None,
            )
            if "new user" in combined_text or "admission" in goal.lower():
                reg_link = next(
                    (el for el in dom_elements if "register" in str(el.get("text", "")).lower()),
                    None,
                )
                if reg_link:
                    return {
                        "screen_summary": f"UUCMS Login & Admission portal ({page_title}).",
                        "detected_page_type": "uucms_login",
                        "next_action": f"Click \"{reg_link.get('text', 'New Users? Register Here')}\" to start a new UG/PG admission registration.",
                        "target_hint": reg_link.get("region", "login form"),
                        "target_element_id": reg_link.get("el_id"),
                        "required_inputs": ["Name, Date of Birth, Mobile, Email, Qualifying Exam details"],
                        "warnings": wf["warnings"],
                        "confidence": 0.94,
                    }

            target = student_radio or login_btn
            return {
                "screen_summary": f"UUCMS Karnataka Login screen ({page_title}).",
                "detected_page_type": "uucms_login",
                "next_action": (
                    "Select the 'Student' option, enter your UUCMS Registration Number / User ID and Password, "
                    "type the Captcha code manually, and click 'Login'."
                ),
                "target_hint": (target or {}).get("region", "center"),
                "target_element_id": (target or {}).get("el_id"),
                "required_inputs": wf["required_inputs"],
                "warnings": wf["warnings"],
                "confidence": 0.94,
            }

        # Let standard DOM matcher continue for logged-in UUCMS pages if specific button is found
        return None

    # No DOM (Live Screen Share Viewing Window of uucms.karnataka.gov.in without Vision API key)
    wf = match_uucms_workflow(f"{goal} {user_note} {page_title}")
    approx_kb = max(1, round(len(screenshot_base64 or "") * 3 / 4 / 1024)) if screenshot_base64 else 0
    step_list = "\n".join(f"{i + 1}. {s}" for i, s in enumerate(wf["steps"]))
    return {
        "screen_summary": (
            f"Viewing UUCMS screen ({page_title or UUCMS_PORTAL_URL})"
            + (f" — live frame captured (~{approx_kb} KB)." if approx_kb else ".")
        ),
        "detected_page_type": "uucms_live_guide",
        "next_action": (
            f"{wf['title']} ({wf['menu_path']}):\n{step_list}"
        ),
        "target_hint": f"UUCMS Menu: {wf['menu_path']}",
        "target_element_id": None,
        "required_inputs": wf["required_inputs"],
        "detected_deadlines": [],
        "warnings": wf["warnings"]
        + (
            [
                "Local offline mode: to read dynamic text/buttons directly off the shared UUCMS pixels, "
                "add a Gemini or OpenAI API key in Vision AI Settings (or load the Chrome Extension directly on uucms.karnataka.gov.in)."
            ]
            if screenshot_base64
            else []
        ),
        "confidence": 0.78,
    }


def answer_uucms_query(question: str, page_title: str = "") -> dict[str, Any] | None:
    """Answer UUCMS-specific portal questions grounded in official UUCMS workflows."""
    low = question.lower()
    if not any(
        kw in low
        for kw in (
            "uucms",
            "uccms",
            "ssp",
            "nep",
            "sep",
            "cbcs",
            "captcha",
            "revaluation",
            "hall ticket",
            "pending",
            "transaction",
            "course",
            "exam",
            "fee",
            "login",
            "register",
            "attendance",
            "internal",
            "result",
            "scholarship",
        )
    ):
        return None

    wf = match_uucms_workflow(low)
    steps_joined = " -> ".join(wf["steps"])
    return {
        "answer": f"**{wf['title']}** (`{wf['menu_path']}`): {steps_joined}",
        "target_element_id": None,
        "grounded_in": "uucms_workflow_guide",
    }
