(function () {
  "use strict";

  const API_BASE =
    window.SAA_API_BASE ||
    ((window.location.protocol === "http:" || window.location.protocol === "https:") && window.location.port === "8000"
      ? window.location.origin
      : `http://${window.location.hostname || "127.0.0.1"}:8000`);

  const FRONTEND_URL = `http://${window.location.hostname || "127.0.0.1"}:3000/`;

  const isExtensionEnv = typeof chrome !== "undefined" && Boolean(chrome.runtime && chrome.runtime.id);

  const state = {
    permissionGranted: false,
    sessionId: null,
    activeTabId: null,
    lastStep: null,
    lastPageContext: null,
    isAnalyzing: false,
  };

  // Elements
  const permissionToggle = document.getElementById("permission-toggle");
  const permissionPill = document.getElementById("permission-pill");
  const shareScreenBtn = document.getElementById("share-screen-btn");
  const goalInput = document.getElementById("goal-input");
  const analyzeBtn = document.getElementById("analyze-btn");
  const visionStatusBadge = document.getElementById("vision-status-badge");
  const visionProviderSelect = document.getElementById("vision-provider");
  const visionApiKeyInput = document.getElementById("vision-api-key");

  const pastTipBanner = document.getElementById("past-tip-banner");
  const stepBadge = document.getElementById("step-badge");
  const confidenceBadge = document.getElementById("confidence-badge");
  const stepSummary = document.getElementById("step-summary");
  const nextActionBox = document.getElementById("next-action-box");
  const nextActionText = document.getElementById("next-action-text");
  const targetHint = document.getElementById("target-hint");
  const requiredInputsBox = document.getElementById("required-inputs-box");
  const requiredInputsList = document.getElementById("required-inputs-list");
  const warningsBox = document.getElementById("warnings-box");
  const warningsList = document.getElementById("warnings-list");
  const deadlinesBox = document.getElementById("deadlines-box");
  const deadlinesList = document.getElementById("deadlines-list");
  const stepActions = document.getElementById("step-actions");
  const highlightBtn = document.getElementById("highlight-btn");
  const saveActivityBtn = document.getElementById("save-activity-btn");
  const fbHelpful = document.getElementById("fb-helpful");
  const fbUnclear = document.getElementById("fb-unclear");

  const chatLog = document.getElementById("chat-log");
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");

  const remindersBadge = document.getElementById("reminders-badge");
  const remindersList = document.getElementById("reminders-list");
  const reminderForm = document.getElementById("reminder-form");
  const historyList = document.getElementById("history-list");

  // Tabs
  function switchTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const isMatch = b.dataset.tab === tabName;
      b.classList.toggle("active", isMatch);
      b.setAttribute("aria-selected", isMatch ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabName}`);
    });
    if (tabName === "reminders") loadReminders();
    if (tabName === "history") loadHistory();
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  window.addEventListener("message", (ev) => {
    if (!ev.data || !ev.data.type) return;
    if (ev.data.type === "SAA_SWITCH_TAB" && ev.data.tab) {
      switchTab(ev.data.tab);
    } else if (ev.data.type === "SAA_ASK_QUESTION" && ev.data.question) {
      switchTab("guide");
      chatInput.value = ev.data.question;
      chatForm.dispatchEvent(new Event("submit", { cancelable: true }));
    } else if (ev.data.type === "SAA_REFRESH_REMINDERS") {
      loadReminders();
    } else if (ev.data.type === "SAA_TRIGGER_ANALYZE") {
      switchTab("guide");
      runAnalyzeScreen();
    } else if (ev.data.type === "SAA_SCREEN_SHARE_STOPPED") {
      permissionToggle.checked = false;
      permissionToggle.dispatchEvent(new Event("change"));
    }
  });

  // Session-only Vision settings (never persisted to DB/disk)
  if (visionApiKeyInput && visionProviderSelect) {
    visionProviderSelect.value = sessionStorage.getItem("saa_vision_provider") || "gemini";
    visionApiKeyInput.value = sessionStorage.getItem("saa_vision_key") || "";
    const syncVisionSession = () => {
      sessionStorage.setItem("saa_vision_provider", visionProviderSelect.value);
      sessionStorage.setItem("saa_vision_key", visionApiKeyInput.value.trim());
      refreshVisionBadge();
    };
    visionProviderSelect.addEventListener("change", syncVisionSession);
    visionApiKeyInput.addEventListener("input", syncVisionSession);
  }

  function getLlmHeaders() {
    const headers = { "Content-Type": "application/json" };
    const key = visionApiKeyInput ? visionApiKeyInput.value.trim() : "";
    if (key) {
      headers["X-LLM-Provider"] = visionProviderSelect ? visionProviderSelect.value : "gemini";
      headers["X-LLM-Api-Key"] = key;
    }
    return headers;
  }

  async function refreshVisionBadge() {
    if (!visionStatusBadge) return;
    const localKey = visionApiKeyInput ? visionApiKeyInput.value.trim() : "";
    if (localKey) {
      visionStatusBadge.textContent = `Session Key (${visionProviderSelect.value})`;
      visionStatusBadge.classList.add("active");
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/health`);
      const data = await res.json();
      if (data.vision_configured) {
        visionStatusBadge.textContent = `Active (${data.llm_provider})`;
        visionStatusBadge.classList.add("active");
      } else {
        visionStatusBadge.textContent = "Offline Heuristic";
        visionStatusBadge.classList.remove("active");
      }
    } catch (_err) {
      visionStatusBadge.textContent = "Offline";
      visionStatusBadge.classList.remove("active");
    }
  }

  if (shareScreenBtn) {
    shareScreenBtn.addEventListener("click", () => {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "SAA_DEMO_START_SHARE" }, "*");
      } else {
        // Standalone fallback: open frontend web UI in a new tab for Google Meet-style screen sharing
        window.open(FRONTEND_URL, "_blank");
      }
    });
  }

  // Permission toggle
  permissionToggle.addEventListener("change", () => {
    state.permissionGranted = permissionToggle.checked;
    if (state.permissionGranted) {
      permissionPill.textContent = "Screen Access: Active (Current Tab)";
      permissionPill.className = "pill pill-active";
    } else {
      permissionPill.textContent = "Screen Access: Paused (Private)";
      permissionPill.className = "pill pill-paused";
      clearRemoteHighlight();
    }
  });

  // Bridge to extract DOM from either Chrome Extension or Demo parent window
  function requestActiveScreenSnapshot() {
    if (isExtensionEnv) {
      return new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: "SAA_ANALYZE_ACTIVE_TAB" }, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
          } else {
            resolve(resp);
          }
        });
      });
    }
    return new Promise((resolve) => {
      const reqId = `req-${Date.now()}`;
      function onMsg(ev) {
        if (ev.data && ev.data.type === "SAA_DEMO_SNAPSHOT" && ev.data.reqId === reqId) {
          window.removeEventListener("message", onMsg);
          resolve(ev.data.payload);
        }
      }
      window.addEventListener("message", onMsg);
      window.parent.postMessage({ type: "SAA_DEMO_EXTRACT", reqId }, "*");
      setTimeout(() => {
        window.removeEventListener("message", onMsg);
        resolve({ ok: false, error: "Timed out waiting for active portal screen." });
      }, 3000);
    });
  }

  function highlightRemoteElement(elId, label) {
    if (!elId) return;
    if (isExtensionEnv && state.activeTabId) {
      chrome.tabs.sendMessage(state.activeTabId, { type: "SAA_HIGHLIGHT_ELEMENT", el_id: elId, label });
    } else if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "SAA_DEMO_HIGHLIGHT", el_id: elId, label }, "*");
    }
  }

  function clearRemoteHighlight() {
    if (isExtensionEnv && state.activeTabId) {
      chrome.tabs.sendMessage(state.activeTabId, { type: "SAA_CLEAR_HIGHLIGHT" });
    } else if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "SAA_DEMO_CLEAR_HIGHLIGHT" }, "*");
    }
  }

  // Analyze Screen
  async function runAnalyzeScreen() {
    if (state.isAnalyzing) return;
    if (!state.permissionGranted) {
      permissionToggle.checked = true;
      permissionToggle.dispatchEvent(new Event("change"));
    }

    state.isAnalyzing = true;
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = "Analyzing...";
    try {
      const snap = await requestActiveScreenSnapshot();
      if (!snap || !snap.ok) {
        stepSummary.textContent = (snap && snap.error) || "Unable to read the visible screen.";
        return;
      }

      state.activeTabId = snap.tabId || null;
      state.lastPageContext = snap;

      const res = await fetch(`${API_BASE}/api/v1/guidance/analyze`, {
        method: "POST",
        headers: getLlmHeaders(),
        body: JSON.stringify({
          permission_granted: true,
          session_id: state.sessionId,
          goal: goalInput.value.trim() || "Navigate portal",
          url: snap.url,
          page_title: snap.page_title,
          dom_elements: snap.dom_elements,
          screenshot_base64: snap.screenshot_base64 || null,
          user_note: snap.user_note || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        stepSummary.textContent = data.error || "Analysis failed.";
        return;
      }

      state.sessionId = data.session_id;
      state.lastStep = data;
      renderStepCard(data);
      if (data.target_element_id) {
        highlightRemoteElement(data.target_element_id, `Step ${data.step_number}`);
      }
    } catch (err) {
      stepSummary.textContent = `Backend unavailable (${err.message}). Start python3 -m backend.server.`;
    } finally {
      state.isAnalyzing = false;
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = "Analyze Screen";
    }
  }

  analyzeBtn.addEventListener("click", runAnalyzeScreen);

  document.querySelectorAll(".preset-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      goalInput.value = chip.dataset.goal || "";
      switchTab("guide");
      if (state.permissionGranted) {
        runAnalyzeScreen();
      } else {
        // Ask the UUCMS guide immediately in chat even before screen share starts
        chatInput.value = `How do I complete ${chip.dataset.goal}?`;
        chatForm.dispatchEvent(new Event("submit", { cancelable: true }));
      }
    });
  });

  function renderStepCard(data) {
    stepBadge.textContent = `Step ${data.step_number || 1} • ${(data.detected_page_type || "page").replace(/_/g, " ")}`;
    confidenceBadge.textContent = `${Math.round((data.confidence || 0) * 100)}% confidence`;
    confidenceBadge.classList.remove("hidden");
    stepSummary.textContent = data.screen_summary || "";

    nextActionBox.classList.remove("hidden");
    nextActionText.textContent = data.next_action || "";
    targetHint.textContent = data.target_hint ? `Location: ${data.target_hint}` : "";

    // Past activity tip
    if (data.matching_past_activity) {
      const act = data.matching_past_activity;
      pastTipBanner.innerHTML =
        `<strong>Previous Year Tip (${escapeHtml(act.academic_term || "Saved")}):</strong> ` +
        `${escapeHtml(act.title)} — ${escapeHtml(act.notes || (act.summary_steps || [])[0] || "")}`;
      pastTipBanner.classList.remove("hidden");
    } else {
      pastTipBanner.classList.add("hidden");
    }

    // Required inputs
    const reqs = data.required_inputs || [];
    requiredInputsList.innerHTML = "";
    if (reqs.length > 0) {
      reqs.forEach((item) => {
        const li = document.createElement("li");
        li.textContent = item;
        requiredInputsList.appendChild(li);
      });
      requiredInputsBox.classList.remove("hidden");
    } else {
      requiredInputsBox.classList.add("hidden");
    }

    // Warnings
    const warns = data.warnings || [];
    warningsList.innerHTML = "";
    if (warns.length > 0) {
      warns.forEach((w) => {
        const li = document.createElement("li");
        li.textContent = w;
        warningsList.appendChild(li);
      });
      warningsBox.classList.remove("hidden");
    } else {
      warningsBox.classList.add("hidden");
    }

    // Detected deadlines
    const deadlines = data.detected_deadlines || [];
    deadlinesList.innerHTML = "";
    if (deadlines.length > 0) {
      deadlines.forEach((dl) => {
        const row = document.createElement("div");
        row.className = "deadline-chip";
        row.innerHTML = `<span><strong>${escapeHtml(dl.label)}</strong>: ${escapeHtml(dl.date)}</span>`;
        const btn = document.createElement("button");
        btn.className = "btn btn-secondary btn-sm";
        btn.type = "button";
        btn.textContent = "+ Remind";
        btn.addEventListener("click", async () => {
          await createReminder(dl.label, dl.date, "annual");
          btn.textContent = "Saved";
          btn.disabled = true;
        });
        row.appendChild(btn);
        deadlinesList.appendChild(row);
      });
      deadlinesBox.classList.remove("hidden");
    } else {
      deadlinesBox.classList.add("hidden");
    }

    stepActions.classList.remove("hidden");
    highlightBtn.disabled = !data.target_element_id;
    fbHelpful.classList.remove("selected");
    fbUnclear.classList.remove("selected");
  }

  highlightBtn.addEventListener("click", () => {
    if (state.lastStep && state.lastStep.target_element_id) {
      highlightRemoteElement(state.lastStep.target_element_id, `Step ${state.lastStep.step_number}`);
    }
  });

  saveActivityBtn.addEventListener("click", async () => {
    const title = goalInput.value.trim() || "Completed Online Procedure";
    const res = await fetch(`${API_BASE}/api/v1/activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: state.sessionId,
        title,
        academic_term: "Fall 2026",
        portal_domain: state.lastPageContext ? new URL(state.lastPageContext.url).hostname : "localhost",
        notes: "Saved from guided session for next academic cycle.",
        create_next_year_reminder: true,
      }),
    });
    if (res.ok) {
      appendChat(
        "assistant",
        `Saved "${title}" to History and scheduled an annual reminder so you're alerted before next year's window!`
      );
      loadReminders();
      loadHistory();
    }
  });

  async function sendFeedback(kind) {
    if (!state.lastStep || !state.lastStep.step_id) return;
    await fetch(`${API_BASE}/api/v1/guidance/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step_id: state.lastStep.step_id, feedback: kind }),
    });
    fbHelpful.classList.toggle("selected", kind === "helpful");
    fbUnclear.classList.toggle("selected", kind === "unclear");
  }

  fbHelpful.addEventListener("click", () => sendFeedback("helpful"));
  fbUnclear.addEventListener("click", () => sendFeedback("unclear"));

  // AI Query Assistant
  chatForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const q = chatInput.value.trim();
    if (!q) return;
    chatInput.value = "";
    appendChat("user", q);

    let domElements = [];
    let pageTitle = "";
    let screenshotB64 = null;
    if (state.permissionGranted) {
      const snap = await requestActiveScreenSnapshot();
      if (snap && snap.ok) {
        domElements = snap.dom_elements || [];
        pageTitle = snap.page_title || "";
        screenshotB64 = snap.screenshot_base64 || null;
        state.activeTabId = snap.tabId || state.activeTabId;
      }
    } else if (state.lastPageContext) {
      domElements = state.lastPageContext.dom_elements || [];
      pageTitle = state.lastPageContext.page_title || "";
      screenshotB64 = state.lastPageContext.screenshot_base64 || null;
    }

    try {
      const res = await fetch(`${API_BASE}/api/v1/guidance/chat`, {
        method: "POST",
        headers: getLlmHeaders(),
        body: JSON.stringify({
          session_id: state.sessionId,
          goal: goalInput.value.trim(),
          page_title: pageTitle,
          question: q,
          dom_elements: domElements,
          screenshot_base64: screenshotB64,
        }),
      });
      const data = await res.json();
      appendChat("assistant", data.answer || "No response.");
      if (data.target_element_id) {
        highlightRemoteElement(data.target_element_id, "Answer");
      }
    } catch (err) {
      appendChat("assistant", `Error contacting backend: ${err.message}`);
    }
  });

  function appendChat(role, text) {
    const div = document.createElement("div");
    div.className = `chat-msg ${role}`;
    div.textContent = text;
    chatLog.appendChild(div);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  // Reminders
  async function createReminder(title, dueAt, recurrence) {
    await fetch(`${API_BASE}/api/v1/reminders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, due_at: dueAt, recurrence }),
    });
    await loadReminders();
  }

  reminderForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const title = document.getElementById("rem-title").value.trim();
    const due = document.getElementById("rem-date").value;
    const rec = document.getElementById("rem-recurrence").value;
    if (!title || !due) return;
    await createReminder(title, due, rec);
    reminderForm.reset();
  });

  async function loadReminders() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/reminders`);
      const data = await res.json();
      const items = data.reminders || [];
      const activeCount = items.filter((r) => r.status !== "completed" && r.status !== "dismissed").length;
      remindersBadge.textContent = String(activeCount);

      remindersList.innerHTML = "";
      if (items.length === 0) {
        remindersList.innerHTML = `<div class="card muted">No reminders scheduled yet.</div>`;
        return;
      }

      items.forEach((r) => {
        const card = document.createElement("div");
        card.className = "reminder-item";
        const daysTxt =
          r.days_remaining === null
            ? ""
            : r.days_remaining < 0
              ? `${Math.abs(r.days_remaining)}d overdue`
              : `in ${r.days_remaining}d`;
        card.innerHTML = `
          <div class="item-top">
            <div class="item-title">${escapeHtml(r.title)}</div>
            <span class="urgency urgency-${escapeHtml(r.urgency || "upcoming")}">${escapeHtml(r.urgency || "")}</span>
          </div>
          <div class="muted small">Due: ${escapeHtml(r.due_at.slice(0, 10))} ${daysTxt ? `(${daysTxt})` : ""} • ${escapeHtml(r.recurrence)}</div>
        `;
        const actions = document.createElement("div");
        actions.className = "item-actions";
        if (r.status !== "completed") {
          const doneBtn = document.createElement("button");
          doneBtn.className = "btn btn-success btn-sm";
          doneBtn.textContent = "Mark Done";
          doneBtn.addEventListener("click", async () => {
            await fetch(`${API_BASE}/api/v1/reminders/${r.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: "completed" }),
            });
            loadReminders();
          });
          actions.appendChild(doneBtn);
        }
        const delBtn = document.createElement("button");
        delBtn.className = "btn btn-secondary btn-sm";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", async () => {
          await fetch(`${API_BASE}/api/v1/reminders/${r.id}`, { method: "DELETE" });
          loadReminders();
        });
        actions.appendChild(delBtn);
        card.appendChild(actions);
        remindersList.appendChild(card);
      });
    } catch (_err) {
      remindersList.innerHTML = `<div class="card muted">Could not load reminders.</div>`;
    }
  }

  // History
  async function loadHistory() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/activities`);
      const data = await res.json();
      const items = data.activities || [];
      historyList.innerHTML = "";
      if (items.length === 0) {
        historyList.innerHTML = `<div class="card muted">No saved procedures yet.</div>`;
        return;
      }
      items.forEach((a) => {
        const card = document.createElement("div");
        card.className = "history-item";
        const stepsHtml = (a.summary_steps || [])
          .map((s) => `<li>${escapeHtml(s)}</li>`)
          .join("");
        card.innerHTML = `
          <div class="item-top">
            <div class="item-title">${escapeHtml(a.title)}</div>
            <span class="badge">${escapeHtml(a.academic_term || "Saved")}</span>
          </div>
          ${a.notes ? `<div class="muted small" style="margin-top:4px;">Note: ${escapeHtml(a.notes)}</div>` : ""}
          ${stepsHtml ? `<ul style="margin:6px 0 0;padding-left:18px;font-size:12px;">${stepsHtml}</ul>` : ""}
        `;
        const actions = document.createElement("div");
        actions.className = "item-actions";
        const reuseBtn = document.createElement("button");
        reuseBtn.className = "btn btn-primary btn-sm";
        reuseBtn.textContent = "Guide Me Again";
        reuseBtn.addEventListener("click", () => {
          goalInput.value = a.title.replace(/\s*\(Previous Year\)/i, "");
          document.querySelector('.tab-btn[data-tab="guide"]').click();
        });
        actions.appendChild(reuseBtn);
        card.appendChild(actions);
        historyList.appendChild(card);
      });
    } catch (_err) {
      historyList.innerHTML = `<div class="card muted">Could not load history.</div>`;
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Initial load of badge count, history, and vision status
  loadReminders();
  loadHistory();
  refreshVisionBadge();
})();
