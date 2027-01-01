# Project State Memory

**Project:** Smart Application Assistant — *An AI-Powered Live Website Navigation and Reminder System*  
**Current Phase:** Working Prototype Implemented (Backend + Chrome Extension MV3 + Interactive Demo)  
**Last Updated:** 2026-11-30  

---

## 1. Current Project Status

| Area | Status | Notes |
| :--- | :--- | :--- |
| **Product Specification (`PRD.md`)** | Complete (Draft v1.0) | Covers all 6 abstract features, user journey, and NFRs. |
| **System Architecture (`ARCHITECTURE.md`)** | Complete (Draft v1.0) | Defines Browser Extension (MV3) + Backend API + Reminder Engine + DB. |
| **Design Spec (`DESIGN.md`)** | Complete (Draft v1.0) | Side Panel UI layout, data models, REST endpoints, structured AI schema. |
| **Roadmap (`ROADMAP.md`)** | Complete (Draft v1.0) | Phases 0–4 defined with deliverables and exit criteria. |
| **Project Rules (`RULES.md`)** | Complete (Draft v1.0) | Privacy, consent, PII redaction, AI grounding, and code quality rules. |
| **Backend (`backend/`, `run_backend.py`)** | Working Prototype | Pure Python 3 stdlib HTTP JSON API (`:8000`) + SQLite DB + PII/Captcha redaction + Reminder Engine + UUCMS workflow analyzer (`uucms_guide.py`) + trained TF-IDF/BM25 Q&A RAG model (`qa_trainer.py`, 55 Q&A pairs from PDF & UUCMS tutorial videos) + LLM Gateway (offline + optional Gemini/OpenAI VLM). |
| **Frontend (`frontend/`, `run_frontend.py`)** | Working Prototype | Standalone static web server (`:3000`) serving the UUCMS Assistant dashboard UI (`index.html`, `portal.css`, `portal.js`) + Google Meet–style Live Screen Viewing Window (`getDisplayMedia`) + `You're all set!` modal. |
| **Browser Extension (`/extension`)** | Working Prototype | Zero-build MV3 extension (including `https://uucms.karnataka.gov.in/*` permission) with Side Panel UI, UUCMS presets, Content Script DOM extractor/redactor/highlighter, and Background Service Worker. |
| **Tests (`/tests`)** | Passing (11/11) | `python3 -m unittest discover -s tests -v` verifies redaction (incl. Captcha), profile API, permission gate, guidance flow, UUCMS login/workflow guidance, live screen-share frame analysis, Q&A model training & RAG retrieval, activity tracking, annual reminder rollover, and standalone frontend server. |

---

## 2. Core Product Scope (Canonical Reference)

Derived directly from the Project Abstract:
1. **Live Screen Understanding:** Permission-based analysis of visible website layout, fields, buttons, and instructions.
2. **Step-by-Step Website Guidance:** Clear instructions on what to click, where to navigate, and what info to provide.
3. **Application Filling Assistance:** Support for course registration, examination forms, scholarship applications, fee payments, and other online forms.
4. **Smart Reminders and Notifications:** Timely alerts for registration dates, exam forms, assignments, fee payments, and deadlines.
5. **Previous Year Activity Tracking:** Persisting academic schedules and completed procedures to assist in future academic cycles.
6. **AI Query Assistant:** Conversational Q&A (e.g., *"Where can I find course registration?"*).

---

## 3. Architectural & Design Decisions Log

| Date | Decision | Rationale | Status |
| :--- | :--- | :--- | :--- |
| 2026-11-30 | **Browser Extension (Manifest V3 Side Panel) + Backend Service** | Side panel keeps guidance visible alongside any website without obscuring UI; backend handles multimodal orchestration, persistent history, and scheduled reminders. | Proposed (Confirm in Phase 0) |
| 2026-11-30 | **Hybrid Screen Understanding (Sanitized DOM + Viewport Screenshot)** | DOM provides exact element selectors/regions for highlighting and PII filtering; screenshot captures visual layout, icons, and canvas/CSS cues. | Proposed (Confirm in Phase 0) |
| 2026-11-30 | **Ephemeral Screenshot Policy + Client-Side Redaction** | Protects student credentials, payment details, and personal data by never storing raw screenshots and masking sensitive inputs before transmission. | Mandatory (`RULES.md`) |
| 2026-11-30 | **Advisory-Only Guidance (Human-in-the-Loop)** | Avoids unauthorized submissions or payments on critical academic/financial portals. | Mandatory (`RULES.md`) |
| 2026-11-30 | **Pure Python 3 Stdlib Backend + Zero-Build MV3 Extension** | Host environment has Python 3.14.4 without Node/npm/pip, so prototype uses stdlib `http.server` + `sqlite3` + vanilla ES6/CSS, requiring zero external dependencies. | Implemented |
| 2026-11-30 | **Dual-Mode LLM Gateway** | Supports live `GEMINI_API_KEY` / `OPENAI_API_KEY` multimodal calls plus a deterministic screen-grounded fallback so the prototype runs reliably offline. | Implemented |
| 2026-12-07 | **GitHub Repository & Sync Workflow** | Created `https://github.com/heenasalma45-eng/smartapplicationassistant` and added rule in `RULES.md` to commit and push verified changes after every update. | Active |

---

## 4. Next Actions (Phase 2–4 Enhancements)

1. Load `/extension` unpacked in Chrome/Edge and verify live `captureVisibleTab` + `chrome.notifications` across external university portals.
2. Add user authentication/multi-user isolation if deploying beyond local single-user prototype.
3. Expand cross-portal evaluation fixtures (shadow DOM, iframes, multi-page scholarship workflows).

---

## 5. Session Changelog

- **2026-11-30:** Initialized project documentation (`PRD.md`, `ARCHITECTURE.md`, `DESIGN.md`, `ROADMAP.md`, `RULES.md`, `STATE_MEMORY.md`).
- **2026-11-30:** Implemented working prototype (`backend/`, `extension/`, `demo/`, `tests/`, `README.md`) and verified 6/6 automated tests passing.
- **2026-12-07:** Added Google Meet–style Live Screen Viewing Window (`getDisplayMedia`) for external tabs, linked GitHub repository `heenasalma45-eng/smartapplicationassistant`, and added dedicated **UUCMS (`uucms.karnataka.gov.in`)** workflow analysis, Q&A, Captcha redaction, and quick preset chips (`9/9` tests passing).
- **2026-12-17:** Redesigned `/demo` UI to match the 4-panel UUCMS Assistant visual mockup (`Hello, Heena!`, dark navy sidebar, `Exams`, `Updates & Announcements`, voice/waveform & mini-preview `UUCMS Assistant`, completion modal, and `/api/v1/profile`).
- **2026-12-20:** Separated codebase into pure Backend (`backend/` + `run_backend.py` on port `8000`) and standalone Frontend (`frontend/` + `run_frontend.py` on port `3000`), removed `demo/`, and verified `10/10` tests passing.
- **2026-12-20:** Created `APIS_AND_RESOURCES.md` documenting all internal REST APIs, frontend routes, external Vision/UUCMS endpoints, Browser Web APIs, Chrome MV3 APIs, database tables, and runtime/environment resources.
- **2026-12-28:** Refined `frontend/` (`index.html`, `portal.css`, `portal.js`) and `backend/db.py` seed count to pixel-match the 4-panel UUCMS Assistant visual mockup (clean 5-item sidebar with `Notifications 2`, curved cloud hero, two-line quick cards, dimmed recording backdrop + mini-preview cursor, portal-only blur on `You're all set!` modal).
- **2027-01-01:** Trained UUCMS Q&A Retrieval Model (`backend/qa_trainer.py`, `backend/knowledge_base/uucms_qa_dataset.json`) on 55 Q&A pairs covering the 13-page UUCMS training guide and tutorial MP4 videos (Principal course approval, 5-attempt blocked account unblock, ODP validity/reuse/resend, password change & 3-min OTP, and Students Manual), added `/api/v1/qa/dataset` & `/api/v1/qa/train`, integrated RAG into `LLMGateway` and Settings UI.