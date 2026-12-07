/**
 * Chrome Extension MV3 Background Service Worker.
 * - Opens Side Panel when extension action icon is clicked.
 * - Captures visible tab screenshot ONLY when explicitly requested by user action.
 * - Polls backend reminders periodically and fires browser notifications.
 */
const API_BASE = "http://127.0.0.1:8000";

chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
  chrome.alarms.create("saa-reminder-check", { periodInMinutes: 15 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== "saa-reminder-check") return;
  try {
    const res = await fetch(`${API_BASE}/api/v1/reminders?status=scheduled`);
    if (!res.ok) return;
    const data = await res.json();
    const due = (data.reminders || []).filter((r) => r.should_notify);
    for (const item of due.slice(0, 3)) {
      chrome.notifications.create(`saa-rem-${item.id}`, {
        type: "basic",
        iconUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        title: `Upcoming Academic Deadline: ${item.title}`,
        message: `Due in ${item.days_remaining} day(s) (${item.due_at.slice(0, 10)})`,
      });
    }
  } catch (_err) {
    // Backend may be offline
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "SAA_ANALYZE_ACTIVE_TAB") return false;

  (async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      sendResponse({ ok: false, error: "No active browser tab found." });
      return;
    }

    let domPayload;
    try {
      domPayload = await chrome.tabs.sendMessage(tab.id, { type: "SAA_EXTRACT_DOM" });
    } catch (_err) {
      sendResponse({ ok: false, error: "Could not access active page DOM. Reload the tab and try again." });
      return;
    }

    if (!domPayload || !domPayload.ok) {
      sendResponse({ ok: false, error: (domPayload && domPayload.error) || "DOM extraction blocked." });
      return;
    }

    let screenshotBase64 = null;
    try {
      screenshotBase64 = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 70 });
    } catch (_err) {
      // Proceed with sanitized DOM if captureVisibleTab is unavailable
    }

    sendResponse({
      ok: true,
      tabId: tab.id,
      url: domPayload.url,
      page_title: domPayload.page_title,
      dom_elements: domPayload.dom_elements,
      screenshot_base64: screenshotBase64,
    });
  })();

  return true;
});
