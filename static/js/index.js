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
    chat: "/chat-bot",
  };

  /* ---------- state ---------- */
  let profileData = null;
  let jobsData = null;
  let resumeBlobUrl = null;
  let selectedFile = null;
  const chatMessages = []; // { role: 'user' | 'assistant', content: string }

  /* ---------- element refs ---------- */
  const screens = {
    upload: document.getElementById("screen-upload"),
    profile: document.getElementById("screen-profile"),
    jobs: document.getElementById("screen-jobs"),
    resume: document.getElementById("screen-resume"),
    chat: document.getElementById("screen-chat"),
  };

  const navLinks = Array.from(document.querySelectorAll(".nav-link"));

  const profileEmpty = document.getElementById("profileEmpty");
  const profileContent = document.getElementById("profileContent");
  const jobsEmptyNoProfile = document.getElementById("jobsEmptyNoProfile");
  const jobsEmptyNoJobs = document.getElementById("jobsEmptyNoJobs");
  const jobsContent = document.getElementById("jobsContent");
  const resumeEmptyNoProfile = document.getElementById("resumeEmptyNoProfile");
  const resumeEmptyNoResume = document.getElementById("resumeEmptyNoResume");
  const resumeContent = document.getElementById("resumeContent");
  const chatEmptyNoProfile = document.getElementById("chatEmptyNoProfile");
  const chatContent = document.getElementById("chatContent");

  const loadingOverlay = document.getElementById("loadingOverlay");
  const loadingText = document.getElementById("loadingText");
  const toastStack = document.getElementById("toastStack");

  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const browseBtn = document.getElementById("browseBtn");
  const fileNameEl = document.getElementById("fileName");
  const chatInput = document.getElementById("chatInput");
  const analyzeBtn = document.getElementById("analyzeBtn");

  const findJobsBtn = document.getElementById("findJobsBtn");
  const findJobsCta = document.getElementById("findJobsCta");
  const optimizeResumeBtn = document.getElementById("optimizeResumeBtn");
  const optimizeResumeBtnJobs = document.getElementById("optimizeResumeBtnJobs");
  const optimizeResumeCta = document.getElementById("optimizeResumeCta");
  const downloadAgainBtn = document.getElementById("downloadAgainBtn");
  const resumePreviewWrap = document.getElementById("resumePreviewWrap");
  const resumePreviewFrame = document.getElementById("resumePreviewFrame");

  const primaryJobsEl = document.getElementById("primaryJobs");
  const secondaryJobsEl = document.getElementById("secondaryJobs");
  const secondaryJobsWrap = document.getElementById("secondaryJobsWrap");

  const chatLog = document.getElementById("chatLog");
  const chatEmpty = document.getElementById("chatEmpty");
  const chatForm = document.getElementById("chatForm");
  const chatMessageInput = document.getElementById("chatMessageInput");
  const chatSendBtn = document.getElementById("chatSendBtn");

  const allActionButtons = [
    analyzeBtn, browseBtn, findJobsBtn, findJobsCta,
    optimizeResumeBtn, optimizeResumeBtnJobs, optimizeResumeCta, downloadAgainBtn,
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
    navLinks.forEach((link) => link.classList.toggle("is-active", link.dataset.nav === name));
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }

  function showUpload() { setActiveScreen("upload"); }

  function showProfile() {
    setActiveScreen("profile");
    profileEmpty.hidden = !!profileData;
    profileContent.hidden = !profileData;
  }

  function showJobs() {
    setActiveScreen("jobs");
    jobsEmptyNoProfile.hidden = !!profileData;
    jobsEmptyNoJobs.hidden = !profileData || !!jobsData;
    jobsContent.hidden = !jobsData;
  }

  function showResume() {
    setActiveScreen("resume");
    resumeEmptyNoProfile.hidden = !!profileData;
    resumeEmptyNoResume.hidden = !profileData || !!resumeBlobUrl;
    resumeContent.hidden = !resumeBlobUrl;
  }

  function showChat() {
    setActiveScreen("chat");
    chatEmptyNoProfile.hidden = !!profileData;
    chatContent.hidden = !profileData;
    if (profileData) chatMessageInput.focus();
  }

  const ROUTES = { upload: showUpload, profile: showProfile, jobs: showJobs, resume: showResume, chat: showChat };

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-nav]");
    if (trigger && !trigger.disabled && ROUTES[trigger.dataset.nav]) ROUTES[trigger.dataset.nav]();
  });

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
    toast.textContent = message;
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

  // Wraps fetch with a timeout so a slow/hanging backend fails gracefully
  // instead of leaving the UI stuck with no feedback.
  async function fetchWithTimeout(url, options = {}, timeoutMs = 240000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } catch (err) {
      if (err.name === "AbortError") {
        throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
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

  // Renders assistant markdown (bold, lists, code, etc.) safely. Falls back
  // to plain escaped text with line breaks if the CDN libraries didn't load.
  function renderMarkdown(text) {
    try {
      const raw = window.marked.parse(text || "", { breaks: true });
      return window.DOMPurify.sanitize(raw);
    } catch {
      return escapeHtml(text).replace(/\n/g, "<br>");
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
      const response = await fetchWithTimeout(ENDPOINTS.upload, {
        method: "POST",
        headers: { "X-CSRFToken": getCookie("csrftoken") || "" },
        body: formData,
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || `Upload failed with status ${response.status}`);
      }

      profileData = await response.json();
      jobsData = null;
      resumeBlobUrl = null;
      renderProfile(profileData);
      hideLoader();
      showProfile();
      showToast("Profile analyzed successfully.", "success");
    } catch (err) {
      console.error(err);
      hideLoader();
      showToast(err.message || "Unable to analyze profile.", "error");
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
      const response = await fetchWithTimeout(ENDPOINTS.jobs, {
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
      hideLoader();
      showJobs();
      showToast("Jobs found.", "success");
    } catch (err) {
      console.error(err);
      hideLoader();
      showToast(err.message || "Unable to fetch jobs.", "error");
    }
  }

  function jobCardsFrom(searchResult) {
    if (!searchResult) return [];
    const results = Array.isArray(searchResult) ? searchResult : searchResult.results;
    return results || [];
  }

  function buildJobCard(job) {
    const card = document.createElement("article");
    card.className = "card job-card";
    const source = hostnameFromUrl(job.url);
    card.innerHTML = `
      <h3 class="job-card__title">${escapeHtml(job.title || "Job opening")}</h3>
      ${job.company ? `<p class="job-card__meta">${escapeHtml(job.company)}</p>` : ""}
      ${job.location ? `<p class="job-card__meta">${escapeHtml(job.location)}</p>` : ""}
      <p class="job-card__summary">${escapeHtml((job.content || "").slice(0, 160))}${(job.content || "").length > 160 ? "…" : ""}</p>
      ${source ? `<p class="job-card__source">${escapeHtml(source)}</p>` : ""}
      <a class="btn btn--secondary job-card__link" href="${encodeURI(job.url || "#")}" target="_blank" rel="noopener noreferrer">Apply</a>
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
     4. Optimize resume → download PDF
     ========================================================= */

  async function optimizeResume() {
    if (!profileData) return;
    showLoader("Generating your resume…");

    try {
      const response = await fetchWithTimeout(ENDPOINTS.resume, {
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

      triggerDownload(resumeBlobUrl, `${(profileData.name || "resume").replace(/\s+/g, "_")}.pdf`);

      resumePreviewFrame.src = resumeBlobUrl;
      resumePreviewWrap.hidden = false;

      hideLoader();
      showResume();
      showToast("Resume generated successfully.", "success");
    } catch (err) {
      console.error(err);
      hideLoader();
      showToast(err.message || "Unable to generate resume.", "error");
    }
  }

  function triggerDownload(url, filename) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function downloadAgain() {
    if (!resumeBlobUrl) return;
    triggerDownload(resumeBlobUrl, `${(profileData?.name || "resume").replace(/\s+/g, "_")}.pdf`);
  }

  /* =========================================================
     5. Chat
     ========================================================= */

  function autoResizeTextarea(el) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }

  chatMessageInput.addEventListener("input", () => autoResizeTextarea(chatMessageInput));

  chatMessageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      chatForm.requestSubmit();
    }
  });

  function appendChatBubble(role, content) {
    chatEmpty.hidden = true;
    const bubble = document.createElement("div");
    bubble.className = `chat-bubble chat-bubble--${role}`;
    if (role === "assistant") {
      bubble.innerHTML = renderMarkdown(content);
    } else {
      bubble.textContent = content;
    }
    chatLog.appendChild(bubble);
    chatLog.scrollTop = chatLog.scrollHeight;
    return bubble;
  }

  function appendTypingBubble() {
    const bubble = document.createElement("div");
    bubble.className = "chat-bubble chat-bubble--assistant chat-bubble--typing";
    bubble.innerHTML = "<span></span><span></span><span></span>";
    chatLog.appendChild(bubble);
    chatLog.scrollTop = chatLog.scrollHeight;
    return bubble;
  }

  async function sendChatMessage(e) {
    e.preventDefault();
    const text = chatMessageInput.value.trim();
    if (!text) return;

    if (!profileData) {
      showToast("Please upload your resume first.", "error");
      return;
    }

    chatMessages.push({ role: "user", content: text });
    appendChatBubble("user", text);
    chatMessageInput.value = "";
    autoResizeTextarea(chatMessageInput);
    chatSendBtn.disabled = true;

    const typingBubble = appendTypingBubble();

    try {
      const response = await fetchWithTimeout(ENDPOINTS.chat, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": getCookie("csrftoken") || "",
        },
        body: JSON.stringify({ user_chat: text }),
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) throw new Error(body.error || `Chat failed with status ${response.status}`);

      typingBubble.remove();
      chatMessages.push({ role: "assistant", content: body.response });
      appendChatBubble("assistant", body.response);
    } catch (err) {
      console.error(err);
      typingBubble.remove();
      showToast(err.message || "Chat is unavailable right now.", "error");
    } finally {
      chatSendBtn.disabled = false;
    }
  }

  chatForm.addEventListener("submit", sendChatMessage);

  /* =========================================================
     Wire up events
     ========================================================= */

  analyzeBtn.addEventListener("click", uploadProfile);
  findJobsBtn.addEventListener("click", findJobs);
  findJobsCta.addEventListener("click", findJobs);
  optimizeResumeBtn.addEventListener("click", optimizeResume);
  optimizeResumeBtnJobs.addEventListener("click", optimizeResume);
  optimizeResumeCta.addEventListener("click", optimizeResume);
  downloadAgainBtn.addEventListener("click", downloadAgain);
})();