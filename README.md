# Smart Application Assistant

An AI-powered live website navigation, application form guidance, and academic reminder system.

## Project Structure (Separated Backend & Frontend)

- **Backend (`backend/` + `run_backend.py`)**: Pure Python 3 standard-library HTTP JSON API server (`http://127.0.0.1:8000`), SQLite persistence, PII/Captcha redaction verifier, reminder engine, UUCMS workflow analyzer, trainable TF-IDF + BM25 Q&A RAG model (`backend/qa_trainer.py` trained on 55 UUCMS Q&A pairs in `backend/knowledge_base/uucms_qa_dataset.json`), and multimodal LLM gateway (offline heuristic + optional `GEMINI_API_KEY` / `OPENAI_API_KEY`).
- **Frontend (`frontend/` + `run_frontend.py`)**: Standalone web application server (`http://127.0.0.1:3000`) serving the UUCMS Assistant dashboard UI (`index.html`, `portal.css`, `portal.js`) and Google Meet–style Live Screen Viewing Window.
- **Browser Extension (`extension/`)**: Zero-build Chrome/Edge Manifest V3 extension (Side Panel UI, Content Script DOM extractor + PII redactor + visual highlighter, Background Service Worker).
- **Tests (`tests/`)**: Unit & API/frontend integration tests.
- **Documentation**: `PRD.md`, `ARCHITECTURE.md`, `DESIGN.md`, `ROADMAP.md`, `RULES.md`, `STATE_MEMORY.md`, `APIS_AND_RESOURCES.md`.

## Quick Start

1. Start the **Backend API server** (port `8000`):
   ```bash
   python3 run_backend.py
   ```
2. In a second terminal, start the **Frontend server** (port `3000`):
   ```bash
   python3 run_frontend.py
   ```
3. Open **http://127.0.0.1:3000/** in your browser.
4. Click **Live Screen View** in the top bar, open **https://uucms.karnataka.gov.in/Login/Index_Eng** in another tab, share that tab in the screen picker, and use **Analyze Now** or **Auto (4s)** (or interact directly with the UUCMS dashboard, Exams, Updates, Notifications, and Assistant).

## Optional: Load as a Chrome / Edge Extension

1. Keep `python3 run_backend.py` running on port `8000`.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select `/home/sophia77/SmartApplicationAssistant/extension`.
4. Click the extension icon on any website (including `uucms.karnataka.gov.in`) to open the Side Panel.

## Optional: Enable Live Multimodal Vision AI

Set either environment variable before starting the backend:
```bash
export GEMINI_API_KEY="your-key"
# or
export OPENAI_API_KEY="your-key"
python3 run_backend.py
```

## Run Tests

```bash
python3 -m unittest discover -s tests -v
```
