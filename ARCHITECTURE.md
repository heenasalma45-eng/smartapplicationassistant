# System Architecture

**Project:** Smart Application Assistant  
**Last Updated:** 2026-11-30  

---

## 1. Architectural Overview

Smart Application Assistant uses a **Client–Backend–AI** architecture designed around a **Browser Extension (Manifest V3)** paired with a **Backend API & Reminder Service**.

Because live website navigation requires direct visibility into the user's active browser tab while reminders, activity history, and multimodal LLM calls require durable storage and secure API orchestration, splitting responsibilities between the browser client and backend service provides the cleanest security and scalability boundary.

```
+-----------------------------------------------------------------------------------+
|                               USER'S BROWSER                                      |
|                                                                                   |
|  +---------------------------+        +----------------------------------------+  |
|  |   Active Website Tab      |        |   Extension Side Panel (React/TS)      |  |
|  |  (College / Exam Portal)  |        |  - Live Guidance & Chat UI             |  |
|  |                           |        |  - Permission Toggle ("Analyze Screen")|  |
|  |  [Content Script]         |<------>|  - Step Progress & Checklist           |  |
|  |  - Sanitized DOM/A11y     |        |  - Reminders & Past Activity Tabs      |  |
|  |  - PII Input Redaction    |        +-------------------+--------------------+  |
|  |  - Element Highlighter    |                            |                       |
|  +-------------+-------------+                            |                       |
|                |                                          v                       |
|                |         +-----------------------------------------------------+  |
|                +-------->|   Extension Background Service Worker               |  |
|                          |   - Permission & Session State                      |  |
|                          |   - captureVisibleTab() (only on user trigger)      |  |
|                          |   - Local Browser Notifications                     |  |
|                          +------------------------+----------------------------+  |
+---------------------------------------------------|-------------------------------+
                                                    | HTTPS (JSON + Auth Token)
                                                    v
+-----------------------------------------------------------------------------------+
|                            BACKEND SERVICE (FastAPI / Node)                       |
|                                                                                   |
|  +------------------------+   +------------------------+   +-------------------+  |
|  | Guidance Orchestrator  |   | AI Query & History RAG |   | Reminder Engine   |  |
|  | - Screen Context Prep  |   | - Procedure Matching   |   | - Cron / Job Queue|  |
|  | - Multimodal Prompting |   | - Academic Q&A         |   | - Annual Recurrence| |
|  | - Structured Step Parse|   +-----------+------------+   | - Push / Email    |  |
|  +-----------+------------+               |                +---------+---------+  |
|              |                            |                          |            |
|              v                            v                          v            |
|  +------------------------+   +------------------------------------------------+  |
|  | Multimodal LLM Gateway |   | Data Persistence Layer (PostgreSQL / SQLite)   |  |
|  | (Vision + Structured   |   | - Users & Preferences                          |  |
|  |  JSON Output)          |   | - Procedure Sessions & Steps                   |  |
|  +------------------------+   | - Academic Activities & Schedules                |  |
|                               | - Reminders & Notification Logs                |  |
|                               +------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

---

## 2. Core Components

### 2.1 Browser Extension (Client Layer)
- **Side Panel UI:** Persistent assistant drawer next to the active webpage. Displays the permission status, current goal, step-by-step guidance cards, AI chat thread, upcoming reminders, and previous-year activity history.
- **Content Script:** Injected into active tabs only when needed/permitted. Responsible for:
  - Extracting a lightweight, sanitized **Accessibility / DOM Tree** (interactive elements: buttons, links, inputs, labels, headings, visible alerts, and bounding boxes).
  - **Local Redaction:** Stripping values from `<input type="password">`, credit card fields, hidden tokens, and sensitive inputs before anything leaves the page.
  - **Visual Highlighter:** Optionally rendering a non-intrusive highlight ring/tooltip on the webpage element recommended by the assistant.
- **Background Service Worker:** Coordinates communication between the Side Panel, Content Script, and Backend API; captures the visible viewport screenshot (`chrome.tabs.captureVisibleTab`) strictly upon explicit user action; displays local OS/browser notifications for due reminders.

### 2.2 Backend Application Server (Orchestration Layer)
- **Guidance Orchestrator:** Receives the user's goal, current session history, viewport screenshot, and sanitized DOM tree. Invokes the Multimodal LLM Gateway with strict structured-output constraints to produce the next actionable step.
- **AI Query & History Service:** Handles open-ended user questions (e.g., *"Where can I find course registration?"*) by combining current screen state with saved past procedures for that domain/institution.
- **Activity & Schedule Manager:** Stores completed procedure summaries, detected or user-entered academic schedules (term, portal, dates), and maps recurring cycles (semesterly/annual).
- **Reminder & Notification Scheduler:** Background worker/cron job that evaluates upcoming deadlines and dispatches notifications via Web Push / Extension polling / Email.

### 2.3 Data & AI Layer
- **Relational Database (PostgreSQL for production; SQLite for local development):** Stores structured entities (`users`, `procedure_sessions`, `procedure_steps`, `academic_activities`, `reminders`, `chat_messages`).
- **Multimodal LLM Gateway:** Abstracted provider interface supporting vision + text inputs and JSON schema responses so the underlying model can be swapped without changing application logic.
- **Ephemeral Media Handling:** Viewport screenshots are held in memory only for the duration of the inference request and discarded immediately afterward (never persisted to disk by default).

---

## 3. Primary Data Flows

### 3.1 Live Screen Analysis & Step Guidance Flow
1. User clicks **Analyze Screen** (or enables **Guided Step Mode** for the active session).
2. Content Script collects sanitized interactive DOM nodes + bounding boxes (redacting sensitive input values).
3. Background Worker captures the visible tab screenshot.
4. Extension sends `{ session_id, goal, url, page_title, dom_summary, screenshot_base64 }` to `POST /api/v1/guidance/analyze`.
5. Guidance Orchestrator validates payload, checks session context + matching historical procedures, and calls the Multimodal LLM.
6. LLM returns structured JSON: `{ screen_summary, next_action, target_hint, target_element_id, required_inputs, confidence }`.
7. Backend logs the step metadata (without raw screenshot or PII) and returns the response.
8. Side Panel renders the instruction card (e.g., *"Click **Student Login** at the top right corner"*), and Content Script optionally highlights the matching element on the page.

### 3.2 Activity Saving & Future Reminder Flow
1. When a user finishes a procedure (e.g., Course Registration) or clicks **Save Activity**, the Extension sends a completion event to `POST /api/v1/activities`.
2. Backend summarizes the procedure steps, domain, and academic period (e.g., *Fall 2026 Course Registration, Nov 15 – Nov 30*).
3. System suggests follow-up / next-cycle reminders (e.g., *"Remind me 14 days before next year's Fall registration window"*).
4. Upon user confirmation, rows are written to `academic_activities` and `reminders`.
5. Scheduler triggers notifications at configured lead times and attaches a link/reference to the saved previous-year steps.

---

## 4. Security, Privacy & Trust Boundaries

1. **Zero Passive Capture:** No DOM scraping or screenshots run automatically in the background across tabs. Capture requires explicit user trigger per step or an active, visibly badged session toggle.
2. **Client-Side Redaction First:** Sensitive form values (`password`, `tel`, `email` values if opted out, `cc-*`, SSN/ID patterns) are masked inside the Content Script *before* serialization.
3. **Ephemeral Vision Payloads:** Screenshots are processed in memory and not stored in databases or logs.
4. **Domain Allow/Block Controls:** Users can pause or exclude sensitive sites (e.g., banking) from ever being analyzed.
5. **Human-in-the-Loop Actions:** The extension only highlights and advises; it never clicks "Submit" or "Pay" on behalf of the user.

---

## 5. Recommended Technology Stack

| Layer | Recommended Choice | Rationale |
| :--- | :--- | :--- |
| **Browser Extension** | TypeScript + React + Vite (Manifest V3, Chrome/Edge Side Panel API) | Native side-panel UX, strong typing, fast iteration, standard browser APIs. |
| **Backend API** | Python + FastAPI (or Node.js + TypeScript) | Clean async I/O, Pydantic schema validation, great AI SDK ecosystem. |
| **Database** | PostgreSQL (SQLite for local dev) + SQLAlchemy/Prisma | Reliable relational integrity for schedules, procedures, and reminders. |
| **Scheduler** | APScheduler / Celery / Cron worker | Simple, dependable periodic evaluation of upcoming reminder windows. |
| **AI Provider** | Multimodal Vision-Language Model (abstracted behind `LLMClient`) | Required to understand visual page layout alongside DOM structure. |

> *Note:* Final tech stack selections will be locked in during Phase 0 setup and recorded in `STATE_MEMORY.md`.
