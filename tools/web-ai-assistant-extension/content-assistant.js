/**
 * StoryCanvas Web AI Assistant — Shadow DOM Floating Widget
 * Supports both Darkroom (default) and Paper (light) themes persisted in chrome.storage.local.
 * Supports both Google Gemini (gemini.google.com) and ChatGPT (chatgpt.com).
 */

(() => {
  const STORAGE_KEY_JOB = "storycanvas.activeJob";
  const STORAGE_KEY_THEME = "storycanvas.extensionTheme";
  const DOM = window.SCProviderDom;
  if (!DOM) return;

  // Prevent duplicate injection if reloaded
  const existing = document.getElementById("storycanvas-web-ai-assistant-root");
  if (existing) existing.remove();

  let activeJob = null;
  let running = false;
  let paused = false;
  let isPaper = false;

  const providerLabel = DOM.providerLabel || "WEB AI";
  const providerId = DOM.providerId || "gemini";

  const host = document.createElement("div");
  host.id = "storycanvas-web-ai-assistant-root";
  host.style.cssText =
    "position:fixed;bottom:20px;right:20px;z-index:2147483647;";
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      .shell {
        --bg: #12100e;
        --surface: #191614;
        --ink: #f2ece4;
        --sub: #a89f94;
        --line: #2a2521;
        --line-strong: #3f3832;
        --accent: #eb4526;
        --accent-hover: #f35739;
        --accent-fg: #120d09;
        --ok: #8aaa83;
        --warn: #e3b66e;
        --err: #e56a54;
        --font-sans: "Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", sans-serif;
        --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      }

      .shell.paper {
        --bg: #f5f0e8;
        --surface: #fcf9f4;
        --ink: #171412;
        --sub: #62594f;
        --line: #d8cfc4;
        --line-strong: #bdb2a4;
        --accent: #eb4526;
        --accent-hover: #d63a1d;
        --accent-fg: #120d09;
        --ok: #456843;
        --warn: #805016;
        --err: #b53827;
      }

      * { box-sizing: border-box; margin: 0; padding: 0; }

      .fab {
        background: var(--surface);
        color: var(--ink);
        border: 1px solid var(--line-strong);
        border-radius: 0;
        min-height: 44px;
        padding: 0 16px;
        font-family: var(--font-sans);
        font-size: 13px;
        font-weight: 700;
        letter-spacing: -0.02em;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 10px;
      }
      .fab:hover { background: var(--bg); border-color: var(--accent); }
      .fab-mark { font-weight: 800; letter-spacing: -0.08em; font-size: 16px; }
      .fab-dot { color: var(--accent); }
      .fab-badge {
        font-family: var(--font-mono);
        font-size: 11px;
        color: var(--sub);
        border-left: 1px solid var(--line);
        padding-left: 10px;
        letter-spacing: 0.08em;
      }

      .card {
        width: 368px;
        background: var(--surface);
        color: var(--ink);
        border: 1px solid var(--line-strong);
        border-radius: 0;
        font-family: var(--font-sans);
        font-size: 13px;
        line-height: 1.45;
      }

      .header {
        background: var(--bg);
        border-bottom: 1px solid var(--line);
        padding: 10px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .brand-wrap { display: flex; align-items: center; gap: 8px; }
      .brand {
        font-size: 18px;
        font-weight: 800;
        letter-spacing: -0.08em;
        color: var(--ink);
      }
      .brand span { color: var(--accent); }
      .provider-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border: 1px solid var(--line);
        border-radius: 999px;
        padding: 2px 8px;
        font-family: var(--font-mono);
        font-size: 10px;
        letter-spacing: 0.08em;
        color: var(--sub);
      }
      .dot {
        display: inline-block;
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: var(--ok);
        flex: none;
      }
      .dot-accent { background: var(--accent); }

      .header-right { display: flex; align-items: center; gap: 8px; }

      .theme-btn {
        background: transparent;
        color: var(--sub);
        border: none;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-family: var(--font-mono);
        font-size: 11px;
        cursor: pointer;
        padding: 4px 2px;
      }
      .theme-btn:hover { color: var(--ink); }
      .switch {
        display: inline-flex;
        align-items: center;
        width: 24px;
        height: 13px;
        border: 1px solid var(--sub);
        border-radius: 999px;
        padding: 2px;
      }
      .switch::before {
        content: "";
        display: block;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--sub);
        transition: transform 0.15s ease;
      }
      .shell.paper .switch::before { transform: translateX(11px); }

      .min-btn {
        background: transparent;
        color: var(--sub);
        border: 1px solid var(--line);
        border-radius: 0;
        min-height: 28px;
        padding: 0 9px;
        font-family: var(--font-mono);
        font-size: 11px;
        cursor: pointer;
      }
      .min-btn:hover { background: var(--surface); color: var(--ink); }

      .body { padding: 14px; display: grid; gap: 12px; }

      .eyebrow {
        display: flex;
        align-items: center;
        gap: 7px;
        font-family: var(--font-mono);
        font-size: 11px;
        letter-spacing: 0.11em;
        text-transform: uppercase;
        color: var(--sub);
      }
      .title {
        font-weight: 700;
        font-size: 15px;
        letter-spacing: -0.03em;
        color: var(--ink);
        margin-top: 4px;
      }
      .sub {
        font-family: var(--font-mono);
        font-size: 11px;
        color: var(--sub);
        margin-top: 4px;
      }

      .field { display: grid; gap: 6px; }
      .field-label {
        font-family: var(--font-mono);
        font-size: 11px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--sub);
      }
      select {
        width: 100%;
        min-height: 40px;
        padding: 8px 10px;
        border-radius: 0;
        border: 1px solid var(--line);
        background: var(--bg);
        color: var(--ink);
        font-family: var(--font-sans);
        font-size: 13px;
        outline: none;
      }
      select:focus { border-color: var(--accent); }

      .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .btn {
        min-height: 40px;
        padding: 0 13px;
        border-radius: 0;
        border: 1px solid var(--line);
        font-family: var(--font-sans);
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        white-space: nowrap;
      }
      .btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .btn-primary {
        background: var(--accent);
        color: var(--accent-fg);
        border-color: var(--accent);
      }
      .btn-primary:hover:not(:disabled) { background: var(--accent-hover); }
      .btn-warn {
        background: var(--err);
        color: var(--accent-fg);
        border-color: var(--err);
      }
      .btn-ghost {
        background: transparent;
        color: var(--ink);
        border: 1px solid var(--line);
      }
      .btn-ghost:hover:not(:disabled) { background: var(--bg); }

      .status-box {
        padding: 10px 12px;
        border-radius: 0;
        background: var(--bg);
        border: 1px solid var(--line);
        font-size: 12px;
        line-height: 1.5;
        color: var(--sub);
        max-height: 96px;
        overflow-y: auto;
      }
      .status-ok { border-color: var(--ok); color: var(--ink); }
      .status-err { border-color: var(--err); color: var(--err); }
      .hidden { display: none !important; }
    </style>

    <div id="shell" class="shell">
      <button id="fab" class="fab" type="button">
        <span class="fab-mark">Pengu<span class="fab-dot">.</span></span>
        <span class="fab-badge">${providerLabel}</span>
      </button>

      <div id="card" class="card hidden">
        <div class="header">
          <div class="brand-wrap">
            <span class="brand">Pengu<span>.</span></span>
            <span class="provider-pill"><i class="dot"></i>${providerLabel}</span>
          </div>
          <div class="header-right">
            <button id="themeBtn" class="theme-btn" type="button" role="switch" aria-checked="false" title="Chuyển chế độ Sáng / Tối">
              <span class="switch"></span>
              <span>Paper</span>
            </button>
            <button id="minBtn" class="min-btn" type="button">Thu gọn</button>
          </div>
        </div>
        <div class="body">
          <div>
            <div class="eyebrow"><i class="dot dot-accent"></i>EXTENSION — TRỢ LÝ VẼ TRANH</div>
            <div id="jobTitle" class="title">Chưa có bộ Comic nào</div>
            <div id="jobMeta" class="sub">Bấm "Đẩy sang Extension" ở Pengu hoặc dán JSON.</div>
          </div>

          <div class="field">
            <label class="field-label" for="startSelect">Bắt đầu từ khung</label>
            <select id="startSelect"></select>
          </div>

          <div class="actions">
            <button id="runBtn" class="btn btn-primary" type="button" disabled>Bắt đầu vẽ</button>
            <button id="pauseBtn" class="btn btn-warn hidden" type="button">Tạm dừng</button>
            <button id="retryBtn" class="btn btn-ghost" type="button" title="Vẽ lại riêng khung đang chọn" disabled>1 khung</button>
            <button id="syncBtn" class="btn btn-ghost" type="button" title="Đẩy toàn bộ ảnh đã vẽ sẵn trong cuộc chat này lên Storage" disabled>Đẩy ảnh chat</button>
            <button id="pasteBtn" class="btn btn-ghost" type="button" title="Dán JSON thủ công từ clipboard">Dán JSON</button>
          </div>

          <div id="statusBox" class="status-box">Sẵn sàng. Mở một cuộc chat mới trên ${providerLabel} rồi bấm Bắt đầu vẽ.</div>
        </div>
      </div>
    </div>
  `;

  const $ = (id) => shadow.getElementById(id);
  const shell = $("shell");
  const fab = $("fab");
  const card = $("card");
  const themeBtn = $("themeBtn");
  const minBtn = $("minBtn");
  const jobTitleEl = $("jobTitle");
  const jobMetaEl = $("jobMeta");
  const startSelect = $("startSelect");
  const runBtn = $("runBtn");
  const pauseBtn = $("pauseBtn");
  const retryBtn = $("retryBtn");
  const syncBtn = $("syncBtn");
  const pasteBtn = $("pasteBtn");
  const statusBox = $("statusBox");

  function applyTheme(paperMode) {
    isPaper = Boolean(paperMode);
    shell.classList.toggle("paper", isPaper);
    themeBtn.setAttribute("aria-checked", isPaper ? "true" : "false");
  }

  themeBtn.addEventListener("click", () => {
    const next = !isPaper;
    applyTheme(next);
    chrome.storage.local.set({ [STORAGE_KEY_THEME]: next ? "paper" : "dark" });
  });

  function setStatus(text, variant = "normal") {
    statusBox.textContent = text;
    statusBox.className =
      "status-box" +
      (variant === "ok"
        ? " status-ok"
        : variant === "err"
          ? " status-err"
          : "");
  }

  function showCard() {
    fab.classList.add("hidden");
    card.classList.remove("hidden");
  }

  function hideCard() {
    card.classList.add("hidden");
    fab.classList.remove("hidden");
  }

  fab.addEventListener("click", showCard);
  minBtn.addEventListener("click", hideCard);

  function renderJob(job) {
    activeJob = job;
    if (!job || !Array.isArray(job.panels) || job.panels.length === 0) {
      jobTitleEl.textContent = "Chưa có bộ Comic nào";
      jobMetaEl.textContent =
        'Bấm "Đẩy sang Extension" ở Pengu hoặc dán JSON.';
      startSelect.innerHTML = "";
      runBtn.disabled = true;
      retryBtn.disabled = true;
      syncBtn.disabled = true;
      return;
    }

    jobTitleEl.textContent = job.comicTitle || "Bộ Comic Pengu";
    jobMetaEl.textContent = `${job.panels.length} KHUNG · ${job.artStyleName || "MẶC ĐỊNH"} · NGHỈ 6–10S`;

    startSelect.innerHTML = job.panels
      .map(
        (p, idx) =>
          `<option value="${idx}">#${String(p.panelNumber).padStart(2, "0")}${p.narration ? ` — ${p.narration.slice(0, 28)}…` : ""}</option>`,
      )
      .join("");
    runBtn.disabled = false;
    retryBtn.disabled = false;
    syncBtn.disabled = false;
    setStatus(
      `Đã nạp ${job.panels.length} khung. Mở 1 cuộc chat mới trên ${providerLabel} rồi bấm Bắt đầu vẽ.`,
      "ok",
    );
  }

  function randomBetween(min, max) {
    return Math.floor(min + Math.random() * Math.max(0, max - min));
  }

  async function sleepCountdown(totalMs, label) {
    let remaining = totalMs;
    while (remaining > 0) {
      if (paused) return false;
      setStatus(`${label} (còn ${Math.ceil(remaining / 1000)}s)...`);
      const step = Math.min(500, remaining);
      await new Promise((r) => setTimeout(r, step));
      remaining -= step;
    }
    return !paused;
  }

  async function uploadToStoryCanvas(panel, imageBase64) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        {
          type: "SC_UPLOAD_PANEL_IMAGE",
          apiBaseUrl: activeJob.apiBaseUrl,
          panelId: panel.panelId,
          panelNumber: panel.panelNumber,
          providerName: providerId,
          imageBase64,
          fileName: `${providerId}-panel-${panel.panelNumber}.png`,
        },
        (resp) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          if (!resp || !resp.ok) {
            reject(new Error(resp?.error || "Upload về Pengu thất bại"));
            return;
          }
          resolve(resp.data);
        },
      );
    });
  }

  async function runSinglePanel(idx) {
    const panel = activeJob.panels[idx];
    const [minPre, maxPre] = activeJob.pacing?.beforeSubmitDelayMs || [
      800, 1500,
    ];
    const timeoutMs = activeJob.pacing?.generationTimeoutMs || 90000;

    if (DOM.isSignedOutOrChallenge()) {
      throw new Error(
        `Trang ${providerLabel} chưa sẵn sàng hoặc đang yêu cầu đăng nhập/xác minh. Đã tạm dừng an toàn.`,
      );
    }

    const prevCount = DOM.listGeneratedImages().length;
    setStatus(`Đang điền prompt Khung #${panel.panelNumber}...`);
    const promptText = panel.turnPrompt || panel.prompt || "";
    if (!promptText.trim()) {
      throw new Error(
        `Khung #${panel.panelNumber} không có nội dung prompt (turnPrompt rỗng).`,
      );
    }
    const textbox = DOM.fillPrompt(promptText);

    const preDelay = randomBetween(minPre, maxPre);
    await new Promise((r) => setTimeout(r, preDelay));
    if (paused) return false;

    DOM.clickSend(textbox);

    const deadline = Date.now() + timeoutMs;
    const started = Date.now();
    while (Date.now() < deadline) {
      if (paused) return false;
      if (DOM.isSignedOutOrChallenge()) {
        throw new Error(
          "Xuất hiện màn hình đăng nhập/xác minh — đã tạm dừng an toàn.",
        );
      }

      const curCount = DOM.listGeneratedImages().length;
      const streaming = DOM.isStreaming();
      const elapsedSec = Math.round((Date.now() - started) / 1000);
      setStatus(
        `Đang chờ ${providerLabel} vẽ Khung #${panel.panelNumber}/${activeJob.panels.length} (${elapsedSec}s)...`,
      );

      if (curCount > prevCount && !streaming) {
        await new Promise((r) => setTimeout(r, 1800));
        setStatus(`Đang đẩy Khung #${panel.panelNumber} lên Storage...`);
        const base64 = await DOM.extractLatestImageBase64();
        await uploadToStoryCanvas(panel, base64);
        setStatus(
          `Đã lưu Khung #${panel.panelNumber}/${activeJob.panels.length} vào Storage.`,
          "ok",
        );
        return true;
      }

      await new Promise((r) => setTimeout(r, 1000));
    }

    throw new Error(
      `Hết ${Math.round(timeoutMs / 1000)}s mà Khung #${panel.panelNumber} chưa ra ảnh (có thể ${providerLabel} trả lời bằng chữ). Kiểm tra lại rồi bấm "1 khung" hoặc "Bắt đầu vẽ".`,
    );
  }

  async function runSequence(singleOnly = false) {
    if (!activeJob || running) return;
    running = true;
    paused = false;
    runBtn.classList.add("hidden");
    pauseBtn.classList.remove("hidden");
    retryBtn.disabled = true;
    syncBtn.disabled = true;
    startSelect.disabled = true;

    const startIdx = Number(startSelect.value) || 0;
    const endIdx = singleOnly ? startIdx : activeJob.panels.length - 1;
    const [minBetween, maxBetween] = activeJob.pacing?.betweenPanelsDelayMs || [
      6000, 10000,
    ];

    try {
      for (let i = startIdx; i <= endIdx; i++) {
        startSelect.value = String(i);
        const ok = await runSinglePanel(i);
        if (!ok || paused) {
          setStatus(
            `Đã tạm dừng tại Khung #${activeJob.panels[i].panelNumber}. Bấm "Bắt đầu vẽ" để chạy tiếp.`,
          );
          break;
        }

        if (i < endIdx) {
          const nextNum = activeJob.panels[i + 1].panelNumber;
          const delayMs = randomBetween(minBetween, maxBetween);
          const continued = await sleepCountdown(
            delayMs,
            `Xong Khung #${activeJob.panels[i].panelNumber}. Nghỉ tự nhiên trước Khung #${nextNum}`,
          );
          if (!continued) {
            startSelect.value = String(i + 1);
            setStatus(
              `Đã tạm dừng trước Khung #${nextNum}. Bấm "Bắt đầu vẽ" để chạy tiếp.`,
            );
            break;
          }
        } else if (!singleOnly) {
          setStatus(
            `Hoàn tất toàn bộ ${activeJob.panels.length} khung. Quay lại tab Pengu để Render Comic PNG.`,
            "ok",
          );
        }
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), "err");
    } finally {
      running = false;
      paused = false;
      pauseBtn.classList.add("hidden");
      runBtn.classList.remove("hidden");
      retryBtn.disabled = !activeJob;
      syncBtn.disabled = !activeJob;
      startSelect.disabled = false;
    }
  }

  async function syncExistingChatImages() {
    if (!activeJob || running) return;
    running = true;
    paused = false;
    runBtn.disabled = true;
    retryBtn.disabled = true;
    syncBtn.disabled = true;
    startSelect.disabled = true;

    try {
      const startIdx = Number(startSelect.value) || 0;
      const targetPanels = activeJob.panels.slice(startIdx);
      const allImgs = DOM.listGeneratedImages();

      if (allImgs.length === 0) {
        throw new Error(
          `Không tìm thấy ảnh nào (>= 384px) trong cuộc chat ${providerLabel} hiện tại.`,
        );
      }

      // If user uploaded a style reference at the top of the chat, taking the latest N images skips it cleanly
      const imgsToUpload =
        allImgs.length > targetPanels.length
          ? allImgs.slice(-targetPanels.length)
          : allImgs;

      let uploaded = 0;
      for (let i = 0; i < imgsToUpload.length; i++) {
        const panel = targetPanels[i];
        setStatus(
          `Đang tải ảnh có sẵn ${i + 1}/${imgsToUpload.length} cho Khung #${panel.panelNumber}...`,
        );
        const base64 = await DOM.extractImageBase64(imgsToUpload[i]);
        await uploadToStoryCanvas(panel, base64);
        uploaded++;
      }

      setStatus(
        `Đã đẩy xong ${uploaded} ảnh từ cuộc chat lên Storage. Quay lại tab Pengu để Render Comic PNG.`,
        "ok",
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), "err");
    } finally {
      running = false;
      runBtn.disabled = !activeJob;
      retryBtn.disabled = !activeJob;
      syncBtn.disabled = !activeJob;
      startSelect.disabled = false;
    }
  }

  runBtn.addEventListener("click", () => void runSequence(false));
  retryBtn.addEventListener("click", () => void runSequence(true));
  syncBtn.addEventListener("click", () => void syncExistingChatImages());
  pauseBtn.addEventListener("click", () => {
    paused = true;
    setStatus("Đang tạm dừng...");
  });

  pasteBtn.addEventListener("click", async () => {
    try {
      const text = await navigator.clipboard.readText();
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.panels)) {
        throw new Error(
          "Clipboard không chứa gói JSON hợp lệ từ Pengu.",
        );
      }
      chrome.storage.local.set({ [STORAGE_KEY_JOB]: parsed });
      renderJob(parsed);
      showCard();
    } catch (err) {
      setStatus(
        `Không đọc được JSON: ${err instanceof Error ? err.message : String(err)}`,
        "err",
      );
    }
  });

  // Load saved job + theme on startup
  chrome.storage.local.get([STORAGE_KEY_JOB, STORAGE_KEY_THEME], (res) => {
    if (res && res[STORAGE_KEY_THEME] === "paper") {
      applyTheme(true);
    }
    if (res && res[STORAGE_KEY_JOB]) {
      const savedJob = res[STORAGE_KEY_JOB];
      renderJob(savedJob);
      if (
        savedJob.autoStart &&
        savedJob._dispatchedAt &&
        Date.now() - savedJob._dispatchedAt < 120000
      ) {
        showCard();
        maybeAutoStartAgentBatch(savedJob);
      }
    }
  });

  let lastRenderedStamp = 0;
  let lastAutoStartedStamp = 0;

  async function waitForGeminiReady(maxWaitMs = 15000) {
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      try {
        if (typeof DOM.findPromptBox === "function" && DOM.findPromptBox()) {
          return true;
        }
        const editable = document.querySelector(
          'div[contenteditable="true"], textarea, rich-textarea [contenteditable="true"]',
        );
        if (editable) return true;
      } catch {
        // keep waiting
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    return false;
  }

  function handleIncomingJob(job) {
    if (!job || !Array.isArray(job.panels) || job.panels.length === 0) return;
    const stamp = job._dispatchedAt || 0;
    if (stamp && stamp === lastRenderedStamp) {
      // Already handled via storage.onChanged or runtime.onMessage
      return;
    }
    lastRenderedStamp = stamp;
    renderJob(job);
    showCard();
    maybeAutoStartAgentBatch(job);
  }

  function maybeAutoStartAgentBatch(job) {
    if (!job || !job.autoStart || !job._dispatchedAt) return;
    if (job._dispatchedAt === lastAutoStartedStamp) return;
    if (running) return;
    lastAutoStartedStamp = job._dispatchedAt;

    setStatus(
      `Nhận lệnh tự động từ Pengu Agent (${job.panels?.length || 0} khung). Tự động bắt đầu vẽ sau 3 giây...`,
    );
    window.setTimeout(async () => {
      if (running || !activeJob || activeJob._dispatchedAt !== job._dispatchedAt) {
        return;
      }
      setStatus("Đang chờ ô nhập prompt trên Gemini sẵn sàng...");
      await waitForGeminiReady(15000);
      if (!running && activeJob && activeJob._dispatchedAt === job._dispatchedAt) {
        void runSequence(false);
      }
    }, 3000);
  }

  // Live sync theme & job via chrome.storage.onChanged (works even if sendMessage missed!)
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    if (changes[STORAGE_KEY_THEME]) {
      applyTheme(changes[STORAGE_KEY_THEME].newValue === "paper");
    }
    if (changes[STORAGE_KEY_JOB]?.newValue) {
      handleIncomingJob(changes[STORAGE_KEY_JOB].newValue);
    }
  });

  // Receive live job dispatch from StoryCanvas tab or Agent SSE Bridge
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "SC_JOB_UPDATED" && msg.payload) {
      handleIncomingJob(msg.payload);
    }
  });
})();
