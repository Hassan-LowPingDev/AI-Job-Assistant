/* =====================================================
   AI Career Assistant — SPA frontend logic
   Vanilla ES6, Fetch API, no frameworks.
   Endpoints match ai_agent_RAG/urls.py exactly.
   ===================================================== */

(() => {
  "use strict";

  const ENDPOINTS = {
    upload: "/upload-docs",
    jobs: "/get-jobs",
    resume: "/optimize-resume",
  };

  /* ---------- state ---------- */
  let profileData = null;
  let jobsData = null;
  let selectedFile = null;
  let resumeBlobUrl = null;

  /* ---------- screen refs ---------- */
  const screens = {
    upload: document.getElementById("screen-upload"),
    profile: document.getElementById("screen-profile"),
    jobs: document.getElementById("screen-jobs"),
    resume: document.getElementById("screen-resume"),
  };

  const navPills = {
    profile: document.querySelector('.nav-pill[data-nav="profile"]'),
    jobs: document.querySelector('.nav-pill[data-nav="jobs"]'),
  };

  const loadingOverlay = document.getElementById("loadingOverlay");
  const loadingText = document.getElementById("loadingText");
  const toastStack = document.getElementById("toastStack");

  /* ---------- upload elements ---------- */
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const browseBtn = document.getElementById("browseBtn");
  const fileNameEl = document.getElementById("fileName");
  const chatInput = document.getElementById("chatInput");
  const analyzeBtn = document.getElementById("analyzeBtn");

  /* ---------- action elements ---------- */
  const findJobsBtn = document.getElementById("findJobsBtn");
  const optimizeResumeBtn = document.getElementById("optimizeResumeBtn");
  const optimizeResumeBtnJobs = document.getElementById("optimizeResumeBtnJobs");
  const downloadResumeBtn = document.getElementById("downloadResumeBtn");
  const resumePreviewWrap = document.getElementById("resumePreviewWrap");
  const resumePreviewFrame = document.getElementById("resumePreviewFrame");

  const primaryJobsEl = document.getElementById("primaryJobs");
  const secondaryJobsEl = document.getElementById("secondaryJobs");
  const secondaryJobsWrap = document.getElementById("secondaryJobsWrap");

  const allActionButtons = [
    analyzeBtn, browseBtn, findJobsBtn, optimizeResumeBtn, optimizeResumeBtnJobs,
  ];

  /* =========================================================
     Screen navigation — only one screen visible at a time
     ========================================================= */

  function setActiveScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      const isActive = key === name;
      el.hidden = !isActive;
      el.classList.toggle("screen--active", isActive);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function showUpload() { setActiveScreen("upload"); }

  function showProfile() {
    if (!profileData) return showUpload();
    setActiveScreen("profile");
  }

  function showJobs() {
    if (!jobsData) return showProfile();
    setActiveScreen("jobs");
  }

  function showResume() {
    if (!resumeBlobUrl) return showProfile();
    setActiveScreen("resume");
  }

  const ROUTES = { upload: showUpload, profile: showProfile, jobs: showJobs, resume: showResume };

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-nav]");
    if (trigger && ROUTES[trigger.dataset.nav]) ROUTES[trigger.dataset.nav]();
  });

  function revealNavPill(name) {
    if (navPills[name]) navPills[name].hidden = false;
  }

  /* =========================================================
     Loading overlay + toasts
     ========================================================= */

  function showLoader(text) {
    loadingText.textContent = text;
    loadingOverlay.hidden = false;
    allActionButtons.forEach((btn) => btn && (btn.disabled = true));
  }

  function hideLoader() {
    loadingOverlay.hidden = true;
    allActionButtons.forEach((btn) => btn && (btn.disabled = false));
  }

  function showToast(message, type = "default") {
    const toast = document.createElement("div");
    toast.className = `toast${type !== "default" ? ` toast--${type}` : ""}`;
    const icon = type === "success" ? "bi-check-circle" : type === "error" ? "bi-exclamation-circle" : "bi-info-circle";
    toast.innerHTML = `<i class="bi ${icon}"></i><span></span>`;
    toast.querySelector("span").textContent = message;
    toastStack.appendChild(toast);

    setTimeout(() => {
      toast.classList.add("is-leaving");
      toast.addEventListener("animationend", () => toast.remove(), { once: true });
    }, 3600);
  }

  /* =========================================================
     Helpers
     ========================================================= */

  function getCookie(name) {
    const match = document.cookie.match(new RegExp(`(^|;\\s*)${name}=([^;]*)`));
    return match ? decodeURIComponent(match[2]) : null;
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
  }

  function renderTags(container, items, variant) {
    container.innerHTML = "";
    container.className = `tag-row${variant ? ` ${variant}` : ""}`;
    if (!items || items.length === 0) {
      container.innerHTML = `<span class="empty-note">Not specified</span>`;
      return;
    }
    items.forEach((item) => {
      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = item;
      container.appendChild(tag);
    });
  }

  function hostnameFromUrl(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  }

  /* =========================================================
     Dropzone interactions
     ========================================================= */

  browseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files[0]) setSelectedFile(fileInput.files[0]);
  });

  ["dragenter", "dragover"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove("is-dragover");
    });
  });

  dropzone.addEventListener("drop", (e) => {
    const file = e.dataTransfer.files[0];
    if (file) setSelectedFile(file);
  });

  function setSelectedFile(file) {
    const ext = file.name.split(".").pop().toLowerCase();
    if (!["pdf", "docx", "txt"].includes(ext)) {
      showToast("Please choose a PDF, DOCX or TXT file.", "error");
      return;
    }
    selectedFile = file;
    fileNameEl.hidden = false;
    fileNameEl.querySelector("span").textContent = file.name;
  }

  /* =========================================================
     1. Upload + analyze profile
     ========================================================= */

  async function uploadProfile() {
    const chatText = chatInput.value.trim();

    if (!selectedFile && !chatText) {
      showToast("Upload a file or describe yourself first.", "error");
      return;
    }

    const formData = new FormData();
    if (selectedFile) formData.append("document", selectedFile);
    if (chatText) formData.append("user_intro", chatText);

    showLoader("Analyzing your profile…");

    try {
      const response = await fetch(ENDPOINTS.upload, {
        method: "POST",
        headers: { "X-CSRFToken": getCookie("csrftoken") || "" },
        body: formData,
      });

      if (!response.ok) throw new Error(`Upload failed with status ${response.status}`);

      profileData = await response.json();
      jobsData = null;
      resumeBlobUrl = null;
      renderProfile(profileData);
      revealNavPill("profile");
      hideLoader();
      showProfile();
      showToast("Profile analyzed successfully.", "success");
    } catch (err) {
      console.error(err);
      hideLoader();
      showToast("Unable to analyze profile.", "error");
    }
  }

  /* =========================================================
     2. Render profile screen
     ========================================================= */

  function renderProfile(data) {
    document.getElementById("pName").textContent = data.name || "Unnamed candidate";
    document.getElementById("pRole").textContent = data.primary_role || "Role not specified";
    document.getElementById("pEducation").textContent = data.education || "Not specified";

    const exp = data.experience;
    document.getElementById("pExperience").textContent =
      exp && exp > 0 ? `${exp} yr${exp === 1 ? "" : "s"} exp.` : "New to the field";

    document.getElementById("pSummary").textContent = data.summary || "No summary available yet.";

    renderTags(document.getElementById("pSecondaryRoles"), data.secondary_roles, "tag-row--outline");
    renderTags(document.getElementById("pSkills"), data.skills);
    renderTags(document.getElementById("pLocations"), data.preferred_locations, "tag-row--outline");
    renderTags(document.getElementById("pWorkType"), data.work_type, "tag-row--outline");
    renderTags(document.getElementById("pKeywords"), data.keywords, "tag-row--mono");

    const projectsEl = document.getElementById("pProjects");
    projectsEl.innerHTML = "";
    if (data.projects && data.projects.length) {
      data.projects.forEach((proj) => {
        const item = document.createElement("div");
        item.className = "project-item";
        if (typeof proj === "string") {
          item.innerHTML = `<p>${escapeHtml(proj)}</p>`;
        } else {
          item.innerHTML = `<h4>${escapeHtml(proj.title)}</h4><p>${escapeHtml(proj.description)}</p>`;
        }
        projectsEl.appendChild(item);
      });
    } else {
      projectsEl.innerHTML = `<span class="empty-note">No projects listed</span>`;
    }

    const achievementsEl = document.getElementById("pAchievements");
    achievementsEl.innerHTML = "";
    if (data.achievements && data.achievements.length) {
      data.achievements.forEach((item) => {
        const li = document.createElement("li");
        li.textContent = item;
        achievementsEl.appendChild(li);
      });
    } else {
      achievementsEl.innerHTML = `<span class="empty-note">No achievements listed</span>`;
    }
  }

  /* =========================================================
     3. Find matching jobs
     ========================================================= */

  async function findJobs() {
    if (!profileData) return;
    showLoader("Searching matching jobs…");

    try {
      const response = await fetch(ENDPOINTS.jobs, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": getCookie("csrftoken") || "",
        },
        body: JSON.stringify({ profile_structured_data: profileData }),
      });

      if (!response.ok) throw new Error(`Jobs search failed with status ${response.status}`);

      jobsData = await response.json();
      renderJobs(jobsData);
      revealNavPill("jobs");
      hideLoader();
      showJobs();
      showToast("Jobs found.", "success");
    } catch (err) {
      console.error(err);
      hideLoader();
      showToast("Unable to fetch jobs.", "error");
    }
  }

  /* =========================================================
     4. Render job results
     ========================================================= */

  function jobCardsFrom(searchResult) {
    // Tavily search responses look like { query, results: [{ title, url, content }, ...] }
    if (!searchResult) return [];
    const results = Array.isArray(searchResult) ? searchResult : searchResult.results;
    return results || [];
  }

  function buildJobCard(job) {
    const card = document.createElement("article");
    card.className = "glass-card job-card";
    const source = hostnameFromUrl(job.url);
    card.innerHTML = `
      <h3 class="job-card__title">${escapeHtml(job.title || "Job opening")}</h3>
      ${job.company ? `<p class="job-card__meta"><i class="bi bi-building"></i> ${escapeHtml(job.company)}</p>` : ""}
      ${job.location ? `<p class="job-card__meta"><i class="bi bi-geo-alt"></i> ${escapeHtml(job.location)}</p>` : ""}
      <p class="job-card__summary">${escapeHtml((job.content || "").slice(0, 160))}${(job.content || "").length > 160 ? "…" : ""}</p>
      ${source ? `<p class="job-card__source">${escapeHtml(source)}</p>` : ""}
      <a class="btn btn--secondary job-card__link" href="${encodeURI(job.url || "#")}" target="_blank" rel="noopener noreferrer">
        <i class="bi bi-box-arrow-up-right"></i> Apply
      </a>
    `;
    return card;
  }

  function renderJobs(data) {
    primaryJobsEl.innerHTML = "";
    secondaryJobsEl.innerHTML = "";

    const primary = jobCardsFrom(data.primary_jobs);
    if (primary.length) {
      primary.forEach((job) => primaryJobsEl.appendChild(buildJobCard(job)));
    } else {
      primaryJobsEl.innerHTML = `<span class="empty-note">No matching jobs found.</span>`;
    }

    const secondaryGroups = data.secondary_jobs || [];
    const flatSecondary = secondaryGroups.flatMap((group) => jobCardsFrom(group));
    if (flatSecondary.length) {
      flatSecondary.forEach((job) => secondaryJobsEl.appendChild(buildJobCard(job)));
      secondaryJobsWrap.hidden = false;
    } else {
      secondaryJobsWrap.hidden = true;
    }
  }

  /* =========================================================
     5. Optimize resume → download + preview PDF
     ========================================================= */

  async function optimizeResume() {
    if (!profileData) return;
    showLoader("Generating ATS resume…");

    try {
      const response = await fetch(ENDPOINTS.resume, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": getCookie("csrftoken") || "",
        },
        body: JSON.stringify({ profile_structured_data: profileData }),
      });

      if (!response.ok) throw new Error(`Resume generation failed with status ${response.status}`);

      const blob = await response.blob();
      if (resumeBlobUrl) URL.revokeObjectURL(resumeBlobUrl);
      resumeBlobUrl = URL.createObjectURL(blob);

      downloadResumeBtn.href = resumeBlobUrl;
      downloadResumeBtn.download = `${(profileData.name || "resume").replace(/\s+/g, "_")}.pdf`;

      if (typeof resumePreviewFrame.src === "string") {
        resumePreviewFrame.src = resumeBlobUrl;
        resumePreviewWrap.hidden = false;
      }

      hideLoader();
      showResume();
      showToast("Resume generated successfully.", "success");
    } catch (err) {
      console.error(err);
      hideLoader();
      showToast("Unable to generate resume.", "error");
    }
  }

  /* =========================================================
     Wire up events
     ========================================================= */

  analyzeBtn.addEventListener("click", uploadProfile);
  findJobsBtn.addEventListener("click", findJobs);
  optimizeResumeBtn.addEventListener("click", optimizeResume);
  optimizeResumeBtnJobs.addEventListener("click", optimizeResume);
})();