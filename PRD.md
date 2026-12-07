# Product Requirements Document (PRD)

**Project Name:** Smart Application Assistant  
**Subtitle:** An AI-Powered Live Website Navigation and Reminder System  
**Document Status:** Draft v1.0 (Derived from Project Abstract)  
**Last Updated:** 2026-11-30  

---

## 1. Executive Summary

**Smart Application Assistant** is an AI-powered application that simplifies navigating websites, completing online applications, and tracking important academic and personal deadlines.

Students and everyday users frequently struggle with multi-step institutional portals—such as course registration, examination applications, scholarship submissions, and fee payments—because interfaces are cluttered, terminology is unclear, and required steps or documents are easy to miss.

With explicit user permission, Smart Application Assistant analyzes the currently visible website screen, identifies relevant buttons, menus, and form fields, and delivers clear step-by-step guidance via an interactive chatbot. In addition, it records completed application procedures and academic schedules so it can send timely reminders before recurring deadlines and guide users smoothly when similar procedures arise in future academic cycles.

---

## 2. Problem Statement

Users interacting with academic, government, and administrative portals face four recurring challenges:
1. **Complex Navigation:** Critical entry points (e.g., *Student Login*, *Course Registration*, *Exam Form*) are buried in inconsistent menus.
2. **Unclear Form Requirements:** Users do not know which options to select, what supporting details are required, or what sequence of screens follows.
3. **Missed Deadlines:** Academic schedules—registration windows, exam deadlines, assignment submissions, and fee payments—are scattered across portals and easily forgotten.
4. **Lack of Continuity Across Years:** When annual or semesterly tasks repeat (e.g., next year's course registration or scholarship renewal), users must re-learn the same multi-step workflow from scratch.

---

## 3. Target Audience & User Personas

| Persona | Description | Primary Needs |
| :--- | :--- | :--- |
| **College / University Student (Primary)** | Undergraduate or postgraduate student using university portals for courses, exams, fees, and scholarships. | Fast step-by-step portal guidance, clear form explanations, reliable deadline alerts, year-over-year procedure recall. |
| **First-Time / Non-Technical Applicant** | User unfamiliar with complex online forms (admissions, financial aid, public portals). | Plain-language instructions ("click X at top-right"), reassurance on what inputs are needed, instant Q&A support. |

---

## 4. Product Goals & Non-Goals

### 4.1 Goals
- Provide real-time, permission-based live screen understanding of web pages.
- Deliver actionable, step-by-step navigation and form-filling guidance in plain language.
- Answer ad-hoc user queries about where to find portal sections or how to complete a step.
- Maintain a structured history of completed procedures and academic schedules.
- Trigger proactive reminders ahead of upcoming deadlines and recurring annual/semesterly windows.

### 4.2 Non-Goals (v1.0)
- **No Unattended Autonomous Submissions:** The assistant guides and explains; it must not autonomously submit payments, sign legal declarations, or finalize registrations without explicit user action.
- **No Credential Storage:** The assistant must never store or transmit user passwords, PINs, or payment card details.
- **No Background Spying:** Screen analysis only occurs when explicitly activated/permitted by the user for the active tab/session.

---

## 5. Functional Requirements

### FR-1: Live Screen Understanding
- **FR-1.1 Explicit Permission Gate:** The user must explicitly activate the assistant and grant screen-analysis permission before any page content or screenshot is captured or sent for AI processing. A visible active-state indicator must be shown while live guidance is enabled.
- **FR-1.2 Layout & Element Recognition:** The system analyzes the currently visible webpage (combining sanitized DOM metadata and/or viewport screenshot) to identify navigation menus, buttons, links, form fields, labels, error messages, and on-page instructions.
- **FR-1.3 Sensitive Field Exclusion:** Password fields, payment inputs, and sensitive personal tokens are masked or excluded locally prior to AI analysis.

### FR-2: Step-by-Step Website Guidance
- **FR-2.1 Contextual Next-Step Instructions:** Based on the user's stated goal and current screen, the assistant outputs concrete instructions specifying *what to click*, *where to navigate* (including visual location cues such as "top right corner"), and *what information to enter*.
- **FR-2.2 Multi-Screen Continuity:** As the user advances from one screen to the next (e.g., landing page -> login -> portal dashboard -> form), the assistant maintains session context and updates instructions for the newly visible screen.
- **FR-2.3 Visual Element Highlighting (Optional/Progressive):** Where a DOM target can be reliably matched, the UI may visually highlight the recommended button or field on the page alongside the chat instruction.

### FR-3: Application Filling Assistance
- **FR-3.1 Supported Workflows:** Support guidance for course registration, examination applications, scholarship applications, fee payments, and general multi-step web forms.
- **FR-3.2 Field & Requirement Explanations:** Explain what each visible form field expects (formatting, document types, eligibility selections) and summarize prerequisites shown on the screen.
- **FR-3.3 Validation & Error Recovery:** When a portal displays a form error or missing-field warning, the assistant explains the cause and how to fix it.

### FR-4: Smart Reminders and Notifications
- **FR-4.1 Schedule & Deadline Capture:** Users can save deadlines manually, extract them from a viewed portal page (with confirmation), or inherit them from recorded activities.
- **FR-4.2 Multi-Interval Notifications:** Send timely reminders (e.g., 14 days, 7 days, 24 hours before a deadline, configurable by the user) for course registration, exam forms, assignment submissions, fee payments, and other tasks.
- **FR-4.3 Recurring / Annual Awareness:** Use previously recorded academic dates to alert users when the next cycle's registration or application window is approaching.

### FR-5: Previous Year Activity Tracking
- **FR-5.1 Procedure History Log:** Upon completing (or pausing) an application workflow, save a structured summary: portal name/URL pattern, task category, academic term/year, completion date, and high-level steps taken.
- **FR-5.2 Historical Replay & Preparation:** When a user initiates a similar task in a later semester or academic year, surface past steps, required documents, and notes to help them prepare and navigate faster.

### FR-6: AI Query Assistant
- **FR-6.1 Natural Language Q&A:** Provide a persistent chatbot interface where users can ask questions such as *"Where can I find course registration?"* or *"What does this fee category mean?"*.
- **FR-6.2 Context-Aware Answers:** Ground responses in the current visible screen (if live analysis is active) and the user's saved procedure history, while clearly stating when information cannot be verified from the page.

---

## 6. Primary User Journey (Course Registration Example)

1. **Open Portal:** Student opens their college website / course registration portal in the browser.
2. **Activate Assistant:** Student opens the Smart Application Assistant side panel, enters goal (*"Register for Fall courses"*), and clicks **Analyze Screen** (granting permission).
3. **First Instruction:** Assistant analyzes the visible screen and responds: *"Click on the **Student Login** option at the top right corner."*
4. **Guided Progression:** After the student logs in and reaches the dashboard, the assistant analyzes the updated screen, directs them to the Course Registration section, explains required course codes/credit limits, and guides each screen until submission.
5. **Save Activity & Set Future Reminder:** Student confirms saving the completed activity. The system logs the registration period and steps, and schedules a reminder ahead of the next registration period.

---

## 7. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Performance / Latency** | Screen analysis and next-step guidance should return within **<= 3–5 seconds** under normal network conditions. |
| **Privacy & Security** | Explicit opt-in per session; zero retention of raw screenshots after analysis unless explicitly saved; local redaction of password/card fields; encrypted transport (HTTPS/TLS). |
| **Reliability** | Reminder scheduler must deliver notifications reliably without duplicate alerts; graceful fallback if a site blocks screenshots or uses dynamic/shadow DOM. |
| **Usability & Accessibility** | Clean side-panel UI that does not obscure the host website; keyboard navigable; readable typography and high-contrast step cards. |
| **Portability** | Works across standard modern university and administrative web portals without site-specific hardcoding. |

---

## 8. Success Metrics (KPIs)

- **Task Completion Rate:** Percentage of started guided workflows completed without abandonment.
- **Time-to-Next-Step:** Reduction in time users spend searching for menus/buttons compared to unguided navigation.
- **Instruction Accuracy:** User thumbs-up / step-confirmation rate on AI-identified buttons and form explanations.
- **Reminder Effectiveness:** Percentage of tracked deadlines acknowledged or completed on time.
- **Repeat-Cycle Reuse:** Percentage of returning users referencing saved previous-year activities.

---

## 9. Assumptions, Constraints & Risks

- **Constraint:** Some portals use strict Content Security Policies (CSP), iframes, or canvas rendering; combining viewport screenshots with sanitized DOM snapshots mitigates single-method blind spots.
- **Risk — Hallucinated UI Actions:** An AI model could misread small icons or guess off-screen buttons. *Mitigation:* Ground instructions strictly in visible screen evidence and instruct the model to ask the user to scroll or clarify when uncertain.
- **Risk — Sensitive Data Exposure:** Forms often include student IDs, financial info, or credentials. *Mitigation:* Enforce client-side redaction rules before any payload leaves the browser.
