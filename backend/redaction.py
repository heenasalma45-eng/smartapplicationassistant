"""Defense-in-depth PII and secret redaction utilities (backend verification)."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

SENSITIVE_QUERY_KEYS = {"token", "auth", "session", "key", "code", "password", "secret", "sig"}

SENSITIVE_FIELD_PATTERNS = re.compile(
    r"(password|passwd|pwd|pin|otp|2fa|captcha|cvv|csc|card|cc[-_]|ssn|aadhaar|pan[-_]?no|routing|account[-_]?num)",
    re.IGNORECASE,
)

CARD_NUMBER_RE = re.compile(r"\b(?:\d[ -]*?){13,19}\b")
SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")


def sanitize_url_path(raw_url: str) -> str:
    """Strip sensitive query parameters and fragments from a URL before storage/logging."""
    if not raw_url:
        return ""
    parsed = urlparse(raw_url)
    clean_params = [
        (k, "[REDACTED]" if k.lower() in SENSITIVE_QUERY_KEYS else v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=True)
    ]
    return urlunparse(
        (
            parsed.scheme,
            parsed.netloc,
            parsed.path or "/",
            parsed.params,
            urlencode(clean_params),
            "",
        )
    )


def redact_text(text: str) -> str:
    """Mask card numbers or SSN-like patterns if accidentally included in text."""
    if not text:
        return ""
    masked = SSN_RE.sub("[REDACTED-ID]", text)
    masked = CARD_NUMBER_RE.sub("[REDACTED-CARD]", masked)
    return masked


def sanitize_dom_elements(elements: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Ensure server-side defense-in-depth redaction on incoming DOM element summaries."""
    sanitized: list[dict[str, Any]] = []
    for el in elements[:250]:
        item = dict(el)
        input_type = str(item.get("input_type", "")).lower()
        name_hint = " ".join(
            str(item.get(k, "")) for k in ("label", "name", "placeholder", "aria_label", "id_attr")
        )
        is_sensitive = bool(item.get("sensitive")) or input_type in {"password", "hidden"} or bool(
            SENSITIVE_FIELD_PATTERNS.search(name_hint)
        )
        item["sensitive"] = is_sensitive
        if "value" in item:
            # Never retain raw input values on backend
            item["has_value"] = bool(item["value"])
            item.pop("value", None)
        if is_sensitive and str(item.get("tag", "")).lower() in {"input", "textarea"}:
            item["text"] = "[REDACTED]"
        if "text" in item and isinstance(item["text"], str):
            item["text"] = redact_text(item["text"])[:240]
        sanitized.append(item)
    return sanitized
