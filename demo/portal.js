(function () {
  "use strict";

  const viewport = document.getElementById("portal-viewport");
  const viewingPane = document.getElementById("viewing-window-pane");
  const assistantFrame = document.getElementById("assistant-frame");

  const modePortalBtn = document.getElementById("mode-portal-btn");
  const modeScreenBtn = document.getElementById("mode-screen-btn");

  const screenVideo = document.getElementById("screen-video");
  const screenCanvas = document.getElementById("screen-capture-canvas");
  const meetEmptyState = document.getElementById("meet-empty-state");
  const meetLiveBadge = document.getElementById("meet-live-badge");
  const meetStreamLabel = document.getElementById("meet-stream-label");
  const shareErrorMsg = document.getElementById("share-error-msg");
  const btnStartShare = document.getElementById("btn-start-share");
  const btnSwitchShare = document.getElementById("btn-switch-share");
  const btnStopShare = document.getElementById("btn-stop-share");
  const btnAnalyzeFrame = document.getElementById("btn-analyze-frame");
  const toggleAutoguide = document.getElementById("toggle-autoguide");
  const screenUserNote = document.getElementById("screen-user-note");

  const portalState = {
    mode: "portal", // "portal" | "screen_share"
    view: "home",
    loggedInUser: null,
    errorMsg: "",
    lastCompletedTitle: "",
    mediaStream: null,
    streamLabel: "",
    autoguideTimer: null,
  };

  function setMode(mode) {
    portalState.mode = mode;
    const isScreen = mode === "screen_share";
    modeScreenBtn.classList.toggle("active", isScreen);
    modePortalBtn.classList.toggle("active", !isScreen);
    viewingPane.classList.toggle("hidden", !isScreen);
    viewport.classList.toggle("hidden", isScreen);
    if (window.SAADomExtractor) window.SAADomExtractor.clearHighlight();
  }

  modePortalBtn.addEventListener("click", () => setMode("portal"));
  modeScreenBtn.addEventListener("click", () => setMode("screen_share"));

  function navigate(view) {
    setMode("portal");
    portalState.view = view;
    portalState.errorMsg = "";
    if (window.SAADomExtractor) window.SAADomExtractor.clearHighlight();
    render();
  }

  const VIEWS = {
    home: renderHome,
    academics: renderAcademics,
    calendar: renderCalendar,
    help_desk: renderHelpDesk,
    login: renderLogin,
    dashboard: renderDashboard,
    course_registration: renderCourseRegistration,
    exam_form: renderExamForm,
    scholarship: renderScholarship,
    fee_payment: renderFeePayment,
    confirmation: renderConfirmation,
  };

  function switchAssistantTab(tab) {
    if (assistantFrame && assistantFrame.contentWindow) {
      assistantFrame.contentWindow.postMessage({ type: "SAA_SWITCH_TAB", tab }, "*");
    }
  }

  function askAssistantQuestion(question) {
    if (assistantFrame && assistantFrame.contentWindow) {
      assistantFrame.contentWindow.postMessage({ type: "SAA_ASK_QUESTION", question }, "*");
    }
  }

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.nav));
  });

  document.querySelectorAll("[data-panel-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchAssistantTab(btn.dataset.panelTab));
  });

  function renderHeader(showLoginBtn = true) {
    const active = portalState.view;
    return `
      <header class="uni-header">
        <button class="uni-brand-btn" id="nav-brand-home" type="button">Agnes University</button>
        <div class="uni-header-actions">
          <button class="uni-link-btn ${active === "academics" ? "active" : ""}" id="nav-academics" type="button">Academics</button>
          <button class="uni-link-btn ${active === "calendar" ? "active" : ""}" id="nav-calendar" type="button">Academic Calendar</button>
          <button class="uni-link-btn ${active === "help_desk" ? "active" : ""}" id="nav-helpdesk" type="button">Help Desk</button>
          ${
            portalState.loggedInUser
              ? `
                <button class="uni-link-btn ${active === "dashboard" ? "active" : ""}" id="nav-dashboard" type="button">Dashboard (${portalState.loggedInUser})</button>
                <button class="uni-btn-login" id="btn-sign-out" type="button">Sign Out</button>
              `
              : showLoginBtn
                ? `<button class="uni-btn-login" id="btn-student-login" type="button">Student Login</button>`
                : `<button class="uni-btn-login" id="btn-student-login" type="button">Student Login</button>`
          }
        </div>
      </header>
    `;
  }

  function bindHeaderEvents() {
    const brandBtn = document.getElementById("nav-brand-home");
    if (brandBtn) brandBtn.addEventListener("click", () => navigate("home"));

    const academicsBtn = document.getElementById("nav-academics");
    if (academicsBtn) academicsBtn.addEventListener("click", () => navigate("academics"));

    const calendarBtn = document.getElementById("nav-calendar");
    if (calendarBtn) calendarBtn.addEventListener("click", () => navigate("calendar"));

    const helpBtn = document.getElementById("nav-helpdesk");
    if (helpBtn) helpBtn.addEventListener("click", () => navigate("help_desk"));

    const loginBtn = document.getElementById("btn-student-login");
    if (loginBtn) loginBtn.addEventListener("click", () => navigate("login"));

    const dashBtn = document.getElementById("nav-dashboard");
    if (dashBtn) dashBtn.addEventListener("click", () => navigate("dashboard"));

    const signOutBtn = document.getElementById("btn-sign-out");
    if (signOutBtn) {
      signOutBtn.addEventListener("click", () => {
        portalState.loggedInUser = null;
        navigate("home");
      });
    }
  }

  function renderHome() {
    viewport.innerHTML = `
      ${renderHeader(true)}
      <section class="uni-hero">
        <h1>Welcome to Agnes University Student Portal</h1>
        <p>Access course enrollment, examination forms, scholarships, and semester fee payments online.</p>
      </section>
      <main class="uni-content">
        <div class="saa-deadline-notice">
          <strong>Important Academic Notices:</strong>
          <div class="notice-row">
            <span>Fall Course Registration Deadline: 2026-12-10</span>
            <button class="uni-btn" type="button" id="notice-course-reg">Open Course Registration</button>
          </div>
          <div class="notice-row">
            <span>End-Semester Examination Application Deadline: 2026-12-18</span>
            <button class="uni-btn" type="button" id="notice-exam-form">Open Exam Form</button>
          </div>
        </div>
        <div class="uni-grid">
          <div class="uni-card uni-card-clickable" id="card-academics">
            <h3>Academics &amp; Services</h3>
            <p>Browse degree programs, course registration, exams, scholarships, and fee portals.</p>
            <button class="uni-btn" type="button" id="btn-card-academics">Explore Academics</button>
          </div>
          <div class="uni-card uni-card-clickable" id="card-calendar">
            <h3>Academic Calendar</h3>
            <p>View semester start dates, exam windows, and schedule smart reminders.</p>
            <button class="uni-btn" type="button" id="btn-card-calendar">View Academic Calendar</button>
          </div>
          <div class="uni-card uni-card-clickable" id="card-helpdesk">
            <h3>Help Desk &amp; Student Login</h3>
            <p>Sign in with your Student ID or jump straight to AI Guide, Reminders, or History.</p>
            <button class="uni-btn" type="button" id="btn-card-helpdesk">Open Help Desk</button>
          </div>
        </div>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("notice-course-reg").addEventListener("click", () => navigate("course_registration"));
    document.getElementById("notice-exam-form").addEventListener("click", () => navigate("exam_form"));
    document.getElementById("card-academics").addEventListener("click", () => navigate("academics"));
    document.getElementById("card-calendar").addEventListener("click", () => navigate("calendar"));
    document.getElementById("card-helpdesk").addEventListener("click", () => navigate("help_desk"));
  }

  function renderAcademics() {
    viewport.innerHTML = `
      ${renderHeader(true)}
      <main class="uni-content">
        <h2>Agnes University Academics</h2>
        <p>Select an academic procedure or service below to begin or get live step-by-step guidance.</p>
        <div class="uni-grid">
          <div class="uni-card">
            <h3>Course Registration</h3>
            <p>Undergraduate &amp; Graduate Fall 2026 enrollment (max 18 credits).</p>
            <button class="uni-btn" type="button" id="acad-course-reg">Go to Course Registration</button>
          </div>
          <div class="uni-card">
            <h3>Examination Portal</h3>
            <p>Register for theory, practical, and supplementary end-semester exams.</p>
            <button class="uni-btn" type="button" id="acad-exam">Go to Examination Form</button>
          </div>
          <div class="uni-card">
            <h3>Scholarships &amp; Aid</h3>
            <p>Merit scholarships, STEM grants, and annual financial aid renewals.</p>
            <button class="uni-btn" type="button" id="acad-scholarship">Go to Scholarship Portal</button>
          </div>
          <div class="uni-card">
            <h3>Tuition &amp; Fee Payments</h3>
            <p>View semester fee structures and complete online fee payments.</p>
            <button class="uni-btn" type="button" id="acad-fees">Go to Fee Payment</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="uni-btn uni-btn-secondary" type="button" id="acad-ask-ai">Ask Assistant: "Where can I find course registration?"</button>
          <button class="uni-btn uni-btn-secondary" type="button" id="acad-back-home">Back to Portal Home</button>
        </div>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("acad-course-reg").addEventListener("click", () => navigate("course_registration"));
    document.getElementById("acad-exam").addEventListener("click", () => navigate("exam_form"));
    document.getElementById("acad-scholarship").addEventListener("click", () => navigate("scholarship"));
    document.getElementById("acad-fees").addEventListener("click", () => navigate("fee_payment"));
    document.getElementById("acad-ask-ai").addEventListener("click", () =>
      askAssistantQuestion("Where can I find course registration?")
    );
    document.getElementById("acad-back-home").addEventListener("click", () => navigate("home"));
  }

  function renderCalendar() {
    const events = [
      { title: "Fall Course Registration Deadline", date: "2026-12-10", cat: "course_registration", rec: "annual", view: "course_registration" },
      { title: "End-Semester Examination Application Deadline", date: "2026-12-18", cat: "exam_form", rec: "semester", view: "exam_form" },
      { title: "Merit Scholarship Renewal Window Closes", date: "2027-01-15", cat: "scholarship", rec: "annual", view: "scholarship" },
      { title: "Spring Semester Tuition Fee Due", date: "2027-01-25", cat: "fee_payment", rec: "semester", view: "fee_payment" },
    ];
    viewport.innerHTML = `
      ${renderHeader(true)}
      <main class="uni-content">
        <h2>Agnes University Academic Calendar (2026–2027)</h2>
        <table class="calendar-table">
          <thead>
            <tr>
              <th>Academic Event</th>
              <th>Date / Deadline</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${events
              .map(
                (ev, idx) => `
              <tr>
                <td><strong>${ev.title}</strong></td>
                <td>${ev.date}</td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="uni-btn" type="button" data-open-view="${ev.view}">Open Form</button>
                  <button class="uni-btn uni-btn-secondary" type="button" data-add-rem="${idx}">+ Add Reminder</button>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
        <div>
          <button class="uni-btn uni-btn-secondary" type="button" id="cal-view-reminders">Open Reminders Tab in Assistant</button>
        </div>
      </main>
    `;
    bindHeaderEvents();
    viewport.querySelectorAll("[data-open-view]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.openView));
    });
    viewport.querySelectorAll("[data-add-rem]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ev = events[Number(btn.dataset.addRem)];
        btn.disabled = true;
        btn.textContent = "Saving...";
        await fetch("/api/v1/reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: ev.title,
            due_at: ev.date,
            category: ev.cat,
            recurrence: ev.rec,
          }),
        });
        btn.textContent = "Reminder Added";
        if (assistantFrame && assistantFrame.contentWindow) {
          assistantFrame.contentWindow.postMessage({ type: "SAA_REFRESH_REMINDERS" }, "*");
        }
        switchAssistantTab("reminders");
      });
    });
    document.getElementById("cal-view-reminders").addEventListener("click", () => switchAssistantTab("reminders"));
  }

  function renderHelpDesk() {
    viewport.innerHTML = `
      ${renderHeader(true)}
      <main class="uni-content">
        <h2>Student Help Desk &amp; Quick Navigation</h2>
        <div class="uni-grid">
          <div class="uni-card">
            <h3>Assistant Tabs</h3>
            <p>Jump directly to any Smart Application Assistant tab on the right.</p>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="uni-btn" type="button" id="hd-guide">Open Guide</button>
              <button class="uni-btn" type="button" id="hd-reminders">Open Reminders</button>
              <button class="uni-btn" type="button" id="hd-history">Open History</button>
            </div>
          </div>
          <div class="uni-card">
            <h3>Quick Student Actions</h3>
            <p>Sign in or launch common university application workflows.</p>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="uni-btn" type="button" id="hd-login">Student Login</button>
              <button class="uni-btn uni-btn-secondary" type="button" id="hd-ask">Ask: How do I register?</button>
            </div>
          </div>
        </div>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("hd-guide").addEventListener("click", () => switchAssistantTab("guide"));
    document.getElementById("hd-reminders").addEventListener("click", () => switchAssistantTab("reminders"));
    document.getElementById("hd-history").addEventListener("click", () => switchAssistantTab("history"));
    document.getElementById("hd-login").addEventListener("click", () => navigate("login"));
    document.getElementById("hd-ask").addEventListener("click", () =>
      askAssistantQuestion("Where can I find course registration?")
    );
  }

  function renderLogin() {
    viewport.innerHTML = `
      ${renderHeader(false)}
      <main class="uni-content">
        <h2>Student Portal Login</h2>
        <form id="login-form" class="uni-form">
          <div class="uni-field">
            <label for="student-id">Student ID or University Email</label>
            <input id="student-id" name="student_id" type="text" placeholder="e.g. STU-2026-104" required />
          </div>
          <div class="uni-field">
            <label for="student-password">Portal Password</label>
            <input id="student-password" name="password" type="password" placeholder="Enter your password" required />
          </div>
          <div style="display:flex;gap:8px;">
            <button class="uni-btn" type="submit">Sign In</button>
            <button class="uni-btn uni-btn-secondary" type="button" id="back-home">Back</button>
          </div>
        </form>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("back-home").addEventListener("click", () => navigate("home"));
    document.getElementById("login-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const sid = document.getElementById("student-id").value.trim() || "STU-2026-104";
      portalState.loggedInUser = sid;
      navigate("dashboard");
    });
  }

  function renderDashboard() {
    if (!portalState.loggedInUser) portalState.loggedInUser = "STU-2026-104";
    viewport.innerHTML = `
      ${renderHeader(false)}
      <main class="uni-content">
        <h2>Student Services Dashboard</h2>
        <div class="uni-grid">
          <div class="uni-card">
            <h3>Course Registration</h3>
            <p>Select Fall semester core and elective courses (max 18 credits).</p>
            <button class="uni-btn" type="button" id="go-course-reg">Open Course Registration</button>
          </div>
          <div class="uni-card">
            <h3>Examination Application</h3>
            <p>Apply for end-semester theory and practical examinations.</p>
            <button class="uni-btn" type="button" id="go-exam-form">Open Examination Form</button>
          </div>
          <div class="uni-card">
            <h3>Scholarship Portal</h3>
            <p>Submit merit or need-based financial aid applications.</p>
            <button class="uni-btn" type="button" id="go-scholarship">Open Scholarship Application</button>
          </div>
          <div class="uni-card">
            <h3>Fee Payment</h3>
            <p>Pay semester tuition, lab, or examination fees securely.</p>
            <button class="uni-btn" type="button" id="go-fee-pay">Open Fee Payment</button>
          </div>
        </div>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("go-course-reg").addEventListener("click", () => navigate("course_registration"));
    document.getElementById("go-exam-form").addEventListener("click", () => navigate("exam_form"));
    document.getElementById("go-scholarship").addEventListener("click", () => navigate("scholarship"));
    document.getElementById("go-fee-pay").addEventListener("click", () => navigate("fee_payment"));
  }

  function renderCourseRegistration() {
    viewport.innerHTML = `
      ${renderHeader(false)}
      <main class="uni-content">
        <h2>Fall 2026 Course Registration</h2>
        ${portalState.errorMsg ? `<div class="portal-alert" role="alert">${portalState.errorMsg}</div>` : ""}
        <form id="course-form" class="uni-form">
          <div class="uni-field">
            <label for="reg-term">Academic Term</label>
            <select id="reg-term" name="term">
              <option value="Fall 2026">Fall 2026</option>
              <option value="Spring 2027">Spring 2027</option>
            </select>
          </div>
          <div class="uni-field">
            <label for="advisor-code">Faculty Advisor Approval Code</label>
            <input id="advisor-code" name="advisor_code" type="text" placeholder="e.g. ADV-774" />
          </div>
          <div class="uni-field">
            <label>Select Courses</label>
            <label class="course-row"><input type="checkbox" name="course" value="CS301" checked /> CS301 — Algorithms &amp; Complexity (4 credits)</label>
            <label class="course-row"><input type="checkbox" name="course" value="CS320" /> CS320 — Applied AI Systems (4 credits)</label>
            <label class="course-row"><input type="checkbox" name="course" value="MATH210" /> MATH210 — Linear Algebra (3 credits)</label>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="uni-btn" type="submit">Submit Registration</button>
            <button class="uni-btn uni-btn-secondary" type="button" id="back-dash">Back to Dashboard</button>
          </div>
        </form>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("back-dash").addEventListener("click", () => navigate("dashboard"));
    document.getElementById("course-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const checked = document.querySelectorAll('input[name="course"]:checked');
      if (checked.length === 0) {
        portalState.errorMsg = "Please select at least one course before submitting registration.";
        render();
        return;
      }
      portalState.lastCompletedTitle = "Course Registration";
      navigate("confirmation");
    });
  }

  function renderExamForm() {
    viewport.innerHTML = `
      ${renderHeader(false)}
      <main class="uni-content">
        <h2>Examination Application Form</h2>
        <div class="saa-deadline-notice">Exam Registration Deadline: 2026-12-18</div>
        <form id="exam-form" class="uni-form">
          <div class="uni-field">
            <label for="exam-center">Preferred Exam Center</label>
            <select id="exam-center">
              <option value="Main Campus Hall A">Main Campus Hall A</option>
              <option value="Engineering Block B">Engineering Block B</option>
            </select>
          </div>
          <div class="uni-field">
            <label for="exam-subjects">Registered Subject Codes</label>
            <input id="exam-subjects" type="text" placeholder="e.g. CS301, CS320, MATH210" />
          </div>
          <button class="uni-btn" type="submit">Submit Exam Application</button>
        </form>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("exam-form").addEventListener("submit", (e) => {
      e.preventDefault();
      portalState.lastCompletedTitle = "Examination Application";
      navigate("confirmation");
    });
  }

  function renderScholarship() {
    viewport.innerHTML = `
      ${renderHeader(false)}
      <main class="uni-content">
        <h2>Merit &amp; Need Scholarship Application</h2>
        <form id="scholarship-form" class="uni-form">
          <div class="uni-field">
            <label for="sch-gpa">Current Cumulative GPA</label>
            <input id="sch-gpa" type="number" step="0.01" placeholder="e.g. 3.85" />
          </div>
          <div class="uni-field">
            <label for="sch-statement">Statement of Purpose</label>
            <textarea id="sch-statement" rows="3" placeholder="Briefly describe your academic goals..."></textarea>
          </div>
          <button class="uni-btn" type="submit">Submit Application</button>
        </form>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("scholarship-form").addEventListener("submit", (e) => {
      e.preventDefault();
      portalState.lastCompletedTitle = "Merit Scholarship Application";
      navigate("confirmation");
    });
  }

  function renderFeePayment() {
    viewport.innerHTML = `
      ${renderHeader(false)}
      <main class="uni-content">
        <h2>Tuition &amp; Semester Fee Payment</h2>
        <form id="fee-form" class="uni-form">
          <div class="uni-field">
            <label for="fee-type">Fee Category</label>
            <select id="fee-type">
              <option value="tuition">Semester Tuition Fee ($1,450)</option>
              <option value="exam">Examination Fee ($75)</option>
            </select>
          </div>
          <div class="uni-field">
            <label for="card-number">Card Number (Redacted by Assistant)</label>
            <input id="card-number" name="cc-number" autocomplete="cc-number" type="text" placeholder="4111 •••• •••• 1111" />
          </div>
          <div class="uni-field">
            <label for="card-cvv">CVV Security Code (Redacted by Assistant)</label>
            <input id="card-cvv" name="cc-csc" autocomplete="cc-csc" type="password" placeholder="•••" />
          </div>
          <button class="uni-btn" type="submit">Confirm Payment</button>
        </form>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("fee-form").addEventListener("submit", (e) => {
      e.preventDefault();
      portalState.lastCompletedTitle = "Semester Fee Payment";
      navigate("confirmation");
    });
  }

  function renderConfirmation() {
    viewport.innerHTML = `
      ${renderHeader(false)}
      <main class="uni-content">
        <div class="portal-success">
          <h2 style="margin-top:0;">Submission Confirmed Successfully</h2>
          <p>Your <strong>${portalState.lastCompletedTitle || "Application"}</strong> has been submitted on Agnes University Portal.</p>
          <p>Tip: Click <strong>Save Completed Activity</strong> in the Smart Application Assistant panel to record this workflow and schedule next year's reminder.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="uni-btn" type="button" id="return-dash">Return to Dashboard</button>
          <button class="uni-btn uni-btn-secondary" type="button" id="conf-view-history">View History Tab</button>
          <button class="uni-btn uni-btn-secondary" type="button" id="conf-view-reminders">View Reminders Tab</button>
        </div>
      </main>
    `;
    bindHeaderEvents();
    document.getElementById("return-dash").addEventListener("click", () => navigate("dashboard"));
    document.getElementById("conf-view-history").addEventListener("click", () => switchAssistantTab("history"));
    document.getElementById("conf-view-reminders").addEventListener("click", () => switchAssistantTab("reminders"));
  }

  function render() {
    const fn = VIEWS[portalState.view] || renderHome;
    fn();
  }

  // --- Google Meet-style Screen Share Viewing Window ---
  async function startScreenShare() {
    shareErrorMsg.classList.add("hidden");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      shareErrorMsg.textContent =
        "Screen sharing (getDisplayMedia) is not supported in this browser context. Use Chrome/Edge over localhost or HTTPS.";
      shareErrorMsg.classList.remove("hidden");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "always" },
        audio: false,
      });
      stopScreenShare(false);

      portalState.mediaStream = stream;
      const [track] = stream.getVideoTracks();
      portalState.streamLabel = (track && track.label) || "Shared Screen";

      screenVideo.srcObject = stream;
      screenVideo.classList.remove("hidden");
      meetEmptyState.classList.add("hidden");
      meetLiveBadge.classList.remove("hidden");
      btnSwitchShare.classList.remove("hidden");
      btnStopShare.classList.remove("hidden");
      btnAnalyzeFrame.disabled = false;
      toggleAutoguide.disabled = false;

      const settings = track ? track.getSettings() : {};
      const dims = settings.width && settings.height ? ` (${settings.width}x${settings.height})` : "";
      meetStreamLabel.textContent = `Live: ${portalState.streamLabel}${dims}`;

      if (track) {
        track.addEventListener("ended", () => stopScreenShare(true));
      }

      // Trigger first screen analysis automatically once video metadata is ready
      screenVideo.onloadedmetadata = () => {
        setTimeout(() => triggerAssistantAnalyze(), 350);
      };
    } catch (err) {
      if (err && err.name !== "AbortError" && err.name !== "NotAllowedError") {
        shareErrorMsg.textContent = `Could not start screen share: ${err.message}`;
        shareErrorMsg.classList.remove("hidden");
      }
    }
  }

  function stopScreenShare(notifySidePanel = true) {
    if (portalState.autoguideTimer) {
      clearInterval(portalState.autoguideTimer);
      portalState.autoguideTimer = null;
    }
    toggleAutoguide.checked = false;
    toggleAutoguide.disabled = true;
    btnAnalyzeFrame.disabled = true;

    if (portalState.mediaStream) {
      portalState.mediaStream.getTracks().forEach((t) => t.stop());
      portalState.mediaStream = null;
    }
    portalState.streamLabel = "";
    screenVideo.srcObject = null;
    screenVideo.classList.add("hidden");
    meetLiveBadge.classList.add("hidden");
    btnSwitchShare.classList.add("hidden");
    btnStopShare.classList.add("hidden");
    meetEmptyState.classList.remove("hidden");

    if (notifySidePanel && assistantFrame && assistantFrame.contentWindow) {
      assistantFrame.contentWindow.postMessage({ type: "SAA_SCREEN_SHARE_STOPPED" }, "*");
    }
  }

  function captureSharedFrameBase64() {
    if (!portalState.mediaStream || screenVideo.readyState < 2 || !screenVideo.videoWidth) {
      return null;
    }
    const maxW = 1280;
    const scale = Math.min(1, maxW / screenVideo.videoWidth);
    const w = Math.max(1, Math.round(screenVideo.videoWidth * scale));
    const h = Math.max(1, Math.round(screenVideo.videoHeight * scale));
    screenCanvas.width = w;
    screenCanvas.height = h;
    const ctx = screenCanvas.getContext("2d");
    ctx.drawImage(screenVideo, 0, 0, w, h);
    return screenCanvas.toDataURL("image/jpeg", 0.78);
  }

  function triggerAssistantAnalyze() {
    if (assistantFrame && assistantFrame.contentWindow) {
      assistantFrame.contentWindow.postMessage({ type: "SAA_TRIGGER_ANALYZE" }, "*");
    }
  }

  btnStartShare.addEventListener("click", startScreenShare);
  btnSwitchShare.addEventListener("click", startScreenShare);
  btnStopShare.addEventListener("click", () => stopScreenShare(true));
  btnAnalyzeFrame.addEventListener("click", triggerAssistantAnalyze);

  toggleAutoguide.addEventListener("change", () => {
    if (portalState.autoguideTimer) {
      clearInterval(portalState.autoguideTimer);
      portalState.autoguideTimer = null;
    }
    if (toggleAutoguide.checked && portalState.mediaStream) {
      triggerAssistantAnalyze();
      portalState.autoguideTimer = setInterval(() => {
        if (portalState.mode === "screen_share" && portalState.mediaStream) {
          triggerAssistantAnalyze();
        }
      }, 4000);
    }
  });

  // Bridge for embedded Side Panel iframe
  window.addEventListener("message", (ev) => {
    if (!ev.data || !ev.data.type) return;
    if (ev.data.type === "SAA_DEMO_EXTRACT") {
      if (portalState.mode === "screen_share") {
        const frameB64 = captureSharedFrameBase64();
        if (!frameB64) {
          assistantFrame.contentWindow.postMessage(
            {
              type: "SAA_DEMO_SNAPSHOT",
              reqId: ev.data.reqId,
              payload: {
                ok: false,
                error:
                  "No live screen is shared yet. Click '2. Share Screen (Select UUCMS Tab)' in the Viewing Window first.",
              },
            },
            "*"
          );
          return;
        }
        assistantFrame.contentWindow.postMessage(
          {
            type: "SAA_DEMO_SNAPSHOT",
            reqId: ev.data.reqId,
            payload: {
              ok: true,
              source: "screen_share",
              url: "https://uucms.karnataka.gov.in/Login/Index_Eng",
              page_title: portalState.streamLabel || "UUCMS Portal (Live Screen Share)",
              dom_elements: [],
              screenshot_base64: frameB64,
              user_note: screenUserNote ? screenUserNote.value.trim() : "",
            },
          },
          "*"
        );
        return;
      }

      const elements = window.SAADomExtractor.extractSanitizedDom(viewport);
      assistantFrame.contentWindow.postMessage(
        {
          type: "SAA_DEMO_SNAPSHOT",
          reqId: ev.data.reqId,
          payload: {
            ok: true,
            source: "dom",
            url: `${window.location.origin}/portal/${portalState.view}`,
            page_title: `Agnes University — ${portalState.view.replace(/_/g, " ")}`,
            dom_elements: elements,
            screenshot_base64: null,
            user_note: "",
          },
        },
        "*"
      );
    } else if (ev.data.type === "SAA_DEMO_START_SHARE") {
      setMode("screen_share");
      startScreenShare();
    } else if (ev.data.type === "SAA_DEMO_HIGHLIGHT") {
      window.SAADomExtractor.highlightElementById(ev.data.el_id, ev.data.label);
    } else if (ev.data.type === "SAA_DEMO_CLEAR_HIGHLIGHT") {
      window.SAADomExtractor.clearHighlight();
    }
  });

  render();
})();
