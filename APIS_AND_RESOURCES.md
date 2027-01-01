# APIs & Resources Reference

**Project:** Smart Application Assistant  
**Last Updated:** 2026-12-20  

This document lists all internal backend endpoints, frontend routes, external AI/portal endpoints, browser Web APIs, Chrome Extension APIs, database tables, environment variables, and runtime dependencies actually used in the codebase.

---

## 1. Internal Backend REST APIs (`http://127.0.0.1:8000`)

Implemented in [backend/server.py](file:///home/sophia77/SmartApplicationAssistant/backend/server.py) and started via [run_backend.py](file:///home/sophia77/SmartApplicationAssistant/run_backend.py).

| Method | Endpoint | Purpose | Source Handler |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Returns backend service metadata, health path, and frontend URL (`http://127.0.0.1:3000`). | `AssistantRequestHandler.do_GET` |
| `GET` | `/health` | Returns server status, active `llm_provider`, and `vision_configured` boolean. | `AssistantRequestHandler.do_GET` |
| `GET` | `/api/v1/profile` | Fetches current student profile (`users` table, default user `Heena`). | `AssistantRequestHandler.do_GET` |
| `PATCH` | `/api/v1/profile` | Updates `display_name` and/or `email` in `users`. | `AssistantRequestHandler.do_PATCH` |
| `POST` | `/api/v1/sessions` | Creates a new guided procedure session (`goal`, `category`, `portal_domain`). | `AssistantRequestHandler.do_POST` |
| `GET` | `/api/v1/sessions/{id}` | Retrieves session details and ordered `procedure_steps`. | `AssistantRequestHandler.do_GET` |
| `POST` | `/api/v1/guidance/analyze` | Analyzes visible DOM elements and/or ephemeral `screenshot_base64`; enforces `permission_granted`; returns next-step guidance. | `AssistantRequestHandler.do_POST` |
| `POST` | `/api/v1/guidance/chat` | Answers natural-language user queries grounded in current screen, UUCMS guide, or past activities. | `AssistantRequestHandler.do_POST` |
| `POST` | `/api/v1/guidance/feedback` | Records user feedback (`helpful`, `unclear`, `none`) for a `step_id`. | `AssistantRequestHandler.do_POST` |
| `GET` | `/api/v1/qa/dataset` | Returns trained Q&A model metadata (`num_records`, `vocab_size`, `eval_metrics`) and UUCMS Q&A pairs. | `AssistantRequestHandler.do_GET` |
| `POST` | `/api/v1/qa/train` | Adds custom Q&A training pairs and retrains the TF-IDF + BM25 retrieval model (`qa_trainer.py`). | `AssistantRequestHandler.do_POST` |
| `GET` | `/api/v1/activities` | Lists saved completed procedures (supports `?portal_domain=` and `?category=` filters). | `AssistantRequestHandler.do_GET` |
| `POST` | `/api/v1/activities` | Saves a completed procedure and optionally creates an annual next-cycle reminder. | `AssistantRequestHandler.do_POST` |
| `GET` | `/api/v1/reminders` | Lists scheduled/completed reminders enriched with `days_remaining`, `urgency`, and `should_notify` (supports `?status=`). | `AssistantRequestHandler.do_GET` |
| `POST` | `/api/v1/reminders` | Creates a new reminder (`title`, `due_at`, `category`, `recurrence`, `lead_days`). | `AssistantRequestHandler.do_POST` |
| `PATCH` | `/api/v1/reminders/{id}` | Updates reminder status; automatically creates the next-cycle reminder when a `semester` or `annual` reminder is marked `completed`. | `AssistantRequestHandler.do_PATCH` |
| `DELETE` | `/api/v1/reminders/{id}` | Deletes a reminder by ID. | `AssistantRequestHandler.do_DELETE` |

### Optional Request Headers (CORS Allowed)
- `Content-Type`, `Authorization`
- `X-LLM-Provider` (`gemini` or `openai`) — optional transient per-request override
- `X-LLM-Api-Key` — optional session-only API key (held in browser `sessionStorage`, never logged or persisted to SQLite)

---

## 2. Internal Frontend Server Routes (`http://127.0.0.1:3000`)

Implemented in [frontend/server.py](file:///home/sophia77/SmartApplicationAssistant/frontend/server.py) and started via [run_frontend.py](file:///home/sophia77/SmartApplicationAssistant/run_frontend.py).

| Method | Route | Resource Served |
| :--- | :--- | :--- |
| `GET` | `/` or `/index.html` | [frontend/index.html](file:///home/sophia77/SmartApplicationAssistant/frontend/index.html) — Main UUCMS Assistant web application |
| `GET` | `/portal.css` | [frontend/portal.css](file:///home/sophia77/SmartApplicationAssistant/frontend/portal.css) — Application styling |
| `GET` | `/portal.js` | [frontend/portal.js](file:///home/sophia77/SmartApplicationAssistant/frontend/portal.js) — UI navigation, Live Screen Viewing Window, voice/chat client |
| `GET` | `/shared/redactor.js` | [extension/content/redactor.js](file:///home/sophia77/SmartApplicationAssistant/extension/content/redactor.js) — Shared DOM extractor, PII/Captcha redactor, element highlighter |
| `GET` | `/ext-ui/*` | [extension/sidepanel/](file:///home/sophia77/SmartApplicationAssistant/extension/sidepanel/sidepanel.html) — Side Panel UI assets |

---

## 3. External APIs & Target Web Portals

| Resource | Endpoint / URL | Purpose | Where Used |
| :--- | :--- | :--- | :--- |
| **Google Gemini API (Optional)** | `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent` | Multimodal vision analysis of shared screen screenshots + DOM and Vision Q&A when `GEMINI_API_KEY` or session Gemini key is provided. | [backend/llm_gateway.py](file:///home/sophia77/SmartApplicationAssistant/backend/llm_gateway.py) |
| **OpenAI Chat Completions API (Optional)** | `https://api.openai.com/v1/chat/completions` (`gpt-4o-mini`) | Multimodal vision analysis and Vision Q&A when `OPENAI_API_KEY` or session OpenAI key is provided. | [backend/llm_gateway.py](file:///home/sophia77/SmartApplicationAssistant/backend/llm_gateway.py) |
| **UUCMS Portal (Target Website)** | `https://uucms.karnataka.gov.in/Login/Index_Eng` | Official Karnataka Unified University & College Management System portal supported via Chrome Extension host permissions, Live Screen Viewing Window, and `uucms_guide.py`. | [backend/uucms_guide.py](file:///home/sophia77/SmartApplicationAssistant/backend/uucms_guide.py), [extension/manifest.json](file:///home/sophia77/SmartApplicationAssistant/extension/manifest.json), [frontend/index.html](file:///home/sophia77/SmartApplicationAssistant/frontend/index.html), [frontend/portal.js](file:///home/sophia77/SmartApplicationAssistant/frontend/portal.js) |
| **Local Offline Fallback Engine** | In-process (`LLMGateway._heuristic_analyze` & `uucms_guide.py`) | Deterministic screen-grounded guidance and UUCMS workflow Q&A when no external Vision API key is set. | [backend/llm_gateway.py](file:///home/sophia77/SmartApplicationAssistant/backend/llm_gateway.py), [backend/uucms_guide.py](file:///home/sophia77/SmartApplicationAssistant/backend/uucms_guide.py) |

---

## 4. Browser Web APIs (Frontend & Extension UI)

| Browser API | Purpose | Where Used |
| :--- | :--- | :--- |
| **Screen Capture API (`navigator.mediaDevices.getDisplayMedia`)** | Captures live browser tabs, windows, or screens (Google Meet–style Viewing Window for external portals such as UUCMS). | [frontend/portal.js](file:///home/sophia77/SmartApplicationAssistant/frontend/portal.js) |
| **HTML5 `<video>` & `<canvas>` (`toDataURL("image/jpeg")`)** | Renders live shared screen preview and extracts ephemeral JPEG frames for analysis. | [frontend/index.html](file:///home/sophia77/SmartApplicationAssistant/frontend/index.html), [frontend/portal.js](file:///home/sophia77/SmartApplicationAssistant/frontend/portal.js) |
| **Fetch API (`fetch`)** | Communicates between Frontend (`:3000`) / Extension and Backend REST API (`:8000`). | [frontend/portal.js](file:///home/sophia77/SmartApplicationAssistant/frontend/portal.js), [extension/sidepanel/sidepanel.js](file:///home/sophia77/SmartApplicationAssistant/extension/sidepanel/sidepanel.js), [extension/background/background.js](file:///home/sophia77/SmartApplicationAssistant/extension/background/background.js) |
| **Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`)** | Optional browser voice-to-text input when clicking the microphone button. | [frontend/portal.js](file:///home/sophia77/SmartApplicationAssistant/frontend/portal.js) |
| **Web Speech Synthesis (`window.speechSynthesis`)** | Optional read-aloud TTS for step guidance when the speaker toggle is enabled. | [frontend/portal.js](file:///home/sophia77/SmartApplicationAssistant/frontend/portal.js) |
| **Web Storage (`sessionStorage`)** | Holds optional session-only Vision provider selection and API key in browser memory for the active tab session. | [frontend/portal.js](file:///home/sophia77/SmartApplicationAssistant/frontend/portal.js), [extension/sidepanel/sidepanel.js](file:///home/sophia77/SmartApplicationAssistant/extension/sidepanel/sidepanel.js) |
| **Window Messaging (`window.postMessage`)** | Bridges DOM extraction and visual highlights between embedded extension Side Panel iframe and host page. | [extension/sidepanel/sidepanel.js](file:///home/sophia77/SmartApplicationAssistant/extension/sidepanel/sidepanel.js) |

---

## 5. Chrome / Edge Extension APIs (Manifest V3)

Declared in [extension/manifest.json](file:///home/sophia77/SmartApplicationAssistant/extension/manifest.json).

| Permission / API | Purpose | Where Used |
| :--- | :--- | :--- |
| `chrome.sidePanel` (`setPanelBehavior`) | Opens the assistant Side Panel when clicking the extension toolbar icon. | [extension/background/background.js](file:///home/sophia77/SmartApplicationAssistant/extension/background/background.js) |
| `chrome.tabs` (`query`, `sendMessage`, `captureVisibleTab`) | Queries active tab, requests sanitized DOM from Content Script, and captures visible viewport screenshot on explicit user action. | [extension/background/background.js](file:///home/sophia77/SmartApplicationAssistant/extension/background/background.js), [extension/sidepanel/sidepanel.js](file:///home/sophia77/SmartApplicationAssistant/extension/sidepanel/sidepanel.js) |
| `chrome.runtime` (`onInstalled`, `onMessage`, `sendMessage`) | Coordinates extension lifecycle and messaging between Side Panel, Background Worker, and Content Script. | [extension/background/background.js](file:///home/sophia77/SmartApplicationAssistant/extension/background/background.js), [extension/content/content.js](file:///home/sophia77/SmartApplicationAssistant/extension/content/content.js), [extension/sidepanel/sidepanel.js](file:///home/sophia77/SmartApplicationAssistant/extension/sidepanel/sidepanel.js) |
| `chrome.alarms` (`create`, `onAlarm`) | Polls scheduled reminders every 15 minutes (`saa-reminder-check`). | [extension/background/background.js](file:///home/sophia77/SmartApplicationAssistant/extension/background/background.js) |
| `chrome.notifications` (`create`) | Displays desktop/browser notifications for upcoming due reminders. | [extension/background/background.js](file:///home/sophia77/SmartApplicationAssistant/extension/background/background.js) |
| Host Permissions (`http://127.0.0.1:8000/*`, `http://localhost:8000/*`, `https://uucms.karnataka.gov.in/*`) + `activeTab`, `storage` | Authorizes local backend API access and direct interaction with UUCMS and active tabs. | [extension/manifest.json](file:///home/sophia77/SmartApplicationAssistant/extension/manifest.json) |

---

## 6. Database & Persistence Resources

- **Database Engine:** SQLite 3 (via Python `sqlite3` standard library), stored locally at `backend/data/assistant.db` (configurable via `SAA_DB_PATH`; ignored by `.gitignore`).
- **Tables (defined in [backend/db.py](file:///home/sophia77/SmartApplicationAssistant/backend/db.py)):**
  - `users`
  - `procedure_sessions`
  - `procedure_steps`
  - `academic_activities`
  - `reminders`
  - `chat_messages`

---

## 7. Runtime Stack, Libraries & Environment Variables

### Runtime & Libraries
- **Python 3 Standard Library Only (Zero third-party pip dependencies):**
  - `http.server` (`BaseHTTPRequestHandler`, `ThreadingHTTPServer`), `sqlite3`, `json`, `urllib.request`, `urllib.error`, `urllib.parse`, `re`, `os`, `uuid`, `datetime`, `pathlib`, `contextlib`, `mimetypes`, `unittest`, `threading`, `tempfile`.
- **Frontend & Extension:** Vanilla HTML5, CSS3, ES6 JavaScript, and inline SVG graphics (zero Node/npm build tools required).

### Environment Variables
| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `HOST` | `127.0.0.1` | Bind address for backend and frontend servers |
| `PORT` | `8000` | Backend API server port |
| `FRONTEND_PORT` | `3000` | Frontend static web server port |
| `SAA_DB_PATH` | `backend/data/assistant.db` | Override path for SQLite database file |
| `SAA_QUIET` | unset (`"1"` disables access logs) | Suppresses HTTP request logs during automated tests |
| `GEMINI_API_KEY` | unset | Enables live Google Gemini Vision analysis (`gemini-2.5-flash`) |
| `OPENAI_API_KEY` | unset | Enables live OpenAI Vision analysis (`gpt-4o-mini`) |

---

## 8. Source & Governance Resources

- **GitHub Repository:** `https://github.com/heenasalma45-eng/smartapplicationassistant`
- **Project Documentation:** [PRD.md](file:///home/sophia77/SmartApplicationAssistant/PRD.md), [ARCHITECTURE.md](file:///home/sophia77/SmartApplicationAssistant/ARCHITECTURE.md), [DESIGN.md](file:///home/sophia77/SmartApplicationAssistant/DESIGN.md), [ROADMAP.md](file:///home/sophia77/SmartApplicationAssistant/ROADMAP.md), [RULES.md](file:///home/sophia77/SmartApplicationAssistant/RULES.md), [STATE_MEMORY.md](file:///home/sophia77/SmartApplicationAssistant/STATE_MEMORY.md), [README.md](file:///home/sophia77/SmartApplicationAssistant/README.md).
- **Privacy & Security Middleware:** [backend/redaction.py](file:///home/sophia77/SmartApplicationAssistant/backend/redaction.py) and [extension/content/redactor.js](file:///home/sophia77/SmartApplicationAssistant/extension/content/redactor.js) (redacts passwords, Captchas, card/CVV fields, OTPs, SSNs, and sensitive URL query parameters; blocks banking domains in content scripts).
