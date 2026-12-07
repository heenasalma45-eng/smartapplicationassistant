# Smart Application Assistant — Working Prototype

An AI-powered live website navigation, application form guidance, and academic reminder system.

## Project Structure

- `backend/` — Pure Python 3 standard-library HTTP API server, SQLite persistence, PII redaction verifier, reminder engine, and multimodal LLM gateway (works offline with deterministic screen-grounded guidance, or live with `GEMINI_API_KEY` / `OPENAI_API_KEY`).
- `extension/` — Zero-build Chrome/Edge Manifest V3 Browser Extension (Side Panel UI, Content Script DOM extractor + PII redactor + visual highlighter, Background Service Worker).
- `demo/` — Interactive split-screen prototype playground (**Agnes University Portal** + embedded **Assistant Side Panel**).
- `tests/` — Unit & API integration tests.
- Documentation: `PRD.md`, `ARCHITECTURE.md`, `DESIGN.md`, `ROADMAP.md`, `RULES.md`, `STATE_MEMORY.md`.

## Quick Start (Interactive Prototype Playground)

1. Start the backend + demo server:
   ```bash
   python3 -m backend.server
   ```
2. Open **http://127.0.0.1:8000/** in your browser.
3. Click **Live Screen View (UUCMS)** in the top bar (or **Share Screen** inside the Side Panel) to open the Google Meet–style viewing window, open **https://uucms.karnataka.gov.in/Login/Index_Eng** in another tab, select that tab in the screen share picker, and enable **Auto-Guide (4s)** or click **Analyze Screen Now** (or use the UUCMS quick preset chips in the Side Panel).
4. Or load `/extension` unpacked in Chrome/Edge (`chrome://extensions`) to analyze **UUCMS (`uucms.karnataka.gov.in`)** directly via live DOM extraction + `captureVisibleTab` while automatically redacting passwords, Captchas, and card/UPI inputs.
5. Or keep **Agnes Portal Demo** active and click **Analyze Screen** in the right-hand Assistant Side Panel to walk through Course Registration, Login, Examination, Scholarship, and Fee Payment workflows.

## Optional: Load as a Chrome / Edge Extension

1. Keep `python3 -m backend.server` running locally.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select `/home/sophia77/SmartApplicationAssistant/extension`.
4. Click the extension icon on any website to open the Side Panel.

## Optional: Enable Live Multimodal Vision AI

Set either environment variable before starting the server:
```bash
export GEMINI_API_KEY="your-key"
# or
export OPENAI_API_KEY="your-key"
python3 -m backend.server
```

## Run Tests

```bash
python3 -m unittest discover -s tests -v
```
