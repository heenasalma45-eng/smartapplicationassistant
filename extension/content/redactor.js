/**
 * Shared DOM Extractor, PII Redactor & Non-Destructive Element Highlighter.
 * Used by both the MV3 Content Script and the /demo interactive prototype.
 */
(function (globalScope) {
  "use strict";

  const SENSITIVE_FIELD_RE =
    /(password|passwd|pwd|pin|otp|2fa|captcha|cvv|csc|card|cc[-_]|ssn|aadhaar|pan[-_]?no|routing|account[-_]?num)/i;
  const CARD_VALUE_RE = /\b(?:\d[ -]*?){13,19}\b/;
  const SSN_VALUE_RE = /\b\d{3}-\d{2}-\d{4}\b/;
  const HIGHLIGHT_ID = "saa-live-highlight-overlay";

  function computeRegion(rect, vw, vh) {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const horiz = cx > vw * 0.66 ? "right" : cx < vw * 0.33 ? "left" : "center";
    const vert = cy < vh * 0.22 ? "top" : cy > vh * 0.78 ? "bottom" : "middle";
    if (vert === "middle" && horiz === "center") return "center";
    if (vert === "middle") return horiz;
    return `${vert}-${horiz}`;
  }

  function isVisible(el, containerRect) {
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (containerRect) {
      return (
        r.bottom >= containerRect.top &&
        r.top <= containerRect.bottom &&
        r.right >= containerRect.left &&
        r.left <= containerRect.right
      );
    }
    return r.bottom >= 0 && r.top <= window.innerHeight && r.right >= 0 && r.left <= window.innerWidth;
  }

  function findLabelText(el, rootDoc) {
    if (el.id) {
      const lbl = rootDoc.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl) return lbl.textContent.trim();
    }
    const parentLabel = el.closest("label");
    if (parentLabel) return parentLabel.textContent.trim();
    return el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.name || "";
  }

  function isSensitiveElement(el, labelText) {
    const tag = el.tagName.toLowerCase();
    const inputType = (el.getAttribute("type") || "").toLowerCase();
    if (tag === "input" && (inputType === "password" || inputType === "hidden")) return true;
    const hint = `${labelText} ${el.name || ""} ${el.id || ""} ${el.getAttribute("autocomplete") || ""}`;
    if (SENSITIVE_FIELD_RE.test(hint)) return true;
    if (tag === "input" || tag === "textarea") {
      const val = String(el.value || "");
      if (CARD_VALUE_RE.test(val) || SSN_VALUE_RE.test(val)) return true;
    }
    return false;
  }

  function extractSanitizedDom(rootElement) {
    const scope = rootElement || document.body;
    const rootDoc = scope.ownerDocument || document;
    const containerRect = rootElement ? rootElement.getBoundingClientRect() : null;
    const vw = containerRect ? containerRect.width : window.innerWidth;
    const vh = containerRect ? containerRect.height : window.innerHeight;
    const originX = containerRect ? containerRect.left : 0;
    const originY = containerRect ? containerRect.top : 0;

    const selectors = [
      "a[href]",
      "button",
      "input",
      "select",
      "textarea",
      "[role='button']",
      "[role='link']",
      "[role='alert']",
      "h1",
      "h2",
      "h3",
      ".saa-deadline-notice",
      ".portal-alert",
    ].join(",");

    const nodes = Array.from(scope.querySelectorAll(selectors));
    const elements = [];
    let counter = 1;

    for (const el of nodes) {
      if (el.closest(`#${HIGHLIGHT_ID}`)) continue;
      if (!isVisible(el, containerRect)) continue;

      let saaId = el.getAttribute("data-saa-id");
      if (!saaId) {
        saaId = `saa-${counter}`;
        el.setAttribute("data-saa-id", saaId);
      }
      counter += 1;

      const r = el.getBoundingClientRect();
      const relRect = {
        left: Math.round(r.left - originX),
        top: Math.round(r.top - originY),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };

      const tag = el.tagName.toLowerCase();
      const inputType = (el.getAttribute("type") || "").toLowerCase();
      const labelText = tag === "input" || tag === "select" || tag === "textarea" ? findLabelText(el, rootDoc) : "";
      const sensitive = isSensitiveElement(el, labelText);

      let text = "";
      if (tag === "input" || tag === "textarea") {
        text = sensitive ? "[REDACTED]" : labelText || "";
      } else {
        text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 220);
      }

      const role = el.getAttribute("role") || (tag === "a" ? "link" : tag === "button" ? "button" : "");
      const hasValue =
        tag === "input" && inputType === "checkbox"
          ? Boolean(el.checked)
          : tag === "input" || tag === "select" || tag === "textarea"
            ? Boolean(String(el.value || "").trim())
            : false;

      elements.push({
        el_id: saaId,
        tag,
        role,
        input_type: inputType,
        kind: el.classList.contains("portal-alert") || role === "alert" ? "error" : "",
        text,
        label: labelText,
        aria_label: el.getAttribute("aria-label") || "",
        placeholder: el.getAttribute("placeholder") || "",
        has_value: hasValue,
        sensitive,
        bbox: { x: relRect.left, y: relRect.top, w: relRect.width, h: relRect.height },
        region: computeRegion(relRect, vw, vh),
      });

      if (elements.length >= 200) break;
    }

    return elements;
  }

  function clearHighlight() {
    const existing = document.getElementById(HIGHLIGHT_ID);
    if (existing) existing.remove();
  }

  function highlightElementById(saaId, labelText) {
    clearHighlight();
    if (!saaId) return false;
    const target = document.querySelector(`[data-saa-id="${CSS.escape(saaId)}"]`);
    if (!target) return false;

    target.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const rect = target.getBoundingClientRect();

    const overlay = document.createElement("div");
    overlay.id = HIGHLIGHT_ID;
    overlay.style.cssText = [
      "position: fixed",
      `left: ${Math.max(2, rect.left - 4)}px`,
      `top: ${Math.max(2, rect.top - 4)}px`,
      `width: ${rect.width + 8}px`,
      `height: ${rect.height + 8}px`,
      "border: 3px solid #2563eb",
      "border-radius: 8px",
      "background: rgba(37, 99, 235, 0.10)",
      "box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.25)",
      "pointer-events: none",
      "z-index: 2147483647",
      "transition: all 0.2s ease",
    ].join(";");

    const tag = document.createElement("div");
    tag.textContent = labelText || "Recommended step";
    tag.style.cssText = [
      "position: absolute",
      "top: -28px",
      "left: 0",
      "background: #1d4ed8",
      "color: #ffffff",
      "font-family: system-ui, sans-serif",
      "font-size: 12px",
      "font-weight: 600",
      "padding: 3px 8px",
      "border-radius: 4px",
      "white-space: nowrap",
    ].join(";");

    overlay.appendChild(tag);
    document.body.appendChild(overlay);
    setTimeout(clearHighlight, 8000);
    return true;
  }

  globalScope.SAADomExtractor = {
    extractSanitizedDom,
    highlightElementById,
    clearHighlight,
  };
})(typeof window !== "undefined" ? window : globalThis);
