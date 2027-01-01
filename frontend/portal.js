(function () {
  "use strict";

  const API_BASE = window.SAA_API_BASE || `${window.location.protocol}//${window.location.hostname || "127.0.0.1"}:8000`;

  const viewport = document.getElementById("portal-viewport");
  const screenShareStage = document.getElementById("screen-share-stage");
  const recordingBar = document.getElementById("recording-bar");
  const recTimerText = document.getElementById("rec-timer-text");
  const recStatusText = document.getElementById("rec-status-text");
  const recStopMini = document.getElementById("rec-stop-mini");
  const recAnalyzeNow = document.getElementById("rec-analyze-now");
  const recAutoguideChk = document.getElementById("rec-autoguide-chk");

  const recordingBackdrop = document.getElementById("recording-backdrop");
  const topShareBtn = document.getElementById("top-share-btn");
  const topShareLabel = document.getElementById("top-share-label");
  const topAvatarBtn = document.getElementById("top-avatar-btn");
  const logoHomeBtn = document.getElementById("logo-home-btn");
  const sidebarNotifBadge = document.getElementById("sidebar-notif-badge");

  const screenVideo = document.getElementById("screen-video");
  const screenCanvas = document.getElementById("screen-capture-canvas");
  const meetEmptyState = document.getElementById("meet-empty-state");
  const shareErrorMsg = document.getElementById("share-error-msg");
  const btnStartShare = document.getElementById("btn-start-share");
  const btnSwitchShare = document.getElementById("btn-switch-share");
  const btnBackPortal = document.getElementById("btn-back-portal");
  const screenUserNote = document.getElementById("screen-user-note");

  const captionBanner = document.getElementById("caption-banner");
  const captionText = document.getElementById("caption-text");
  const captionClose = document.getElementById("caption-close");

  const assistantBody = document.getElementById("assistant-body");
  const assistantChatForm = document.getElementById("assistant-chat-form");
  const assistantChatInput = document.getElementById("assistant-chat-input");
  const footerDefault = document.getElementById("footer-default");
  const footerListening = document.getElementById("footer-listening");
  const micBtn = document.getElementById("mic-btn");
  const kbdToggleBtn = document.getElementById("kbd-toggle-btn");
  const kbdToggleBtn2 = document.getElementById("kbd-toggle-btn-2");
  const speakerToggleBtn = document.getElementById("speaker-toggle-btn");
  const stopListenBtn = document.getElementById("stop-listen-btn");
  const hdrAnalyzeBtn = document.getElementById("hdr-analyze-btn");

  const completionModal = document.getElementById("completion-modal");
  const modalGotItBtn = document.getElementById("modal-got-it-btn");

  const state = {
    view: "home",
    examTab: "upcoming",
    updatesTab: "updates",
    mode: "portal", // "portal" | "screen_share"
    userName: "Heena",
    userEmail: "heena@uucms.edu",
    loggedInUser: "UUCMS-2026-104",
    permissionGranted: true,
    sessionId: null,
    assistantMode: "welcome", // "welcome" | "listening" | "updates" | "chat" | "complete"
    chatHistory: [],
    currentInstruction: "Now, click on the 'Exams' tab at the top.",
    currentTargetLabel: "Exams",
    lastPreviewDataUrl: null,
    mediaStream: null,
    streamLabel: "",
    autoguideTimer: null,
    recSeconds: 0,
    recInterval: null,
    speakAloud: false,
    recognition: null,
    errorMsg: "",
    lastCompletedTitle: "",
    reminders: [],
    activities: [],
  };

  const UPDATES_DATA = [
    {
      id: "upd-1",
      kind: "updates",
      badgeType: "new",
      badgeText: "New",
      title: "UUCMS Portal Updates – December 2026",
      desc: "Check the latest features and improvements in UUCMS.",
      time: "2h ago",
      targetView: "services",
    },
    {
      id: "upd-2",
      kind: "updates",
      badgeType: "announce",
      badgeText: "📢",
      title: "Winter Semester Timetable Released",
      desc: "View your timetable in the Exams section.",
      time: "1d ago",
      targetView: "exams",
    },
    {
      id: "upd-3",
      kind: "updates",
      badgeType: "info",
      badgeText: "i",
      title: "Library Timings for Examination Period",
      desc: "Library will be open from 8 AM to 8 PM.",
      time: "2d ago",
      targetView: "notifications",
    },
    {
      id: "ann-1",
      kind: "announcements",
      badgeType: "announce",
      badgeText: "📢",
      title: "UUCMS Maintenance Scheduled (5th Dec, 2 AM – 4 AM)",
      desc: "Portal services and fee gateways will briefly restart during maintenance.",
      time: "2h ago",
      targetView: "services",
    },
    {
      id: "ann-2",
      kind: "announcements",
      badgeType: "new",
      badgeText: "New",
      title: "New Feature: Online Exam Fee Payment & Status Sync",
      desc: "Verify pending fee transactions in Exam Menu before retrying payment.",
      time: "1d ago",
      targetView: "services",
    },
  ];

  const UPCOMING_EXAMS = [
    { name: "Semester End Examination", date: "10 Dec, 2026", iso: "2026-12-10" },
    { name: "Supplementary Examination", date: "18 Dec, 2026", iso: "2026-12-18" },
    { name: "Internal Assessment", date: "22 Dec, 2026", iso: "2026-12-22" },
  ];

  const PAST_EXAMS = [
    { name: "Odd Semester Theory Exam", date: "14 May, 2026", status: "Completed • Grade A" },
    { name: "Practical & Viva Assessment", date: "02 May, 2026", status: "Completed • Grade A+" },
  ];

  // --- SVG Illustrations matching the reference design ---
  function heroBooksSvg() {
    return `
      <svg viewBox="0 0 180 120" width="165" height="110" fill="none" aria-hidden="true">
        <ellipse cx="95" cy="106" rx="68" ry="9" fill="#c8daf9"/>
        <rect x="46" y="79" width="98" height="20" rx="5" fill="#2b579a"/>
        <rect x="52" y="83" width="84" height="12" rx="3" fill="#eff6ff"/>
        <rect x="54" y="61" width="82" height="18" rx="5" fill="#f59e0b"/>
        <rect x="60" y="65" width="70" height="10" rx="3" fill="#fef3c7"/>
        <path d="M95 16L146 37L95 58L44 37L95 16Z" fill="#1e3a8a"/>
        <path d="M64 46V60C64 65 78 70 95 70C112 70 126 65 126 60V46L95 58L64 46Z" fill="#234785"/>
        <path d="M138 40V60" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/>
        <circle cx="138" cy="62" r="4" fill="#f59e0b"/>
      </svg>
    `;
  }

  function wavingRobotSvg() {
    return `
      <svg viewBox="0 0 140 145" width="128" height="132" fill="none" aria-hidden="true">
        <ellipse cx="70" cy="134" rx="34" ry="7" fill="#dbe6fb"/>
        <path d="M36 74C22 68 18 52 24 44" stroke="#93b4f5" stroke-width="9" stroke-linecap="round"/>
        <circle cx="24" cy="43" r="6" fill="#2563eb"/>
        <path d="M104 76C116 82 118 96 108 102" stroke="#93b4f5" stroke-width="9" stroke-linecap="round"/>
        <rect x="44" y="68" width="52" height="48" rx="18" fill="#eef4ff" stroke="#9ab8f5" stroke-width="2"/>
        <circle cx="70" cy="92" r="10" fill="#bfdbfe"/>
        <path d="M66 92L70 95L75 89" stroke="#1e3a8a" stroke-width="2.5" stroke-linecap="round"/>
        <rect x="36" y="20" width="68" height="48" rx="20" fill="#ffffff" stroke="#8aaef5" stroke-width="2.5"/>
        <line x1="70" y1="8" x2="70" y2="20" stroke="#3b82f6" stroke-width="3"/>
        <circle cx="70" cy="7" r="4.5" fill="#2563eb"/>
        <rect x="46" y="31" width="48" height="26" rx="12" fill="#172b54"/>
        <circle cx="59" cy="44" r="4.5" fill="#60a5fa"/>
        <circle cx="81" cy="44" r="4.5" fill="#60a5fa"/>
        <path d="M64 51Q70 55 76 51" stroke="#93c5fd" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `;
  }

  // --- Navigation & Mode Switching ---
  function setMode(mode) {
    state.mode = mode;
    const isScreen = mode === "screen_share";
    viewport.classList.toggle("hidden", isScreen);
    screenShareStage.classList.toggle("hidden", !isScreen);
    topShareBtn.classList.toggle("live", isScreen || Boolean(state.mediaStream));
    topShareLabel.textContent = state.mediaStream
      ? "Sharing UUCMS"
      : isScreen
        ? "Back to Portal"
        : "Live Screen View";
    if (isScreen) {
      startRecordingTimer("Live Screen View");
    } else if (state.assistantMode !== "listening") {
      stopRecordingTimer();
    }
  }

  function navigate(view) {
    state.view = view;
    state.errorMsg = "";
    setMode("portal");
    if (recordingBackdrop) recordingBackdrop.classList.add("hidden");
    if (window.SAADomExtractor) window.SAADomExtractor.clearHighlight();
    syncActiveNav();
    renderPortalView();
  }

  function syncActiveNav() {
    document.querySelectorAll(".top-nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === state.view);
    });
    document.querySelectorAll(".side-btn").forEach((b) => {
      const match =
        b.dataset.view === state.view ||
        (state.view === "notifications" && b.dataset.view === "notifications");
      b.classList.toggle("active", Boolean(match));
    });
  }

  // Bind navigation
  logoHomeBtn.addEventListener("click", () => navigate("home"));
  topAvatarBtn.addEventListener("click", () => navigate("profile"));
  topShareBtn.addEventListener("click", () => {
    if (state.mode === "screen_share") {
      setMode("portal");
    } else {
      setMode("screen_share");
    }
  });
  btnBackPortal.addEventListener("click", () => setMode("portal"));

  document.querySelectorAll(".top-nav-btn, .side-btn[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.view));
  });

  // --- Portal Views ---
  function renderPortalView() {
    const map = {
      home: renderHome,
      exams: renderExams,
      academics: renderAcademics,
      services: renderServices,
      results: renderResults,
      profile: renderProfile,
      notifications: renderNotifications,
      announcements: () => renderUpdatesAndAnnouncements("announcements"),
      updates: () => renderUpdatesAndAnnouncements("updates"),
      settings: renderSettings,
      history: renderHistory,
      login: renderLogin,
    };
    const fn = map[state.view] || renderHome;
    fn();
  }

  function renderHome() {
    const firstName = (state.userName || "Heena").split(" ")[0];
    viewport.innerHTML = `
      <section class="hero-card">
        <svg class="hero-clouds" viewBox="0 0 800 60" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0,45 Q110,12 240,36 T490,32 T720,38 L800,30 L800,60 L0,60 Z" fill="rgba(255,255,255,0.52)"/>
          <path d="M0,52 Q160,26 320,44 T640,40 L800,48 L800,60 L0,60 Z" fill="rgba(255,255,255,0.75)"/>
        </svg>
        <div class="hero-text">
          <h1>Hello, ${escapeHtml(firstName)}!</h1>
          <p>Your UUCMS journey, made easier ✨</p>
        </div>
        <div class="hero-art">${heroBooksSvg()}</div>
      </section>

      <section class="quick-grid">
        <button type="button" class="quick-card tint-blue" id="qc-exams">
          <span class="quick-card-ico" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="28" height="28" fill="none">
              <rect x="4" y="5" width="20" height="19" rx="4" fill="#dbeafe" stroke="#2563eb" stroke-width="1.8"/>
              <path d="M4 10.5h20" stroke="#2563eb" stroke-width="1.8"/>
              <path d="M9.5 3.5v3M18.5 3.5v3" stroke="#2563eb" stroke-width="1.8" stroke-linecap="round"/>
              <rect x="8.5" y="14" width="4" height="3.5" rx="0.8" fill="#2563eb"/>
              <rect x="15" y="14" width="4.5" height="1.8" rx="0.6" fill="#60a5fa"/>
              <rect x="15" y="17.5" width="4.5" height="1.8" rx="0.6" fill="#60a5fa"/>
            </svg>
          </span>
          <span class="quick-card-label">View Exams</span>
          <span class="quick-card-chevron">›</span>
        </button>
        <button type="button" class="quick-card tint-gold" id="qc-results">
          <span class="quick-card-ico" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="28" height="28" fill="none">
              <path d="M9 5h10v6a5 5 0 0 1-10 0V5z" fill="#fbbf24" stroke="#d97706" stroke-width="1.6"/>
              <path d="M9 7H6a2 2 0 0 0 0 4h3M19 7h3a2 2 0 0 1 0 4h-3" stroke="#d97706" stroke-width="1.6"/>
              <path d="M14 16v4M10 22h8" stroke="#d97706" stroke-width="1.8" stroke-linecap="round"/>
            </svg>
          </span>
          <span class="quick-card-label">Check Results</span>
          <span class="quick-card-chevron">›</span>
        </button>
        <button type="button" class="quick-card tint-indigo" id="qc-services">
          <span class="quick-card-ico" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="28" height="28" fill="none">
              <circle cx="14" cy="10" r="3.6" fill="#2563eb"/>
              <circle cx="7.5" cy="12" r="2.6" fill="#60a5fa"/>
              <circle cx="20.5" cy="12" r="2.6" fill="#60a5fa"/>
              <path d="M8 21c0-3 2.7-5 6-5s6 2 6 5" fill="#2563eb"/>
              <path d="M3.5 21c0-2.1 1.7-3.6 4-3.6M24.5 21c0-2.1-1.7-3.6-4-3.6" stroke="#60a5fa" stroke-width="2" stroke-linecap="round"/>
            </svg>
          </span>
          <span class="quick-card-label">Student<br/>Services</span>
          <span class="quick-card-chevron">›</span>
        </button>
        <button type="button" class="quick-card tint-slate" id="qc-profile">
          <span class="quick-card-ico" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="28" height="28" fill="none">
              <rect x="4" y="4" width="20" height="20" rx="5" fill="#e0ecff" stroke="#3b82f6" stroke-width="1.6"/>
              <circle cx="14" cy="11.5" r="3.2" fill="#2563eb"/>
              <path d="M8.5 20.5c.8-2.6 2.8-4 5.5-4s4.7 1.4 5.5 4" fill="#2563eb"/>
            </svg>
          </span>
          <span class="quick-card-label">Profile</span>
          <span class="quick-card-chevron">›</span>
        </button>
      </section>

      <section class="section-card">
        <div class="section-head">
          <h2>
            <svg viewBox="0 0 20 20" width="18" height="18" fill="#2563eb" aria-hidden="true"><path d="M16.5 4.2L6.5 8H4a2 2 0 0 0-2 2v1a2 2 0 0 0 2 2h.6l1.1 3.6A1 1 0 0 0 6.7 17H8a1 1 0 0 0 .9-1.4L7.7 13l8.8 3.3a1 1 0 0 0 1.4-.9V5.1a1 1 0 0 0-1.4-.9z"/></svg>
            Latest Updates
          </h2>
          <button type="button" class="link-btn" id="home-view-all">View all →</button>
        </div>
        <div class="update-row" data-jump="announcements">
          <span class="update-dot-line"><span class="blue-dot"></span>UUCMS maintenance scheduled on 5th Dec, 2026 (2 AM – 4 AM).</span>
          <span class="time-muted">2h ago</span>
        </div>
        <div class="update-row" data-jump="services">
          <span class="update-dot-line"><span class="blue-dot"></span>New feature: Online Fee Payment now available.</span>
          <span class="time-muted">1d ago</span>
        </div>
      </section>
    `;
    document.getElementById("qc-exams").addEventListener("click", () => navigate("exams"));
    document.getElementById("qc-results").addEventListener("click", () => navigate("results"));
    document.getElementById("qc-services").addEventListener("click", () => navigate("services"));
    document.getElementById("qc-profile").addEventListener("click", () => navigate("profile"));
    document.getElementById("home-view-all").addEventListener("click", () => openUpdatesWithAssistant());
    viewport.querySelectorAll("[data-jump]").forEach((row) => {
      row.addEventListener("click", () => navigate(row.dataset.jump));
    });
  }

  function renderExams() {
    const isUpcoming = state.examTab === "upcoming";
    viewport.innerHTML = `
      <div class="page-title-row">
        <span style="font-size:22px;">📄</span>
        <h1>Exams</h1>
      </div>

      <section class="section-card">
        <div class="sub-tabs">
          <button type="button" class="sub-tab ${isUpcoming ? "active" : ""}" id="tab-upcoming-exams">Upcoming Exams</button>
          <button type="button" class="sub-tab ${!isUpcoming ? "active" : ""}" id="tab-past-exams">Past Exams</button>
        </div>

        ${
          isUpcoming
            ? `
          <table class="clean-table">
            <thead>
              <tr>
                <th>Exam Name</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${UPCOMING_EXAMS.map(
                (ex, idx) => `
                <tr>
                  <td><strong>${escapeHtml(ex.name)}</strong></td>
                  <td>${escapeHtml(ex.date)}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn-primary-sm" data-apply-exam="${idx}">Apply / Pay Fee</button>
                    <button type="button" class="btn-secondary-sm" data-remind-exam="${idx}">+ Remind</button>
                  </td>
                </tr>`
              ).join("")}
            </tbody>
          </table>`
            : `
          <table class="clean-table">
            <thead>
              <tr>
                <th>Exam Name</th>
                <th>Date</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              ${PAST_EXAMS.map(
                (ex) => `
                <tr>
                  <td><strong>${escapeHtml(ex.name)}</strong></td>
                  <td>${escapeHtml(ex.date)}</td>
                  <td>${escapeHtml(ex.status)}</td>
                </tr>`
              ).join("")}
            </tbody>
          </table>`
        }
      </section>
    `;
    document.getElementById("tab-upcoming-exams").addEventListener("click", () => {
      state.examTab = "upcoming";
      renderExams();
    });
    document.getElementById("tab-past-exams").addEventListener("click", () => {
      state.examTab = "past";
      renderExams();
    });
    viewport.querySelectorAll("[data-apply-exam]").forEach((btn) => {
      btn.addEventListener("click", () => navigate("services"));
    });
    viewport.querySelectorAll("[data-remind-exam]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ex = UPCOMING_EXAMS[Number(btn.dataset.remindExam)];
        btn.disabled = true;
        btn.textContent = "Saving...";
        await createReminder(ex.name, ex.iso, "semester");
        btn.textContent = "Added";
      });
    });
  }

  function renderUpdatesAndAnnouncements(forceKind) {
    if (forceKind) state.updatesTab = forceKind;
    const isUpdates = state.updatesTab === "updates";
    const items = UPDATES_DATA.filter((u) => u.kind === state.updatesTab);

    viewport.innerHTML = `
      <div class="page-title-row">
        <h1>Updates &amp; Announcements</h1>
      </div>

      <div class="pill-tabs">
        <button type="button" class="pill-tab ${isUpdates ? "active" : ""}" id="pill-updates">Updates</button>
        <button type="button" class="pill-tab ${!isUpdates ? "active" : ""}" id="pill-announcements">Announcements</button>
      </div>

      <div class="feed-list">
        ${items
          .map(
            (item) => `
          <div class="feed-card" data-view-target="${item.targetView}">
            <span class="feed-badge ${item.badgeType}">${escapeHtml(item.badgeText)}</span>
            <div class="feed-main">
              <div class="feed-main-top">
                <h4>${escapeHtml(item.title)}</h4>
                <span class="time-muted">${escapeHtml(item.time)}</span>
              </div>
              <p>${escapeHtml(item.desc)}</p>
            </div>
          </div>`
          )
          .join("")}
      </div>
    `;

    document.getElementById("pill-updates").addEventListener("click", () => {
      state.updatesTab = "updates";
      renderUpdatesAndAnnouncements("updates");
    });
    document.getElementById("pill-announcements").addEventListener("click", () => {
      state.updatesTab = "announcements";
      renderUpdatesAndAnnouncements("announcements");
    });
    viewport.querySelectorAll(".feed-card").forEach((card) => {
      card.addEventListener("click", () => navigate(card.dataset.viewTarget));
    });
  }

  function renderAcademics() {
    viewport.innerHTML = `
      <div class="page-title-row">
        <span style="font-size:22px;">🎓</span>
        <h1>Academics — Course Registration (NEP / SEP)</h1>
      </div>
      <section class="section-card">
        ${state.errorMsg ? `<div class="portal-alert" role="alert">${escapeHtml(state.errorMsg)}</div>` : ""}
        <form id="uucms-course-form" class="form-stack">
          <div class="field-group">
            <label for="acad-scheme">Academic Scheme</label>
            <select id="acad-scheme">
              <option value="NEP">NEP (National Education Policy)</option>
              <option value="SEP">SEP (State Education Policy)</option>
              <option value="CBCS">CBCS</option>
            </select>
          </div>
          <div class="field-group">
            <label for="acad-sem">Term / Semester</label>
            <select id="acad-sem">
              <option value="Semester V">Semester V (2026–2027)</option>
              <option value="Semester III">Semester III (2026–2027)</option>
            </select>
          </div>
          <div class="field-group">
            <label>Select Core &amp; Elective Subjects</label>
            <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" name="subj" value="CS501" checked /> CS501 — Artificial Intelligence (Core)</label>
            <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" name="subj" value="CS502" checked /> CS502 — Cloud Computing (Core)</label>
            <label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" name="subj" value="OE510" /> OE510 — Digital Governance (Open Elective)</label>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="btn-primary-sm">Save &amp; Submit for Approval</button>
            <button type="button" class="btn-secondary-sm" id="acad-guide-btn">Ask Assistant About Courses</button>
          </div>
        </form>
      </section>
    `;
    document.getElementById("acad-guide-btn").addEventListener("click", () => {
      askAssistant("How do I complete UUCMS course registration?");
    });
    document.getElementById("uucms-course-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const checked = document.querySelectorAll('input[name="subj"]:checked');
      if (checked.length === 0) {
        state.errorMsg = "Please select at least one subject before submitting.";
        renderAcademics();
        return;
      }
      await completeWorkflowAndCelebrate(
        "UUCMS Course Registration (NEP/SEP)",
        "Submitted selected core and open elective subjects on UUCMS."
      );
    });
  }

  function renderServices() {
    viewport.innerHTML = `
      <div class="page-title-row">
        <span style="font-size:22px;">👥</span>
        <h1>Student Services — Fee Payment, Pending Status &amp; Live UUCMS</h1>
      </div>

      <section class="section-card">
        <div class="section-head">
          <h3>Online Examination Fee Payment</h3>
          <button type="button" class="link-btn" id="svc-open-live">Share Live uucms.karnataka.gov.in ↗</button>
        </div>
        <form id="uucms-fee-form" class="form-stack">
          <div class="field-group">
            <label for="svc-fee-cat">Fee Type</label>
            <select id="svc-fee-cat">
              <option value="exam">Semester End Examination Fee (₹1,250)</option>
              <option value="supp">Supplementary Exam Fee (₹650)</option>
              <option value="reval">Revaluation / Photocopy Fee (₹500)</option>
            </select>
          </div>
          <div class="field-group">
            <label for="svc-usn">UUCMS Registration Number / USN</label>
            <input id="svc-usn" type="text" value="${escapeHtml(state.loggedInUser)}" required />
          </div>
          <div class="field-group">
            <label for="svc-card">UPI / Card Reference (Redacted by Privacy Guard)</label>
            <input id="svc-card" name="cc-number" autocomplete="cc-number" type="text" placeholder="Enter card or UPI privately" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="btn-primary-sm">Proceed to Pay</button>
            <button type="button" class="btn-secondary-sm" id="svc-check-pending">Check Pending Payment Status</button>
          </div>
        </form>
      </section>

      <section class="section-card">
        <div class="section-head">
          <h3>SSP Scholarship &amp; Hall Ticket</h3>
        </div>
        <p style="margin:0 0 10px;font-size:13.5px;color:#5a6987;">
          Your UUCMS ID (<strong>${escapeHtml(state.loggedInUser)}</strong>) links directly with Karnataka's State Scholarship Portal (SSP).
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn-secondary-sm" id="svc-ask-ssp">Guide: UUCMS &amp; SSP Scholarship Sync</button>
          <a href="https://uucms.karnataka.gov.in/Login/Index_Eng" target="_blank" rel="noopener noreferrer" class="btn-primary-sm" style="text-decoration:none;">
            Open Official UUCMS Portal ↗
          </a>
        </div>
      </section>
    `;
    document.getElementById("svc-open-live").addEventListener("click", () => setMode("screen_share"));
    document.getElementById("svc-check-pending").addEventListener("click", () => {
      askAssistant("My UUCMS exam fee payment is pending, how do I check payment status?");
    });
    document.getElementById("svc-ask-ssp").addEventListener("click", () => {
      askAssistant("How does UUCMS connect to the Karnataka SSP scholarship portal?");
    });
    document.getElementById("uucms-fee-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      await completeWorkflowAndCelebrate(
        "UUCMS Exam Fee Payment",
        "Verified exam subjects and completed fee payment step."
      );
    });
  }

  function renderResults() {
    viewport.innerHTML = `
      <div class="page-title-row">
        <span style="font-size:22px;">🏆</span>
        <h1>Results &amp; Grade Cards</h1>
      </div>
      <section class="section-card">
        <table class="clean-table">
          <thead>
            <tr>
              <th>Semester</th>
              <th>SGPA</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Semester IV (2026)</strong></td>
              <td>9.15</td>
              <td>Pass • Declared</td>
              <td><button type="button" class="btn-primary-sm" id="res-guide-btn">Guide: Revaluation / Grade Card</button></td>
            </tr>
            <tr>
              <td><strong>Semester III (2025)</strong></td>
              <td>8.92</td>
              <td>Pass • Declared</td>
              <td><button type="button" class="btn-secondary-sm" id="res-done-btn">Mark Reviewed</button></td>
            </tr>
          </tbody>
        </table>
      </section>
    `;
    document.getElementById("res-guide-btn").addEventListener("click", () => {
      startGuidedInstruction(
        "Open Examination -> Results / Grade Card to download your scorecard or apply for revaluation.",
        "Results / Grade Card"
      );
    });
    document.getElementById("res-done-btn").addEventListener("click", () => showCompletionState());
  }

  function renderProfile() {
    viewport.innerHTML = `
      <div class="page-title-row">
        <span style="font-size:22px;">👤</span>
        <h1>Student Profile</h1>
      </div>
      <section class="section-card">
        <form id="profile-form" class="form-stack">
          <div class="field-group">
            <label for="prof-name">Student Display Name</label>
            <input id="prof-name" type="text" value="${escapeHtml(state.userName)}" required />
          </div>
          <div class="field-group">
            <label for="prof-email">University Email</label>
            <input id="prof-email" type="email" value="${escapeHtml(state.userEmail)}" required />
          </div>
          <div class="field-group">
            <label>UUCMS Registration Number</label>
            <input type="text" value="${escapeHtml(state.loggedInUser)}" readonly />
          </div>
          <button type="submit" class="btn-primary-sm" style="align-self:flex-start;">Save Profile</button>
        </form>
      </section>
    `;
    document.getElementById("profile-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const nameVal = document.getElementById("prof-name").value.trim() || "Heena";
      const emailVal = document.getElementById("prof-email").value.trim() || state.userEmail;
      const res = await fetch(`${API_BASE}/api/v1/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_name: nameVal, email: emailVal }),
      });
      if (res.ok) {
        state.userName = nameVal;
        state.userEmail = emailVal;
        topAvatarBtn.textContent = nameVal.charAt(0).toUpperCase();
        showCaption(`Profile updated for ${nameVal}.`);
        renderAssistantPanel();
      }
    });
  }

  function renderNotifications() {
    const items = state.reminders;
    viewport.innerHTML = `
      <div class="page-title-row">
        <span style="font-size:22px;">🔔</span>
        <h1>Notifications &amp; Smart Reminders</h1>
      </div>
      <section class="section-card">
        <form id="notif-add-form" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
          <input id="rem-title" type="text" placeholder="Add reminder (e.g. UUCMS Exam Form)" style="flex:2;min-width:180px;padding:8px 10px;border:1px solid #cbd8ef;border-radius:9px;" required />
          <input id="rem-date" type="date" style="padding:8px 10px;border:1px solid #cbd8ef;border-radius:9px;" required />
          <select id="rem-rec" style="padding:8px 10px;border:1px solid #cbd8ef;border-radius:9px;">
            <option value="none">One-time</option>
            <option value="semester">Every Semester</option>
            <option value="annual">Annual</option>
          </select>
          <button type="submit" class="btn-primary-sm">Schedule</button>
        </form>
        <div class="feed-list">
          ${
            items.length === 0
              ? `<p style="color:#5a6987;">No reminders scheduled.</p>`
              : items
                  .map(
                    (r) => `
                  <div class="feed-card" style="cursor:default;">
                    <span class="feed-badge ${r.status === "completed" ? "info" : "new"}">${r.status === "completed" ? "✓" : "⏰"}</span>
                    <div class="feed-main">
                      <h4>${escapeHtml(r.title)}</h4>
                      <p>Due: ${escapeHtml(r.due_at.slice(0, 10))} • ${escapeHtml(r.recurrence)} • ${escapeHtml(r.urgency || r.status)}</p>
                    </div>
                    ${
                      r.status !== "completed"
                        ? `<button type="button" class="btn-primary-sm" data-rem-done="${r.id}">Mark Done</button>`
                        : ""
                    }
                    <button type="button" class="btn-secondary-sm" data-rem-del="${r.id}">Delete</button>
                  </div>`
                  )
                  .join("")
          }
        </div>
      </section>
    `;
    document.getElementById("notif-add-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      await createReminder(
        document.getElementById("rem-title").value.trim(),
        document.getElementById("rem-date").value,
        document.getElementById("rem-rec").value
      );
      renderNotifications();
    });
    viewport.querySelectorAll("[data-rem-done]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await fetch(`${API_BASE}/api/v1/reminders/${btn.dataset.remDone}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "completed" }),
        });
        await loadReminders();
        renderNotifications();
      });
    });
    viewport.querySelectorAll("[data-rem-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await fetch(`${API_BASE}/api/v1/reminders/${btn.dataset.remDel}`, { method: "DELETE" });
        await loadReminders();
        renderNotifications();
      });
    });
  }

  function renderHistory() {
    viewport.innerHTML = `
      <div class="page-title-row">
        <span style="font-size:22px;">🕒</span>
        <h1>Previous Year Activity History</h1>
      </div>
      <div class="feed-list">
        ${
          state.activities.length === 0
            ? `<section class="section-card"><p>No completed workflows saved yet.</p></section>`
            : state.activities
                .map(
                  (a) => `
                <section class="section-card">
                  <div class="section-head">
                    <h3>${escapeHtml(a.title)}</h3>
                    <span class="time-muted">${escapeHtml(a.academic_term || "Saved")} • ${escapeHtml(a.portal_domain || "")}</span>
                  </div>
                  ${a.notes ? `<p style="margin:0 0 8px;color:#5a6987;font-size:13px;">${escapeHtml(a.notes)}</p>` : ""}
                  <ul style="margin:0;padding-left:18px;font-size:13px;color:#1e293b;">
                    ${(a.summary_steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
                  </ul>
                </section>`
                )
                .join("")
        }
      </div>
    `;
  }

  function renderSettings() {
    const savedKey = sessionStorage.getItem("saa_vision_key") || "";
    const savedProv = sessionStorage.getItem("saa_vision_provider") || "gemini";
    viewport.innerHTML = `
      <div class="page-title-row">
        <span style="font-size:22px;">⚙️</span>
        <h1>Assistant &amp; Privacy Settings</h1>
      </div>
      <section class="section-card">
        <div class="form-stack">
          <div class="field-group">
            <label>Screen Understanding Permission</label>
            <label style="display:flex;gap:8px;align-items:center;">
              <input type="checkbox" id="set-perm" ${state.permissionGranted ? "checked" : ""} />
              Allow live screen analysis when I click Analyze, Mic, or Share UUCMS Screen
            </label>
          </div>
          <div class="field-group">
            <label for="set-vprov">Vision AI Provider (for live external UUCMS screen sharing)</label>
            <select id="set-vprov">
              <option value="gemini" ${savedProv === "gemini" ? "selected" : ""}>Gemini Vision (gemini-2.5-flash)</option>
              <option value="openai" ${savedProv === "openai" ? "selected" : ""}>OpenAI Vision (gpt-4o-mini)</option>
            </select>
          </div>
          <div class="field-group">
            <label for="set-vkey">Session-Only API Key (kept in browser sessionStorage only)</label>
            <input id="set-vkey" type="password" value="${escapeHtml(savedKey)}" placeholder="Optional API key for pixel OCR on external tabs" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn-primary-sm" id="set-save-btn">Save Settings</button>
            <button type="button" class="btn-secondary-sm" id="set-open-history">View Past Year History</button>
            <button type="button" class="btn-secondary-sm" id="set-open-login">UUCMS Student Login</button>
          </div>
        </div>
      </section>

      <section class="section-card">
        <div class="section-head">
          <h3>🤖 UUCMS AI Question &amp; Answer Training Model</h3>
          <span class="time-muted" id="qa-model-stats">Loading model stats...</span>
        </div>
        <form id="qa-train-form" class="form-stack">
          <div class="field-group">
            <label for="qa-train-mod">Module / Topic</label>
            <input id="qa-train-mod" type="text" value="Module 7: Troubleshooting & Support" />
          </div>
          <div class="field-group">
            <label for="qa-train-q">Training Question</label>
            <input id="qa-train-q" type="text" placeholder="e.g. How do I reset my UUCMS password if my account is blocked?" required />
          </div>
          <div class="field-group">
            <label for="qa-train-a">Expected Step-by-Step AI Answer</label>
            <textarea id="qa-train-a" rows="3" placeholder="1. Click Forgot Password... 2. Enter UUCMS ID & Captcha..." required></textarea>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="btn-primary-sm" id="qa-train-btn">Add Q&amp;A &amp; Train Model</button>
            <button type="button" class="btn-secondary-sm" id="qa-retrain-btn">Retrain &amp; Evaluate</button>
          </div>
        </form>
        <div id="qa-sample-list" style="margin-top:14px;display:flex;flex-wrap:wrap;gap:6px;"></div>
      </section>
    `;
    document.getElementById("set-save-btn").addEventListener("click", () => {
      state.permissionGranted = document.getElementById("set-perm").checked;
      sessionStorage.setItem("saa_vision_provider", document.getElementById("set-vprov").value);
      sessionStorage.setItem("saa_vision_key", document.getElementById("set-vkey").value.trim());
      showCaption("Settings updated (session-only privacy preserved).");
    });
    document.getElementById("set-open-history").addEventListener("click", () => navigate("history"));
    document.getElementById("set-open-login").addEventListener("click", () => navigate("login"));

    async function refreshQaStats() {
      const statsEl = document.getElementById("qa-model-stats");
      const sampleEl = document.getElementById("qa-sample-list");
      if (!statsEl || !sampleEl) return;
      try {
        const res = await fetch(`${API_BASE}/api/v1/qa/dataset`);
        const data = await res.json();
        const acc = data.eval_metrics ? Math.round((data.eval_metrics.dataset_top1_accuracy || 0) * 100) : 100;
        statsEl.textContent = `${data.num_records} Q&A pairs • ${data.vocab_size} vocab • ${acc}% eval accuracy`;
        sampleEl.innerHTML = "";
        (data.qa_pairs || []).slice(0, 8).forEach((p) => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "btn-secondary-sm";
          chip.style.fontSize = "11.5px";
          chip.textContent = p.question;
          chip.addEventListener("click", () => askAssistant(p.question));
          sampleEl.appendChild(chip);
        });
      } catch (_e) {
        statsEl.textContent = "Model stats unavailable";
      }
    }

    document.getElementById("qa-train-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("qa-train-btn");
      btn.disabled = true;
      btn.textContent = "Training...";
      const q = document.getElementById("qa-train-q").value.trim();
      const a = document.getElementById("qa-train-a").value.trim();
      const mod = document.getElementById("qa-train-mod").value.trim();
      await fetch(`${API_BASE}/api/v1/qa/train`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qa_pairs: [{ question: q, answer: a, module: mod }] }),
      });
      document.getElementById("qa-train-q").value = "";
      document.getElementById("qa-train-a").value = "";
      btn.disabled = false;
      btn.textContent = "Add Q&A & Train Model";
      await refreshQaStats();
      showCaption("Trained Q&A model updated with new question & answer!");
    });

    document.getElementById("qa-retrain-btn").addEventListener("click", async () => {
      await fetch(`${API_BASE}/api/v1/qa/train`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      await refreshQaStats();
      showCaption("Q&A retrieval model retrained and evaluated.");
    });

    refreshQaStats();
  }

  function renderLogin() {
    viewport.innerHTML = `
      <div class="page-title-row">
        <span style="font-size:22px;">🔐</span>
        <h1>UUCMS Student Login</h1>
      </div>
      <section class="section-card">
        <form id="uucms-login-form" class="form-stack">
          <div class="field-group">
            <label>Login Role</label>
            <div style="display:flex;gap:14px;">
              <label><input type="radio" name="role" value="student" checked /> Student</label>
              <label><input type="radio" name="role" value="college" /> University / College</label>
            </div>
          </div>
          <div class="field-group">
            <label for="login-uid">UUCMS Registration Number / User ID</label>
            <input id="login-uid" type="text" value="${escapeHtml(state.loggedInUser)}" required />
          </div>
          <div class="field-group">
            <label for="login-pwd">Password (Redacted locally by Assistant)</label>
            <input id="login-pwd" name="password" type="password" placeholder="Enter your password" required />
          </div>
          <div class="field-group">
            <label for="login-captcha">Security Captcha (Enter manually)</label>
            <input id="login-captcha" name="captcha" type="text" placeholder="Type Captcha code yourself" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="btn-primary-sm">Login to Dashboard</button>
            <a href="https://uucms.karnataka.gov.in/Login/Index_Eng" target="_blank" rel="noopener noreferrer" class="btn-secondary-sm" style="text-decoration:none;">
              Open Real UUCMS Login ↗
            </a>
          </div>
        </form>
      </section>
    `;
    document.getElementById("uucms-login-form").addEventListener("submit", (e) => {
      e.preventDefault();
      state.loggedInUser = document.getElementById("login-uid").value.trim() || state.loggedInUser;
      navigate("home");
    });
  }

  // --- Assistant Panel States (Matching all 4 mockup screens + live AI chat) ---
  function renderAssistantPanel() {
    const isListening = state.assistantMode === "listening";
    footerDefault.classList.toggle("hidden", isListening);
    footerListening.classList.toggle("hidden", !isListening);

    if (state.assistantMode === "welcome") {
      const firstName = (state.userName || "Heena").split(" ")[0];
      assistantBody.innerHTML = `
        <div class="speech-bubble">
          Hi ${escapeHtml(firstName)}! 👋<br/>
          I'm here to guide you through UUCMS. What would you like to do today?
        </div>
        <div class="prompt-stack">
          <button type="button" class="prompt-pill" data-quick="results">Show me how to check my results</button>
          <button type="button" class="prompt-pill" data-quick="fee">Help with fee payment</button>
          <button type="button" class="prompt-pill" data-quick="updates">Show latest updates</button>
        </div>
      `;
      assistantBody.querySelectorAll("[data-quick]").forEach((btn) => {
        btn.addEventListener("click", () => handleQuickPrompt(btn.dataset.quick));
      });
      return;
    }

    if (state.assistantMode === "listening") {
      const previewHtml = state.lastPreviewDataUrl
        ? `<img src="${state.lastPreviewDataUrl}" class="mini-preview-img" alt="Shared UUCMS screen preview" />`
        : `
          <div class="mini-preview-mock">
            <div style="font-weight:700;font-size:9.5px;margin-bottom:5px;opacity:0.85;">UUCMS Assistant</div>
            <div class="mini-mock-tabs">
              <span style="opacity:0.7;">Upcoming</span>
              <span class="mini-highlight-target">${escapeHtml(state.currentTargetLabel)}</span>
              <span style="opacity:0.7;">Past Exams</span>
            </div>
            <div style="display:flex;justify-content:space-between;opacity:0.7;font-size:9px;margin-top:6px;">
              <span>Semester End Exam</span><span>10 Dec, 2026</span>
            </div>
            <div style="display:flex;justify-content:space-between;opacity:0.7;font-size:9px;margin-top:4px;">
              <span>Supplementary Exam</span><span>18 Dec, 2026</span>
            </div>
            <svg class="mini-cursor-svg" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M4 2l14 10-6 1.6 3.5 6.4-2.4 1.3-3.5-6.4L5.5 19 4 2z" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.5"/>
            </svg>
          </div>
        `;
      assistantBody.innerHTML = `
        <div class="listening-box">
          <div class="listening-head">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="6" fill="#172e5c"/>
              <rect x="6" y="9" width="12" height="6" rx="3" fill="#dbeafe"/>
              <circle cx="9.5" cy="12" r="1.5" fill="#172e5c"/>
              <circle cx="14.5" cy="12" r="1.5" fill="#172e5c"/>
            </svg>
            <span>Listening...</span>
          </div>
          <div class="waveform" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span>
            <span></span><span></span><span></span><span></span><span></span>
            <span></span><span></span>
          </div>
        </div>
        <div class="speech-bubble">${escapeHtml(state.currentInstruction)}</div>
        <div class="mini-preview-card">
          ${previewHtml}
        </div>
        <button type="button" class="btn-secondary-sm" id="asst-finish-step">Mark Step Complete ✓</button>
      `;
      document.getElementById("asst-finish-step").addEventListener("click", () => showCompletionState());
      return;
    }

    if (state.assistantMode === "updates") {
      assistantBody.innerHTML = `
        <div class="speech-bubble">
          Here are the latest updates and announcements from UUCMS.
        </div>
        <div class="mini-embed-updates">
          <div class="section-head" style="margin-bottom:2px;">
            <strong style="font-size:13.5px;color:#16294d;">📢 Updates</strong>
            <span class="time-muted">›</span>
          </div>
          <div style="font-size:12.5px;color:#16294d;">• UUCMS Portal Updates – December 2026</div>
          <div class="time-muted" style="text-align:right;">2h ago</div>
          <div style="border-top:1px solid #d5e3fc;padding-top:7px;text-align:right;">
            <button type="button" class="link-btn" id="asst-view-more">View more →</button>
          </div>
        </div>
        <button type="button" class="assistant-primary-cta" id="asst-anything-else">
          Anything else I can help with?
        </button>
      `;
      document.getElementById("asst-view-more").addEventListener("click", () => navigate("updates"));
      document.getElementById("asst-anything-else").addEventListener("click", () => {
        state.assistantMode = "welcome";
        hideCaption();
        renderAssistantPanel();
      });
      return;
    }

    if (state.assistantMode === "complete") {
      assistantBody.innerHTML = `
        <div class="speech-bubble">
          Great! You've now learned how to use UUCMS. Feel free to ask anytime!
        </div>
        <div style="display:flex;justify-content:center;padding:8px 0;">
          ${wavingRobotSvg()}
        </div>
        <button type="button" class="thank-you-btn" id="asst-thank-you">Thank you! ❤️</button>
      `;
      document.getElementById("asst-thank-you").addEventListener("click", () => {
        completionModal.classList.add("hidden");
        state.assistantMode = "welcome";
        renderAssistantPanel();
      });
      return;
    }

    // "chat" mode
    const msgsHtml = state.chatHistory
      .map(
        (m) =>
          `<div class="${m.role === "user" ? "chat-bubble-user" : "chat-bubble-bot"}">${escapeHtml(m.text)}</div>`
      )
      .join("");
    assistantBody.innerHTML =
      msgsHtml ||
      `<div class="speech-bubble">Ask any question about UUCMS, Exams, Course Registration, or Fees.</div>`;
    assistantBody.scrollTop = assistantBody.scrollHeight;
  }

  function handleQuickPrompt(kind) {
    if (kind === "results") {
      navigate("exams");
      startGuidedInstruction("Now, click on the 'Exams' tab at the top (or check Results from Dashboard).", "Exams");
      return;
    }
    if (kind === "fee") {
      navigate("services");
      startGuidedInstruction("Review your Exam Fee category, verify your UUCMS ID, and click 'Proceed to Pay'.", "Proceed to Pay");
      return;
    }
    if (kind === "updates") {
      openUpdatesWithAssistant();
    }
  }

  function openUpdatesWithAssistant() {
    navigate("updates");
    state.assistantMode = "updates";
    showCaption("Here are the latest updates and announcements from UUCMS.");
    renderAssistantPanel();
  }

  function startGuidedInstruction(text, targetLabel) {
    state.assistantMode = "listening";
    state.currentInstruction = text;
    state.currentTargetLabel = targetLabel || "Next Step";
    if (recordingBackdrop && state.mode === "portal") {
      recordingBackdrop.classList.remove("hidden");
    }
    startRecordingTimer("Recording started");
    showCaption(text);
    renderAssistantPanel();
    if (state.speakAloud && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  }

  function showCompletionState() {
    if (recordingBackdrop) recordingBackdrop.classList.add("hidden");
    stopRecordingTimer();
    hideCaption();
    state.assistantMode = "complete";
    completionModal.classList.remove("hidden");
    renderAssistantPanel();
  }

  async function completeWorkflowAndCelebrate(title, notes) {
    await fetch(`${API_BASE}/api/v1/activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: state.sessionId,
        title,
        academic_term: "2026-2027",
        portal_domain: "uucms.karnataka.gov.in",
        notes,
        create_next_year_reminder: true,
      }),
    });
    await loadActivities();
    await loadReminders();
    showCompletionState();
  }

  modalGotItBtn.addEventListener("click", () => {
    completionModal.classList.add("hidden");
  });

  // --- Recording Timer & Caption Controls ---
  function startRecordingTimer(label) {
    recStatusText.textContent = label || "Recording started";
    recordingBar.classList.remove("hidden");
    if (state.recInterval) return;
    state.recSeconds = 0;
    recTimerText.textContent = "00:00";
    state.recInterval = setInterval(() => {
      state.recSeconds += 1;
      const m = String(Math.floor(state.recSeconds / 60)).padStart(2, "0");
      const s = String(state.recSeconds % 60).padStart(2, "0");
      recTimerText.textContent = `${m}:${s}`;
    }, 1000);
  }

  function stopRecordingTimer() {
    if (state.recInterval) {
      clearInterval(state.recInterval);
      state.recInterval = null;
    }
    if (state.mode !== "screen_share") {
      recordingBar.classList.add("hidden");
    }
  }

  function showCaption(text) {
    captionText.textContent = text;
    captionBanner.classList.remove("hidden");
  }

  function hideCaption() {
    captionBanner.classList.add("hidden");
  }

  captionClose.addEventListener("click", hideCaption);
  recStopMini.addEventListener("click", () => {
    stopScreenShare();
    if (recordingBackdrop) recordingBackdrop.classList.add("hidden");
    state.assistantMode = "welcome";
    stopRecordingTimer();
    hideCaption();
    renderAssistantPanel();
  });

  // --- Live AI Screen Analysis & Chat ---
  function getLlmHeaders() {
    const headers = { "Content-Type": "application/json" };
    const key = sessionStorage.getItem("saa_vision_key") || "";
    if (key) {
      headers["X-LLM-Provider"] = sessionStorage.getItem("saa_vision_provider") || "gemini";
      headers["X-LLM-Api-Key"] = key;
    }
    return headers;
  }

  async function analyzeCurrentScreen() {
    let payload;
    if (state.mode === "screen_share") {
      const frame = captureSharedFrameBase64();
      if (!frame) {
        showCaption("Click '2. Share Screen (Select UUCMS Tab)' first to capture a live UUCMS frame.");
        return;
      }
      state.lastPreviewDataUrl = frame;
      payload = {
        permission_granted: true,
        session_id: state.sessionId,
        goal: screenUserNote.value.trim() || "UUCMS portal guidance",
        url: "https://uucms.karnataka.gov.in/Login/Index_Eng",
        page_title: state.streamLabel || "UUCMS Live Screen",
        dom_elements: [],
        screenshot_base64: frame,
        user_note: screenUserNote.value.trim(),
      };
    } else {
      state.lastPreviewDataUrl = null;
      const domElements = window.SAADomExtractor.extractSanitizedDom(viewport);
      payload = {
        permission_granted: true,
        session_id: state.sessionId,
        goal: `Navigate UUCMS ${state.view}`,
        url: `${window.location.origin}/uucms/${state.view}`,
        page_title: `UUCMS — ${state.view}`,
        dom_elements: domElements,
        screenshot_base64: null,
      };
    }

    const res = await fetch(`${API_BASE}/api/v1/guidance/analyze`, {
      method: "POST",
      headers: getLlmHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      state.sessionId = data.session_id;
      if (data.target_element_id && state.mode === "portal") {
        window.SAADomExtractor.highlightElementById(data.target_element_id, `Step ${data.step_number}`);
      }
      startGuidedInstruction(data.next_action, data.target_hint || state.view);
    }
  }

  async function askAssistant(question) {
    state.assistantMode = "chat";
    assistantChatForm.classList.remove("hidden");
    state.chatHistory.push({ role: "user", text: question });
    renderAssistantPanel();

    const frame = state.mode === "screen_share" ? captureSharedFrameBase64() : null;
    const domElements = state.mode === "portal" ? window.SAADomExtractor.extractSanitizedDom(viewport) : [];

    const res = await fetch(`${API_BASE}/api/v1/guidance/chat`, {
      method: "POST",
      headers: getLlmHeaders(),
      body: JSON.stringify({
        session_id: state.sessionId,
        goal: `UUCMS ${state.view}`,
        page_title: `UUCMS — ${state.view}`,
        question,
        dom_elements: domElements,
        screenshot_base64: frame,
      }),
    });
    const data = await res.json();
    let replyText = data.answer || "No answer returned.";
    if (data.related_questions && data.related_questions.length > 0) {
      replyText += `\n\nRelated:\n• ${data.related_questions.join("\n• ")}`;
    }
    state.chatHistory.push({ role: "assistant", text: replyText });
    renderAssistantPanel();
    if (data.target_element_id && state.mode === "portal") {
      window.SAADomExtractor.highlightElementById(data.target_element_id, "Answer");
    }
  }

  hdrAnalyzeBtn.addEventListener("click", analyzeCurrentScreen);
  recAnalyzeNow.addEventListener("click", analyzeCurrentScreen);

  // Keyboard toggle & chat form
  function toggleKeyboardChat() {
    assistantChatForm.classList.toggle("hidden");
    if (!assistantChatForm.classList.contains("hidden")) {
      state.assistantMode = "chat";
      renderAssistantPanel();
      assistantChatInput.focus();
    }
  }
  kbdToggleBtn.addEventListener("click", toggleKeyboardChat);
  kbdToggleBtn2.addEventListener("click", toggleKeyboardChat);

  assistantChatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = assistantChatInput.value.trim();
    if (!q) return;
    assistantChatInput.value = "";
    askAssistant(q);
  });

  // Mic / Voice Listening & Speaker
  micBtn.addEventListener("click", () => {
    startGuidedInstruction("Listening... Tell me what you want to do on UUCMS or click a tab.", state.view);
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = "en-US";
      rec.onresult = (ev) => {
        const transcript = ev.results[0][0].transcript;
        if (transcript) askAssistant(transcript);
      };
      rec.onerror = () => {};
      rec.start();
      state.recognition = rec;
    }
  });

  stopListenBtn.addEventListener("click", () => {
    if (state.recognition) {
      try { state.recognition.stop(); } catch (_e) {}
    }
    if (recordingBackdrop) recordingBackdrop.classList.add("hidden");
    state.assistantMode = "welcome";
    stopRecordingTimer();
    hideCaption();
    renderAssistantPanel();
  });

  speakerToggleBtn.addEventListener("click", () => {
    state.speakAloud = !state.speakAloud;
    speakerToggleBtn.style.background = state.speakAloud ? "#dbeafe" : "#f8faff";
    if (state.speakAloud && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(state.currentInstruction));
    }
  });

  // --- Google Meet-style Screen Share (getDisplayMedia) ---
  async function startScreenShare() {
    shareErrorMsg.classList.add("hidden");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      shareErrorMsg.textContent = "Screen sharing requires Chrome/Edge over localhost or HTTPS.";
      shareErrorMsg.classList.remove("hidden");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: "always" },
        audio: false,
      });
      stopScreenShare();
      state.mediaStream = stream;
      const [track] = stream.getVideoTracks();
      state.streamLabel = (track && track.label) || "UUCMS Shared Tab";
      screenVideo.srcObject = stream;
      screenVideo.classList.remove("hidden");
      meetEmptyState.classList.add("hidden");
      topShareBtn.classList.add("live");
      topShareLabel.textContent = "Sharing UUCMS";
      startRecordingTimer(`Live: ${state.streamLabel}`);
      if (track) track.addEventListener("ended", stopScreenShare);
      screenVideo.onloadedmetadata = () => setTimeout(analyzeCurrentScreen, 350);
    } catch (err) {
      if (err && err.name !== "AbortError" && err.name !== "NotAllowedError") {
        shareErrorMsg.textContent = `Could not start screen share: ${err.message}`;
        shareErrorMsg.classList.remove("hidden");
      }
    }
  }

  function stopScreenShare() {
    if (state.autoguideTimer) {
      clearInterval(state.autoguideTimer);
      state.autoguideTimer = null;
    }
    recAutoguideChk.checked = false;
    if (state.mediaStream) {
      state.mediaStream.getTracks().forEach((t) => t.stop());
      state.mediaStream = null;
    }
    screenVideo.srcObject = null;
    screenVideo.classList.add("hidden");
    meetEmptyState.classList.remove("hidden");
    topShareBtn.classList.remove("live");
    topShareLabel.textContent = state.mode === "screen_share" ? "Back to Portal" : "Live Screen View";
  }

  function captureSharedFrameBase64() {
    if (!state.mediaStream || screenVideo.readyState < 2 || !screenVideo.videoWidth) return null;
    const scale = Math.min(1, 1280 / screenVideo.videoWidth);
    const w = Math.max(1, Math.round(screenVideo.videoWidth * scale));
    const h = Math.max(1, Math.round(screenVideo.videoHeight * scale));
    screenCanvas.width = w;
    screenCanvas.height = h;
    screenCanvas.getContext("2d").drawImage(screenVideo, 0, 0, w, h);
    return screenCanvas.toDataURL("image/jpeg", 0.78);
  }

  btnStartShare.addEventListener("click", startScreenShare);
  btnSwitchShare.addEventListener("click", startScreenShare);

  recAutoguideChk.addEventListener("change", () => {
    if (state.autoguideTimer) {
      clearInterval(state.autoguideTimer);
      state.autoguideTimer = null;
    }
    if (recAutoguideChk.checked) {
      analyzeCurrentScreen();
      state.autoguideTimer = setInterval(analyzeCurrentScreen, 4000);
    }
  });

  // --- Data Loaders ---
  async function loadProfile() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/profile`);
      if (res.ok) {
        const u = await res.json();
        if (u.display_name) {
          state.userName = u.display_name;
          topAvatarBtn.textContent = u.display_name.charAt(0).toUpperCase();
        }
        if (u.email) state.userEmail = u.email;
      }
    } catch (_e) {}
  }

  async function loadReminders() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/reminders`);
      const data = await res.json();
      state.reminders = data.reminders || [];
      const active = state.reminders.filter((r) => r.status !== "completed" && r.status !== "dismissed").length;
      sidebarNotifBadge.textContent = String(active);
      sidebarNotifBadge.classList.toggle("hidden", active === 0);
    } catch (_e) {}
  }

  async function createReminder(title, dueAt, recurrence) {
    await fetch(`${API_BASE}/api/v1/reminders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, due_at: dueAt, recurrence }),
    });
    await loadReminders();
  }

  async function loadActivities() {
    try {
      const res = await fetch(`${API_BASE}/api/v1/activities`);
      const data = await res.json();
      state.activities = data.activities || [];
    } catch (_e) {}
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Boot
  (async function init() {
    await Promise.all([loadProfile(), loadReminders(), loadActivities()]);
    renderPortalView();
    renderAssistantPanel();
  })();
})();
