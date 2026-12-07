# Implementation Roadmap

**Project:** Smart Application Assistant  
**Last Updated:** 2026-11-30  

---

## Overview

The project is organized into five incremental phases, prioritizing **explicit privacy/consent**, **reliable live screen guidance**, and **smart academic reminders & historical continuity**.

```
Phase 0: Foundation ──▶ Phase 1: Live Screen MVP ──▶ Phase 2: Form & Query Assist
                                                               │
                                                               ▼
Phase 4: Hardening & Release ◀── Phase 3: Reminders & Past Year Tracking
```

---

## Phase 0: Foundation & Project Setup
**Objective:** Establish repository structure, development environment, database schema, and privacy guardrails.

### Deliverables
- Monorepo layout:
  - `/extension` — Browser extension (Manifest V3, TypeScript, React, Side Panel)
  - `/backend` — API server (FastAPI or Node/TS), DB models, migrations
  - `/shared` — Shared schemas/types for DOM snapshots & guidance responses
- Database schema & initial migrations (`users`, `procedure_sessions`, `procedure_steps`, `academic_activities`, `reminders`).
- Local development `.env.example` and health-check endpoint (`GET /health`).
- Base client-side PII redaction utility with unit tests.

### Exit Criteria
- Extension loads cleanly in Chrome/Edge with an empty Side Panel.
- Backend starts locally, connects to DB, and passes health + redaction unit tests.

---

## Phase 1: Live Screen Understanding & Step Guidance (MVP)
**Objective:** Deliver the core end-to-end flow from the project abstract: user opens a portal, grants permission, AI analyzes the visible screen, and returns clear next-step instructions.

### Deliverables
- **Permission & Activation UX:** Explicit **Analyze Screen** button and clear active/paused permission indicator in the Side Panel.
- **Content Script Extractor:** Captures sanitized visible interactive DOM nodes (`el_id`, role, text, bounding box, region) while masking sensitive inputs.
- **Viewport Capture:** Background Worker calls `captureVisibleTab` only on user trigger.
- **Guidance Endpoint (`POST /api/v1/guidance/analyze`):** Multimodal LLM integration returning structured JSON step guidance.
- **Step Card UI:** Renders `next_action`, `target_hint`, and `required_inputs` in the Side Panel.

### Exit Criteria
- On a test university/portal page, activating the assistant accurately identifies a target button (e.g., *"Click on the Student Login option at the top right corner"*) within <= 5 seconds.
- Zero raw screenshots are persisted to disk or database.

---

## Phase 2: Application Filling Assistance & AI Query Assistant
**Objective:** Support multi-screen form workflows, element highlighting, error explanation, and ad-hoc chatbot Q&A.

### Deliverables
- **Multi-Step Session Context:** Maintain step-by-step history across page transitions (landing -> login -> dashboard -> form).
- **On-Page Visual Highlighting:** Highlight `target_element_id` on the webpage when clicked or toggled in the Side Panel.
- **Form Field & Error Assistance:** Explain form fields, required documents, and visible validation errors.
- **AI Query Assistant (`POST /api/v1/guidance/chat`):** Answer natural language questions such as *"Where can I find course registration?"* grounded in the visible screen.
- **Step Feedback Loop:** Helpful / Unclear buttons per instruction.

### Exit Criteria
- End-to-end guided walkthrough works across a multi-page sample application form (Course Registration + Scholarship Form test fixtures).

---

## Phase 3: Smart Reminders & Previous Year Activity Tracking
**Objective:** Enable long-term memory of completed procedures and automated deadline notifications across academic terms.

### Deliverables
- **Activity Recording (`POST /api/v1/activities`):** Save completed procedures with portal domain, category, academic term, window dates, and step summary.
- **Deadline Extraction Prompting:** Automatically surface dates detected on portals (e.g., exam fee deadline) with one-click **"Add Reminder"** confirmation.
- **Reminder Scheduler & Notifications:** Background job checking due reminders and delivering browser notifications (plus optional email/push).
- **Annual / Semesterly Recurrence:** Automatically schedule or prompt next-cycle reminders based on recorded registration/exam periods.
- **History Reuse in Live Guidance:** Surface tips from prior year's matching activity when visiting the same portal again.

### Exit Criteria
- Completing a simulated registration flow saves an activity record, creates a scheduled future reminder, and surfaces that past record when revisiting the portal.

---

## Phase 4: Hardening, Privacy Audit & Release Readiness
**Objective:** Ensure safety, accuracy, performance, and accessibility across real-world websites.

### Deliverables
- **Privacy & Redaction Audit:** Automated tests verifying password, card, OTP, and hidden token exclusion across complex DOMs (including shadow DOM and iframes).
- **Cross-Portal Evaluation Suite:** Benchmark accuracy on diverse portal layouts (university ERP, scholarship forms, exam portals, fee gateways).
- **Latency & Cost Optimization:** Resize/compress screenshots before upload; prune redundant DOM nodes.
- **Accessibility & UX Polish:** Keyboard navigation, screen-reader labels, clear error states for offline/rate-limited scenarios.
- **Packaging & Documentation:** Setup guide, user guide, and extension packaging scripts.

### Exit Criteria
- All privacy, unit, and integration test suites pass; documented demo covering all 6 core features from the Project Abstract.
