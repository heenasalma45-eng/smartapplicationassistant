/**
 * Chrome Extension MV3 Content Script.
 * Only responds to explicit user-initiated extraction or highlight messages.
 */
(function () {
  "use strict";

  const BLOCKED_DOMAINS = ["chase.com", "bankofamerica.com", "paypal.com", "wellsfargo.com"];

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;

    const host = window.location.hostname.toLowerCase();
    if (BLOCKED_DOMAINS.some((d) => host === d || host.endsWith("." + d))) {
      sendResponse({ ok: false, error: "This sensitive domain is excluded by Smart Application Assistant privacy rules." });
      return true;
    }

    if (message.type === "SAA_EXTRACT_DOM") {
      const elements = window.SAADomExtractor.extractSanitizedDom(document.body);
      sendResponse({
        ok: true,
        url: window.location.href,
        page_title: document.title,
        dom_elements: elements,
      });
      return true;
    }

    if (message.type === "SAA_HIGHLIGHT_ELEMENT") {
      const ok = window.SAADomExtractor.highlightElementById(message.el_id, message.label);
      sendResponse({ ok });
      return true;
    }

    if (message.type === "SAA_CLEAR_HIGHLIGHT") {
      window.SAADomExtractor.clearHighlight();
      sendResponse({ ok: true });
      return true;
    }

    return false;
  });
})();
