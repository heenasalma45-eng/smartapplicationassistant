# Technical & UX Design Specification

**Project:** Smart Application Assistant  
**Last Updated:** 2026-11-30  

---

## 1. UX Design Principles

1. **Co-Pilot, Never Obstructive:** The assistant lives in the browser Side Panel so it never covers buttons, menus, or form fields on the target website.
2. **Transparent Permission State:** A prominent status pill always shows whether screen analysis is **Paused (Private)** or **Active (Current Tab Only)**.
3. **Action-First Step Cards:** Instead of long paragraphs, live guidance renders a concise primary instruction card (*What to click*, *Where it is*, *What info you need*), followed by optional expandable details.
4. **Honest Uncertainty:** When a target button is scrolled off-screen, behind a login, or ambiguous, the UI explicitly asks the user to scroll, log in, or clarify rather than guessing.

---

## 2. Side Panel UI Structure

The Side Panel (~360–420px wide) is organized into three primary tabs plus a persistent top permission/goal header:

```
+------------------------------------------+
| Smart Application Assistant              |
| [● Screen Access: Ready | Analyze Page]  |
| Goal: "Register for Fall 2026 courses"   |
+------------------------------------------+
| [ Guide ]   [ Reminders (3) ] [ History ]|
+------------------------------------------+
|                                          |
|  STEP 1 OF ~4                            |
|  +------------------------------------+  |
|  | Next Action:                       |  |
|  | Click "Student Login" at the       |  |
|  | top right corner.                  |  |
|  |                                    |  |
|  | [Highlight on Page]  [Done / Next] |  |
|  +------------------------------------+  |
|                                          |
|  Required Info on This Screen:           |
|  • Student ID / University Email         |
|  • Portal Password (entered by you)      |
|                                          |
|  Past Year Tip (Fall 2025):              |
|  "After login, look under Academics ->   |
|   Course Enrollment."                    |
|                                          |
+------------------------------------------+
| Ask anything... (e.g. "Where is fees?")  |
| [                              ] [Send]  |
+------------------------------------------+
```

### 2.1 Tab Views
- **Guide Tab:** Active goal input, **Analyze Current Screen** CTA, structured Step Card, **Highlight on Page** toggle, **Save Completed Activity** action, and conversational AI Query Assistant input.
- **Reminders Tab:** Upcoming academic & personal deadlines sorted by urgency (Overdue / Due Soon / Upcoming), quick-add deadline form, and toggleable recurrence (One-time / Semesterly / Annual).
- **History Tab (Previous Year Activity Tracking):** Searchable log of past completed procedures (e.g., *Fall 2025 Course Registration*, *2025 Merit Scholarship*), showing dates, portal URL, step summary, and a **Reuse / Prepare Checklist** button.

### 2.2 On-Page Visual Highlighter
When the user clicks **Highlight on Page** (or auto-highlight is enabled):
- Content Script locates the element by `target_element_id` (assigned during DOM extraction).
- Renders a temporary, pointer-events-none overlay box (`2px solid` high-contrast ring + small floating label `"Click here"`) that automatically dismisses on click, scroll change, or user cancel.

---

## 3. Data Models (Conceptual Schema)

### `users`
| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Unique user identifier |
| `email` | String (Unique) | User account email |
| `display_name` | String | Optional display name |
| `notification_prefs` | JSONB | Default lead times (e.g., `[14, 7, 1]` days), browser/email flags |
| `created_at` | Timestamp | |

### `procedure_sessions`
| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | UUID (PK) | Active or completed guidance session |
| `user_id` | UUID (FK) | Owner |
| `goal` | String | e.g., `"Course registration"` |
| `category` | Enum | `course_registration`, `exam_form`, `scholarship`, `fee_payment`, `other` |
| `portal_domain` | String | e.g., `portal.university.edu` |
| `status` | Enum | `active`, `paused`, `completed`, `abandoned` |
| `started_at` | Timestamp | |
| `completed_at` | Timestamp | Nullable |

### `procedure_steps`
| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | UUID (PK) | |
| `session_id` | UUID (FK) | Parent session |
| `step_number` | Integer | Sequential index |
| `page_url_path` | String | Sanitized path (query tokens stripped) |
| `screen_summary` | Text | AI summary of visible screen |
| `instruction_text` | Text | Guidance shown to user |
| `target_hint` | String | Visual location cue (e.g., `"top right corner"`) |
| `user_feedback` | Enum | `helpful`, `unclear`, `none` |
| `created_at` | Timestamp | |

### `academic_activities` (Previous Year Activity Tracking)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | UUID (PK) | |
| `user_id` | UUID (FK) | |
| `title` | String | e.g., `"Fall Course Registration"` |
| `category` | Enum | Same categories as `procedure_sessions` |
| `portal_domain` | String | Domain for matching future visits |
| `academic_term` | String | e.g., `"Fall 2026"` |
| `window_start` | Date | Optional start of registration/application period |
| `window_end` | Date | Deadline / end date |
| `summary_steps` | JSONB | Ordered list of key steps & required documents |
| `notes` | Text | User or AI-generated preparation notes |
| `completed_at` | Timestamp | |

### `reminders`
| Field | Type | Notes |
| :--- | :--- | :--- |
| `id` | UUID (PK) | |
| `user_id` | UUID (FK) | |
| `activity_id` | UUID (FK, Nullable) | Optional link to saved `academic_activities` |
| `title` | String | e.g., `"Fall Course Registration Opens"` |
| `category` | Enum | `course_registration`, `exam_form`, `assignment`, `fee_payment`, `scholarship`, `other` |
| `due_at` | Timestamp | Target deadline/event date |
| `lead_days` | Integer[] | e.g., `[14, 3, 1]` |
| `recurrence` | Enum | `none`, `semester`, `annual` |
| `status` | Enum | `scheduled`, `notified`, `completed`, `dismissed` |
| `last_notified_at` | Timestamp | Prevents duplicate alerts |

---

## 4. API Contract (v1)

### Guidance & Query Endpoints
- `POST /api/v1/sessions` — Create a new guidance session (`goal`, `portal_domain`, `category`).
- `POST /api/v1/guidance/analyze` — Analyze visible screen.
  - **Request:** `{ session_id, url, page_title, dom_elements[], screenshot_base64, user_note? }`
  - **Response:** `{ step_id, screen_summary, detected_page_type, next_action, target_hint, target_element_id?, required_inputs[], warnings[], confidence, matching_past_activity? }`
- `POST /api/v1/guidance/chat` — Ask an open-ended question (`session_id`, `question`, optional current `dom_elements[]`).
- `POST /api/v1/guidance/feedback` — Record whether a step instruction was helpful or unclear.

### Activity & Reminder Endpoints
- `GET /api/v1/activities` — List/search saved procedure history (supports filtering by `portal_domain`, `category`).
- `POST /api/v1/activities` — Save a completed procedure + academic schedule.
- `GET /api/v1/reminders` — Fetch upcoming and due reminders.
- `POST /api/v1/reminders` — Create a reminder (manual or derived from activity/screen).
- `PATCH /api/v1/reminders/{id}` — Mark complete, snooze, or update lead days/recurrence.
- `DELETE /api/v1/reminders/{id}` — Remove a reminder.

---

## 5. DOM Extraction & Structured AI Prompt Design

### 5.1 Sanitized DOM Node Format
Instead of sending raw HTML (which is huge and may leak hidden data), the Content Script extracts visible interactive elements up to a token budget (~150–250 elements):
```json
{
  "el_id": "saa-12",
  "tag": "a",
  "role": "link",
  "text": "Student Login",
  "aria_label": "Student Login Portal",
  "bbox": { "x": 1120, "y": 24, "w": 110, "h": 32 },
  "region": "top-right",
  "sensitive": false
}
```
For `<input>` elements:
- `type`, `label`, `placeholder`, `required`, and `has_value: boolean` are included.
- Actual user-typed `value` is **never** sent for `password`, `hidden`, `tel`, payment fields, or fields matching PII patterns.

### 5.2 Structured LLM Output Schema
The Guidance Orchestrator enforces strict JSON output:
```json
{
  "screen_summary": "University portal homepage with navigation bar and announcements.",
  "detected_page_type": "landing_page",
  "next_action": "Click on the 'Student Login' option at the top right corner.",
  "target_hint": "Top right corner header navigation",
  "target_element_id": "saa-12",
  "required_inputs": [],
  "detected_deadlines": [
    { "label": "Fall Course Registration Deadline", "date": "2026-12-10" }
  ],
  "warnings": [],
  "confidence": 0.94
}
```
If `confidence < 0.6` or the needed control is not visible, `next_action` must explicitly tell the user what is unclear or ask them to scroll/navigate to the relevant section.
