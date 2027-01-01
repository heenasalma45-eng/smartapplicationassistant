"""Multimodal LLM Gateway with live API support + deterministic offline guidance fallback."""

from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from typing import Any

from .qa_trainer import QARetriever, UUCMS_SYSTEM_PROMPT
from .uucms_guide import (
    analyze_uucms_dom_or_screen,
    answer_uucms_query,
    is_uucms_context,
)


DEADLINE_RE = re.compile(
    r"([A-Za-z0-9 ,/&()-]{3,55}?)\s*(?:deadline|due|closes?|last date|window)[:\s-]*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})",
    re.IGNORECASE,
)


class LLMGateway:
    """Routes screen analysis & Q&A to a configured VLM provider or deterministic local engine."""

    def __init__(self) -> None:
        self.gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
        self.openai_key = os.environ.get("OPENAI_API_KEY", "").strip()
        self.qa_retriever = QARetriever()

    @property
    def provider_name(self) -> str:
        if self.gemini_key:
            return "gemini"
        if self.openai_key:
            return "openai"
        return "local-heuristic-prototype"

    def _resolve_credentials(
        self, override_provider: str = "", override_api_key: str = ""
    ) -> tuple[str, str]:
        prov = override_provider.strip().lower()
        key = override_api_key.strip()
        if key and prov in {"gemini", "openai"}:
            return prov, key
        if key and key.startswith("AIza"):
            return "gemini", key
        if key and key.startswith("sk-"):
            return "openai", key
        if self.gemini_key:
            return "gemini", self.gemini_key
        if self.openai_key:
            return "openai", self.openai_key
        return "local-heuristic-prototype", ""

    def analyze_screen(
        self,
        *,
        goal: str,
        page_url: str,
        page_title: str,
        dom_elements: list[dict[str, Any]],
        past_activities: list[dict[str, Any]],
        step_count: int,
        screenshot_base64: str | None = None,
        user_note: str = "",
        override_provider: str = "",
        override_api_key: str = "",
    ) -> dict[str, Any]:
        """Return structured guidance conforming to DESIGN.md schema."""
        provider, api_key = self._resolve_credentials(override_provider, override_api_key)
        if provider == "gemini" and api_key:
            try:
                res = self._call_gemini_analyze(
                    api_key=api_key,
                    goal=goal,
                    page_url=page_url,
                    page_title=page_title,
                    dom_elements=dom_elements,
                    past_activities=past_activities,
                    screenshot_base64=screenshot_base64,
                    user_note=user_note,
                )
                res["provider"] = "gemini"
                res["vision_active"] = bool(screenshot_base64)
                return res
            except Exception as exc:
                vision_err = f"Gemini Vision call failed ({exc}); fell back to local guidance."
                fallback = self._heuristic_analyze(
                    goal=goal,
                    page_url=page_url,
                    page_title=page_title,
                    dom_elements=dom_elements,
                    past_activities=past_activities,
                    step_count=step_count,
                    user_note=user_note,
                    screenshot_base64=screenshot_base64,
                )
                fallback["warnings"] = list(fallback.get("warnings", [])) + [vision_err]
                fallback["provider"] = "local-heuristic-prototype"
                fallback["vision_active"] = False
                return fallback
        elif provider == "openai" and api_key:
            try:
                res = self._call_openai_analyze(
                    api_key=api_key,
                    goal=goal,
                    page_url=page_url,
                    page_title=page_title,
                    dom_elements=dom_elements,
                    past_activities=past_activities,
                    screenshot_base64=screenshot_base64,
                    user_note=user_note,
                )
                res["provider"] = "openai"
                res["vision_active"] = bool(screenshot_base64)
                return res
            except Exception as exc:
                vision_err = f"OpenAI Vision call failed ({exc}); fell back to local guidance."
                fallback = self._heuristic_analyze(
                    goal=goal,
                    page_url=page_url,
                    page_title=page_title,
                    dom_elements=dom_elements,
                    past_activities=past_activities,
                    step_count=step_count,
                    user_note=user_note,
                    screenshot_base64=screenshot_base64,
                )
                fallback["warnings"] = list(fallback.get("warnings", [])) + [vision_err]
                fallback["provider"] = "local-heuristic-prototype"
                fallback["vision_active"] = False
                return fallback

        res = self._heuristic_analyze(
            goal=goal,
            page_url=page_url,
            page_title=page_title,
            dom_elements=dom_elements,
            past_activities=past_activities,
            step_count=step_count,
            user_note=user_note,
            screenshot_base64=screenshot_base64,
        )
        res["provider"] = "local-heuristic-prototype"
        res["vision_active"] = False
        return res

    def answer_query(
        self,
        *,
        question: str,
        goal: str,
        page_title: str,
        dom_elements: list[dict[str, Any]],
        past_activities: list[dict[str, Any]],
        screenshot_base64: str | None = None,
        override_provider: str = "",
        override_api_key: str = "",
    ) -> dict[str, Any]:
        """Answer user's natural language question grounded in current screen & history."""
        provider, api_key = self._resolve_credentials(override_provider, override_api_key)
        rag_hits = self.qa_retriever.retrieve(question, top_k=3)

        if provider in {"gemini", "openai"} and api_key:
            try:
                return self._call_vision_chat(
                    provider=provider,
                    api_key=api_key,
                    question=question,
                    goal=goal,
                    page_title=page_title,
                    dom_elements=dom_elements,
                    past_activities=past_activities,
                    screenshot_base64=screenshot_base64,
                    rag_context=self.qa_retriever.build_rag_context(question, top_k=3),
                )
            except Exception:
                pass

        q_lower = question.lower()

        # 1. Check matching visible interactive elements on current screen first
        tokens = [t for t in re.findall(r"[a-z0-9]+", q_lower) if len(t) > 2 and t not in {
            "where", "can", "find", "the", "what", "how", "this", "that", "for", "with", "does", "mean"
        }]
        best_el = None
        best_score = 0
        for el in dom_elements:
            hay = " ".join(
                str(el.get(k, "")) for k in ("text", "label", "aria_label", "placeholder", "region")
            ).lower()
            score = sum(1 for t in tokens if t in hay)
            if score > best_score:
                best_score = score
                best_el = el

        if best_el and best_score > 0:
            label = best_el.get("text") or best_el.get("label") or best_el.get("aria_label") or "that option"
            region = best_el.get("region", "the page")
            answer = (
                f"On the current screen ({page_title or 'active page'}), look for **\"{label}\"** "
                f"in the **{region.replace('-', ' ')}** area."
            )
            if best_el.get("sensitive"):
                answer += " Note: this is a sensitive input field — enter your own details directly."
            return {
                "answer": answer,
                "target_element_id": best_el.get("el_id"),
                "grounded_in": "current_screen",
            }

        # 2. Query trained UUCMS Q&A Retrieval Model (TF-IDF + BM25 + Synonym RAG)
        if rag_hits and rag_hits[0]["confidence"] >= 0.28:
            top = rag_hits[0]
            related = [h["question"] for h in rag_hits[1:3]]
            return {
                "answer": top["answer"],
                "target_element_id": None,
                "grounded_in": "trained_uucms_qa",
                "module": top["module"],
                "matched_question": top["question"],
                "confidence": top["confidence"],
                "related_questions": related,
            }

        # 3. Check UUCMS workflow fallback when in UUCMS context or asking UUCMS questions
        if is_uucms_context("", page_title, goal, "", question) or "uucms" in q_lower or "ssp" in q_lower:
            uucms_ans = answer_uucms_query(question, page_title)
            if uucms_ans:
                return uucms_ans

        # 4. Check past activity history
        for act in past_activities:
            act_text = f"{act.get('title', '')} {act.get('category', '')} {' '.join(act.get('summary_steps', []))}".lower()
            if any(t in act_text for t in tokens):
                steps = act.get("summary_steps", [])
                steps_preview = " -> ".join(steps[:3]) if steps else "Review your saved activity record."
                return {
                    "answer": (
                        f"Based on your saved **{act.get('academic_term', 'previous')}** activity "
                        f"(**{act.get('title')}**): {steps_preview}"
                    ),
                    "target_element_id": None,
                    "grounded_in": "past_activity",
                }

        # 5. Check if user is asking about login / navigation prerequisites
        if any(w in q_lower for w in ("course", "exam", "scholarship", "fee", "payment", "register")):
            login_el = _find_element(dom_elements, ["student login", "login", "sign in"])
            if login_el:
                return {
                    "answer": (
                        f"You are currently on **{page_title or 'the portal landing page'}**, and that section "
                        f"isn't visible yet. Click **\"{login_el.get('text', 'Student Login')}\"** in the "
                        f"**{login_el.get('region', 'top-right').replace('-', ' ')}** first to access your Student Dashboard."
                    ),
                    "target_element_id": login_el.get("el_id"),
                    "grounded_in": "current_screen",
                }

        return {
            "answer": (
                f"I don't have exact verified information for \"{question}\" in the current screen or UUCMS knowledge base. "
                "Please check your college office or contact the UUCMS Helpdesk (080-24411500 / uucms.helpdesk@karnataka.gov.in)."
            ),
            "target_element_id": None,
            "grounded_in": "uncertain",
        }

    # --- Deterministic Screen-Grounded Heuristic Engine ---

    def _heuristic_analyze(
        self,
        *,
        goal: str,
        page_url: str,
        page_title: str,
        dom_elements: list[dict[str, Any]],
        past_activities: list[dict[str, Any]],
        step_count: int,
        user_note: str,
        screenshot_base64: str | None = None,
    ) -> dict[str, Any]:
        goal_lower = (goal + " " + user_note).lower()
        all_text = " ".join(str(el.get("text", "")) for el in dom_elements)
        detected_deadlines = _extract_deadlines(all_text)

        # Match relevant past activity tip
        matching_past = _match_past_activity(goal_lower, page_url, past_activities)

        # Check visible validation / error alerts first
        error_el = next(
            (el for el in dom_elements if el.get("role") == "alert" or "error" in str(el.get("kind", "")).lower()),
            None,
        )
        warnings: list[str] = []
        if error_el and error_el.get("text"):
            warnings.append(f"Visible page alert: {error_el['text']}")

        # 0. UUCMS Karnataka specialized detection (login, screen-share guide, etc.)
        uucms_res = analyze_uucms_dom_or_screen(
            goal=goal,
            page_url=page_url,
            page_title=page_title,
            dom_elements=dom_elements,
            screenshot_base64=screenshot_base64,
            user_note=user_note,
        )
        if uucms_res is not None:
            uucms_res.setdefault("detected_deadlines", detected_deadlines)
            uucms_res["warnings"] = list(dict.fromkeys(warnings + uucms_res.get("warnings", [])))
            uucms_res["matching_past_activity"] = matching_past
            return uucms_res

        # 1. Detect page type & choose next action from visible DOM
        has_password = any(str(el.get("input_type", "")).lower() == "password" for el in dom_elements)
        login_link = _find_element(dom_elements, ["student login", "portal login", "sign in", "login"])

        # Case A: On Login Form
        if has_password:
            unfilled = [
                el.get("label") or el.get("placeholder") or "Required field"
                for el in dom_elements
                if el.get("tag") == "input"
                and str(el.get("input_type", "")).lower() not in {"hidden", "submit", "button"}
                and not el.get("has_value")
            ]
            submit_btn = _find_element(dom_elements, ["sign in", "login", "submit", "continue"])
            if unfilled:
                next_action = (
                    "Enter your Student ID / Email and Password into the login form, then click "
                    f"\"{(submit_btn or {}).get('text') or 'Sign In'}\"."
                )
            else:
                next_action = f"Click \"{(submit_btn or {}).get('text') or 'Sign In'}\" to enter your student dashboard."
            return {
                "screen_summary": f"Login screen ({page_title}) requiring student credentials.",
                "detected_page_type": "login_form",
                "next_action": next_action,
                "target_hint": _format_region((submit_btn or {}).get("region", "center")),
                "target_element_id": (submit_btn or {}).get("el_id"),
                "required_inputs": unfilled or ["Student ID / Email", "Password (kept private)"],
                "detected_deadlines": detected_deadlines,
                "warnings": warnings,
                "confidence": 0.93,
                "matching_past_activity": matching_past,
            }

        # Case B: Specific Form Active (Course Registration / Exam / Scholarship / Fee Payment)
        form_inputs = [
            el
            for el in dom_elements
            if el.get("tag") in {"input", "select", "textarea"}
            and str(el.get("input_type", "")).lower() not in {"hidden", "submit", "button"}
        ]
        submit_btn = _find_element(
            dom_elements,
            ["submit registration", "submit application", "submit exam", "pay now", "confirm payment", "submit"],
        )

        if form_inputs and submit_btn:
            required_inputs: list[str] = []
            first_missing_el = None
            for inp in form_inputs:
                label = inp.get("label") or inp.get("placeholder") or inp.get("aria_label") or "Form field"
                if inp.get("sensitive"):
                    label = f"{label} (entered privately by you)"
                if not inp.get("has_value"):
                    required_inputs.append(label)
                    if first_missing_el is None:
                        first_missing_el = inp

            if error_el and error_el.get("text"):
                next_action = (
                    f"Resolve the highlighted error ({error_el['text']}), verify your selections, "
                    f"and then click \"{submit_btn.get('text', 'Submit')}\"."
                )
                target = first_missing_el or submit_btn
            elif required_inputs:
                next_action = (
                    f"Complete the required fields on this form ({', '.join(required_inputs[:3])}), "
                    f"review your details, and click \"{submit_btn.get('text', 'Submit')}\"."
                )
                target = first_missing_el or submit_btn
            else:
                next_action = (
                    f"All visible fields look filled. Review your entries carefully and click "
                    f"\"{submit_btn.get('text', 'Submit')}\" when ready."
                )
                target = submit_btn

            return {
                "screen_summary": f"Active application form on '{page_title}' with {len(form_inputs)} input fields.",
                "detected_page_type": "application_form",
                "next_action": next_action,
                "target_hint": _format_region((target or {}).get("region", "main content")),
                "target_element_id": (target or {}).get("el_id"),
                "required_inputs": required_inputs,
                "detected_deadlines": detected_deadlines,
                "warnings": warnings,
                "confidence": 0.91,
                "matching_past_activity": matching_past,
            }

        # Case C: Confirmation / Receipt Screen
        confirm_el = _find_element(dom_elements, ["save activity", "download receipt", "registration confirmed", "submitted"])
        if "confirmed" in all_text.lower() or "successfully" in all_text.lower():
            return {
                "screen_summary": f"Completion confirmation screen on '{page_title}'.",
                "detected_page_type": "confirmation",
                "next_action": "Your procedure appears complete! Click 'Save Activity' in the assistant to record this procedure and schedule next year's reminder.",
                "target_hint": _format_region((confirm_el or {}).get("region", "center")),
                "target_element_id": (confirm_el or {}).get("el_id"),
                "required_inputs": [],
                "detected_deadlines": detected_deadlines,
                "warnings": warnings,
                "confidence": 0.92,
                "matching_past_activity": matching_past,
            }

        # Case D: Goal-Matched Navigation Link on Portal / Dashboard
        goal_keywords = _goal_keywords(goal_lower)
        nav_match = _find_element(dom_elements, goal_keywords)
        if nav_match and "login" not in str(nav_match.get("text", "")).lower():
            label = nav_match.get("text") or nav_match.get("aria_label") or "the target option"
            region = _format_region(nav_match.get("region", "page"))
            return {
                "screen_summary": f"Portal view '{page_title}' displaying navigation options.",
                "detected_page_type": "dashboard_or_navigation",
                "next_action": f"Click on the \"{label}\" option in the {region}.",
                "target_hint": region,
                "target_element_id": nav_match.get("el_id"),
                "required_inputs": [],
                "detected_deadlines": detected_deadlines,
                "warnings": warnings,
                "confidence": 0.94,
                "matching_past_activity": matching_past,
            }

        # Case E: Landing Page with Login CTA
        if login_link:
            label = login_link.get("text") or "Student Login"
            region = _format_region(login_link.get("region", "top-right"))
            return {
                "screen_summary": f"Public portal landing page '{page_title}'.",
                "detected_page_type": "landing_page",
                "next_action": f"Click on the {label} option at the {region}.",
                "target_hint": region,
                "target_element_id": login_link.get("el_id"),
                "required_inputs": ["Student ID / Credentials on next screen"],
                "detected_deadlines": detected_deadlines,
                "warnings": warnings,
                "confidence": 0.95,
                "matching_past_activity": matching_past,
            }

        # Case F: Live Screen-Share Frame without DOM (external site like UCCMS)
        if screenshot_base64 and not dom_elements:
            approx_kb = max(1, round(len(screenshot_base64) * 3 / 4 / 1024))
            note_hint = f" Note received: \"{user_note}\"." if user_note else ""
            uccms_mode = "uccms" in goal_lower or "uccms" in page_title.lower() or "uccms" in user_note.lower()
            next_action = (
                "Live screen frame captured (~"
                f"{approx_kb} KB) from your shared viewing window. "
                "To inspect exact buttons and text inside external portals like UCCMS automatically, "
                "add a Gemini or OpenAI Vision API key in Vision AI Settings (top of the Side Panel) or set GEMINI_API_KEY / OPENAI_API_KEY. "
                + (
                    "Meanwhile, for UCCMS: check the left navigation sidebar or top menu for Admissions / Registration / Examination / Fee modules, complete required fields, and capture again on the next screen."
                    if uccms_mode
                    else f"Meanwhile, navigate to the section matching '{goal}' on your shared screen and click Analyze Screen again on the next step."
                )
            )
            return {
                "screen_summary": f"Shared external screen frame captured from '{page_title or 'Live Screen Share'}' (~{approx_kb} KB).{note_hint}",
                "detected_page_type": "live_screen_share",
                "next_action": next_action,
                "target_hint": "Shared Screen Viewing Window (External Tab/Window)",
                "target_element_id": None,
                "required_inputs": [
                    "Check visible required fields (*) on the shared portal",
                    "Configure Vision AI key for live pixel OCR guidance on external tabs",
                ],
                "detected_deadlines": detected_deadlines,
                "warnings": warnings
                + [
                    "Running in local offline mode: external browser tabs/windows shared via Screen Share do not expose DOM text without a Vision AI model."
                ],
                "confidence": 0.65,
                "matching_past_activity": matching_past,
            }

        # Fallback: Uncertain / Ask user to scroll or clarify
        return {
            "screen_summary": f"Viewing '{page_title or page_url}' ({len(dom_elements)} visible elements).",
            "detected_page_type": "unknown",
            "next_action": (
                f"I could not find a clear button for \"{goal}\" on the currently visible portion of the screen. "
                "Please scroll down or ask a specific question in the chat below."
            ),
            "target_hint": "Not visible on current viewport",
            "target_element_id": None,
            "required_inputs": [],
            "detected_deadlines": detected_deadlines,
            "warnings": warnings,
            "confidence": 0.45,
            "matching_past_activity": matching_past,
        }

    # --- Optional Live VLM API Callers ---

    def _call_gemini_analyze(self, **kwargs: Any) -> dict[str, Any]:
        api_key = kwargs["api_key"]
        dom_slice = kwargs["dom_elements"][:80]
        parts: list[dict[str, Any]] = [
            {
                "text": (
                    "You are Smart Application Assistant, an AI-powered live website navigation & application guide "
                    "(specifically supporting Karnataka's UUCMS portal at uucms.karnataka.gov.in as well as university portals). "
                    "Analyze the shared screen image carefully (and any sanitized DOM nodes if provided). "
                    "For UUCMS: recognize Student vs Admin login, Academics -> Course Registration (NEP/SEP/CBCS), "
                    "Examination -> Exam Application Form -> Proceed to Pay, Check Payment Status for pending fees, Results/Revaluation, and SSP ID linking. "
                    "Never attempt to solve or enter Captchas or passwords — instruct the user to enter Captchas/passwords directly. "
                    "Return strict JSON with keys: "
                    "screen_summary, detected_page_type, next_action, target_hint, target_element_id (string or null), "
                    "required_inputs (array of strings), detected_deadlines (array of {label,date}), warnings (array of strings), confidence (0-1). "
                    "Be specific about what button, link, menu, or form field to click/fill next and where it is located on screen (e.g. top-right, left sidebar, center). "
                    "Never invent unseen controls.\n"
                    f"User Goal: {kwargs['goal']}\n"
                    f"User Note: {kwargs.get('user_note', '')}\n"
                    f"Page: {kwargs['page_title']} ({kwargs['page_url']})\n"
                    f"Sanitized DOM ({len(dom_slice)} elements): {json.dumps(dom_slice)}"
                )
            }
        ]
        if kwargs.get("screenshot_base64"):
            b64 = kwargs["screenshot_base64"].split(",")[-1]
            parts.append({"inline_data": {"mime_type": "image/jpeg", "data": b64}})

        payload = json.dumps(
            {
                "contents": [{"parts": parts}],
                "generationConfig": {"responseMimeType": "application/json"},
            }
        ).encode("utf-8")
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.5-flash:generateContent?key={api_key}"
        )
        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        raw_text = body["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(raw_text)
        parsed["matching_past_activity"] = _match_past_activity(
            kwargs["goal"].lower(), kwargs["page_url"], kwargs["past_activities"]
        )
        return parsed

    def _call_openai_analyze(self, **kwargs: Any) -> dict[str, Any]:
        api_key = kwargs["api_key"]
        dom_slice = kwargs["dom_elements"][:80]
        content: list[dict[str, Any]] = [
            {
                "type": "text",
                "text": (
                    "You are Smart Application Assistant guiding a user live on a website (such as Karnataka UUCMS at uucms.karnataka.gov.in or a university portal). "
                    "Never solve or fill Captchas or passwords — tell the user to type them directly. "
                    "Look closely at the shared screen image and return strict JSON with keys: "
                    "screen_summary, detected_page_type, next_action, target_hint, target_element_id (or null), "
                    "required_inputs (array), detected_deadlines (array of {label,date}), warnings (array), confidence (0-1). "
                    "Give exact visual navigation instructions (what to click, where on the screen it is, and what info to enter).\n"
                    f"Goal: {kwargs['goal']}\nUser Note: {kwargs.get('user_note', '')}\nPage: {kwargs['page_title']}\n"
                    f"DOM: {json.dumps(dom_slice)}"
                ),
            }
        ]
        if kwargs.get("screenshot_base64"):
            img = kwargs["screenshot_base64"]
            if not img.startswith("data:"):
                img = f"data:image/jpeg;base64,{img}"
            content.append({"type": "image_url", "image_url": {"url": img}})

        payload = json.dumps(
            {
                "model": "gpt-4o-mini",
                "response_format": {"type": "json_object"},
                "messages": [{"role": "user", "content": content}],
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            "https://api.openai.com/v1/chat/completions",
            data=payload,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        parsed = json.loads(body["choices"][0]["message"]["content"])
        parsed["matching_past_activity"] = _match_past_activity(
            kwargs["goal"].lower(), kwargs["page_url"], kwargs["past_activities"]
        )
        return parsed

    def _call_vision_chat(
        self,
        *,
        provider: str,
        api_key: str,
        question: str,
        goal: str,
        page_title: str,
        dom_elements: list[dict[str, Any]],
        past_activities: list[dict[str, Any]],
        screenshot_base64: str | None,
        rag_context: str = "",
    ) -> dict[str, Any]:
        prompt = (
            f"{UUCMS_SYSTEM_PROMPT}\n\n"
            f"Verified UUCMS Knowledge Base Context:\n{rag_context}\n\n"
            f"Goal: {goal}\nPage: {page_title}\nStudent Question: {question}"
        )
        if provider == "gemini":
            parts: list[dict[str, Any]] = [{"text": prompt}]
            if screenshot_base64:
                b64 = screenshot_base64.split(",")[-1]
                parts.append({"inline_data": {"mime_type": "image/jpeg", "data": b64}})
            payload = json.dumps({"contents": [{"parts": parts}]}).encode("utf-8")
            url = (
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"gemini-2.5-flash:generateContent?key={api_key}"
            )
            req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=20) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            ans = body["candidates"][0]["content"]["parts"][0]["text"]
            return {"answer": ans, "target_element_id": None, "grounded_in": "rag_vision" if screenshot_base64 else "rag_llm"}

        content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
        if screenshot_base64:
            img = screenshot_base64 if screenshot_base64.startswith("data:") else f"data:image/jpeg;base64,{screenshot_base64}"
            content.append({"type": "image_url", "image_url": {"url": img}})
        payload = json.dumps(
            {
                "model": "gpt-4o-mini",
                "messages": [{"role": "user", "content": content}],
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            "https://api.openai.com/v1/chat/completions",
            data=payload,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        ans = body["choices"][0]["message"]["content"]
        return {"answer": ans, "target_element_id": None, "grounded_in": "rag_vision" if screenshot_base64 else "rag_llm"}


def _find_element(elements: list[dict[str, Any]], keywords: list[str]) -> dict[str, Any] | None:
    best = None
    best_score = 0
    for el in elements:
        if el.get("tag") not in {"a", "button", "input"} and el.get("role") not in {"button", "link"}:
            continue
        text = " ".join(str(el.get(k, "")) for k in ("text", "aria_label", "label")).lower().strip()
        if not text:
            continue
        for idx, kw in enumerate(keywords):
            if kw in text:
                score = (len(keywords) - idx) * 10 + (5 if text == kw else 0)
                if score > best_score:
                    best_score = score
                    best = el
    return best


def _goal_keywords(goal_lower: str) -> list[str]:
    if "course" in goal_lower or "register" in goal_lower:
        return ["course registration", "register courses", "enrollment", "courses", "registration"]
    if "exam" in goal_lower:
        return ["examination application", "exam form", "exam registration", "examinations", "exam"]
    if "scholar" in goal_lower:
        return ["scholarship application", "scholarship", "financial aid", "grants"]
    if "fee" in goal_lower or "pay" in goal_lower or "tuition" in goal_lower:
        return ["fee payment", "pay fees", "tuition", "payments", "billing"]
    words = [w for w in re.findall(r"[a-z0-9]+", goal_lower) if len(w) > 3]
    return words or ["start", "apply", "continue"]


def _format_region(region: str) -> str:
    mapping = {
        "top-right": "top right corner",
        "top-left": "top left corner",
        "top-center": "top navigation bar",
        "center": "main area",
        "bottom-right": "bottom right area",
        "bottom-left": "bottom left area",
    }
    return mapping.get(region, region.replace("-", " "))


def _extract_deadlines(text: str) -> list[dict[str, str]]:
    found: list[dict[str, str]] = []
    seen = set()
    for match in DEADLINE_RE.finditer(text):
        label = match.group(1).strip(" :-•")
        dt = match.group(2).strip()
        key = (label.lower(), dt.lower())
        if key not in seen:
            seen.add(key)
            found.append({"label": label, "date": dt})
    return found[:5]


def _match_past_activity(
    goal_lower: str, page_url: str, past_activities: list[dict[str, Any]]
) -> dict[str, Any] | None:
    for act in past_activities:
        cat = str(act.get("category", "")).replace("_", " ")
        title = str(act.get("title", "")).lower()
        if any(tok in goal_lower for tok in cat.split() if len(tok) > 3) or any(
            tok in title for tok in goal_lower.split() if len(tok) > 3
        ):
            return {
                "id": act["id"],
                "title": act["title"],
                "academic_term": act.get("academic_term", ""),
                "notes": act.get("notes", ""),
                "summary_steps": act.get("summary_steps", []),
            }
    return None
