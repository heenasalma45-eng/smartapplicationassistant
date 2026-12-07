# Project Rules & Engineering Guardrails

**Project:** Smart Application Assistant  
**Last Updated:** 2026-11-30  

These rules apply to all code, AI prompts, data pipelines, and documentation in this repository.

---

## 1. Privacy & Consent Rules (Non-Negotiable)

1. **Explicit Permission Before Screen Capture:**
   - Never capture screenshots (`captureVisibleTab`) or transmit DOM snapshots automatically in the background.
   - Screen analysis may only execute when triggered by an explicit user action or within an active, user-toggled session with a clearly visible status indicator.
2. **Client-Side Sensitive Data Redaction:**
   - Before leaving the browser Content Script, strip or mask:
     - All `<input type="password">` and `<input type="hidden">` values.
     - Payment fields (`cc-number`, `cc-csc`, `cc-exp`, bank account/IFSC/routing inputs).
     - OTP / 2FA fields and sensitive government/tax ID patterns (e.g., SSN, Aadhaar, passport numbers).
     - URL query parameters containing `token`, `auth`, `session`, `key`, or `code`.
3. **Zero Screenshot Persistence:**
   - Viewport screenshots must remain ephemeral in memory during the AI request and must never be written to disk, database tables, or application logs.
4. **Domain Exclusion List:**
   - Respect a user-configurable blocklist of domains (e.g., personal banking, email, health portals) where the Content Script refuses to extract or analyze content.

---

## 2. AI Safety & User Agency Rules

1. **Advisory Only — Never Act Without Confirmation:**
   - The assistant provides instructions, explanations, and optional visual highlights.
   - It must **never** auto-click submission buttons, authorize payments, or alter form values on behalf of the user.
2. **Strict Visual & DOM Grounding:**
   - Guidance must be derived solely from the visible screen, sanitized DOM elements, and verified past activity records.
   - Never fabricate button names, menu paths, or academic deadlines. If a control is not visible or confidence is low (`< 0.6`), explicitly ask the user to scroll, check another menu, or verify manually.
3. **Structured Output Validation:**
   - All AI guidance responses must pass strict schema validation (Pydantic / Zod) before reaching the Side Panel UI. Malformed responses must degrade gracefully to a plain error/retry prompt.

---

## 3. Code Quality & Architecture Rules

1. **Clear Separation of Concerns:**
   - Keep DOM extraction/redaction isolated from UI components (`extension/src/content/` vs. `extension/src/sidepanel/`).
   - Keep LLM provider calls behind a single gateway interface (`LLMClient`) so models can be swapped or mocked cleanly in tests.
2. **No Hardcoded Secrets or Credentials:**
   - API keys, database URLs, and JWT secrets must come from environment variables (`.env`, never committed). Provide `.env.example` with placeholders only.
3. **Test Coverage for Critical Paths:**
   - Every redaction rule, schema validator, and reminder recurrence calculation must have deterministic unit tests.
   - Do not merge changes that bypass or weaken PII redaction tests.
4. **Accessible & Non-Destructive Page Interaction:**
   - On-page highlights must use isolated overlays (`pointer-events: none`) and must never mutate host page styles, form values, or event handlers.

---

## 4. Documentation & State Synchronization Rules

1. **Keep Docs Aligned With Implementation:**
   - Any change to product scope updates `PRD.md`.
   - Any change to components, APIs, or schemas updates `ARCHITECTURE.md` / `DESIGN.md`.
   - Any completed milestone or architectural decision must be logged in `STATE_MEMORY.md`.
2. **Verify Before Recording:**
   - Only mark phases, features, or tests as complete in `ROADMAP.md` and `STATE_MEMORY.md` after they have been implemented and verified.

---

## 5. Git & GitHub Synchronization Rules

1. **Always Push Verified Changes:**
   - After completing any project edits and running tests, commit and push all changes to `https://github.com/heenasalma45-eng/smartapplicationassistant` (`origin/main`).
2. **Keep Secrets & Runtime DB Out of Git:**
   - Never commit `.env` files, personal access tokens/PATs, or local SQLite database files (`backend/data/*.db`). Keep `.gitignore` enforced on every commit.
