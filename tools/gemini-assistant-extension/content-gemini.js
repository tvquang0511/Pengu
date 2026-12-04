/**
 * StoryCanvas Gemini Assistant — Shadow DOM Floating Widget on gemini.google.com
 * Runs inside the user's real, already-signed-in Chrome browser.
 * Handles sequential panel prompting with natural jitter delays (6-10s),
 * safe pause on any challenge/text-only reply, and direct upload to StoryCanvas -> MinIO.
 */

(() => {
  const STORAGE_KEY_JOB = "storycanvas.activeJob";
  const DOM = window.SCGeminiDom;
  if (!DOM) return;

  let activeJob = null;
  let running = false;
  let paused = false;
  let currentIndex = 0;

  // --- Mount isolated Shadow DOM Widget ---
  const host = document.createElement("div");
  host.id = "storycanvas-gemini-assistant-root";
  host.style.cssText =
    "position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:system-ui,-apple-system,Segoe UI,sans-serif;";
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      .fab {
        background: #4f46e5; color: #fff; border: none; border-radius: 999px;
        padding: 10px 16px; font-size: 12px; font-weight: 700; cursor: pointer;
        box-shadow: 0 8px 24px rgba(79,70,229,0.35); display: flex; align-items: center; gap: 6px;
      }
      .fab:hover { background: #4338ca; }
      .card {
        width: 340px; background: #ffffff; color: #18181b; border: 1px solid #e4e4e7;
        border-radius: 16px; box-shadow: 0 16px 40px rgba(0,0,0,0.18); overflow: hidden;
      }
      .header {
        background: #4f46e5; color: #fff; padding: 10px 14px;
        display: flex; align-items: center; justify-content: space-between;
      }
      .header-title { font-size: 12px; font-weight: 700; }
      .min-btn {
        background: rgba(255,255,255,0.2); color: #fff; border: none;
        border-radius: 6px; padding: 2px 8px; font-size: 11px; cursor: pointer;
      }
      .body { padding: 12px 14px; font-size: 12px; }
      .title { font-weight: 700; font-size: 12px; color: #18181b; margin-bottom: 4px; }
      .sub { font-size: 11px; color: #71717a; margin-bottom: 10px; }
      .row { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
      select {
        flex: 1; padding: 5px 8px; border-radius: 8px; border: 1px solid #d4d4d8;
        font-size: 11px; background: #fafafa;
      }
      .btn {
        border: none; border-radius: 8px; padding: 7px 10px; font-size: 11px;
        font-weight: 600; cursor: pointer; transition: opacity 0.15s;
      }
      .btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .btn-primary { background: #4f46e5; color: #fff; flex: 1; }
      .btn-warn { background: #dc2626; color: #fff; flex: 1; }
      .btn-ghost { background: #f4f4f5; color: #27272a; border: 1px solid #e4e4e7; }
      .status-box {
        margin-top: 8px; padding: 8px 10px; border-radius: 10px;
        background: #f4f4f5; font-size: 11px; line-height: 1.45; color: #27272a;
        max-height: 92px; overflow-y: auto;
      }
      .status-ok { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
      .status-err { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
      .hidden { display: none !important; }
    </style>

    <button id="fab" class="fab">✨ StoryCanvas Trợ Lý</button>

    <div id="card" class="card hidden">
      <div class="header">
        <span class="header-title">✨ StoryCanvas Gemini Assistant</span>
        <button id="minBtn" class="min-btn">Thu gọn</button>
      </div>
      <div class="body">
        <div id="jobTitle" class="title">Chưa có bộ Comic nào</div>
        <div id="jobMeta" class="sub">Bấm "🚀 Đẩy sang Gemini Extension" ở StoryCanvas hoặc dán JSON.</div>

        <div class="row">
          <label style="font-size:11px;color:#52525b;">Từ khung:</label>
          <select id="startSelect"></select>
        </div>

        <div class="row">
          <button id="runBtn" class="btn btn-primary" disabled>▶ Bắt đầu vẽ</button>
          <button id="pauseBtn" class="btn btn-warn hidden">⏸ Tạm dừng</button>
          <button id="retryBtn" class="btn btn-ghost" title="Vẽ lại riêng khung đang chọn" disabled>↻ 1 khung</button>
          <button id="pasteBtn" class="btn btn-ghost" title="Dán JSON thủ công từ clipboard">📋 JSON</button>
        </div>

        <div id="statusBox" class="status-box">Sẵn sàng. Mở 1 cuộc chat mới trên Gemini Pro rồi bấm Bắt đầu.</div>
      </div>
    </div>
  `;

  const $ = (id) => shadow.getElementById(id);
  const fab = $("fab");
  const card = $("card");
  const minBtn = $("minBtn");
  const jobTitleEl = $("jobTitle");
  const jobMetaEl = $("jobMeta");
  const startSelect = $("startSelect");
  const runBtn = $("runBtn");
  const pauseBtn = $("pauseBtn");
  const retryBtn = $("retryBtn");
  const pasteBtn = $("pasteBtn");
  const statusBox = $("statusBox");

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
        'Bấm "🚀 Đẩy sang Gemini Extension" ở StoryCanvas hoặc dán JSON.';
      startSelect.innerHTML = "";
      runBtn.disabled = true;
      retryBtn.disabled = true;
      return;
    }

    jobTitleEl.textContent = job.comicTitle || "Bộ Comic StoryCanvas";
    jobMetaEl.textContent = `${job.panels.length} khung • Style: ${job.artStyleName || "Mặc định"} (Nghỉ tự nhiên 6–10s/khung)`;

    startSelect.innerHTML = job.panels
      .map(
        (p, idx) =>
          `<option value="${idx}">Khung #${p.panelNumber}${p.narration ? ` — ${p.narration.slice(0, 26)}...` : ""}</option>`,
      )
      .join("");
    currentIndex = 0;
    runBtn.disabled = false;
    retryBtn.disabled = false;
    setStatus(
      `Đã nạp ${job.panels.length} khung! Hãy mở 1 cuộc chat mới trên Gemini (có thể đính kèm 1 ảnh mẫu nếu muốn) rồi bấm "▶ Bắt đầu vẽ".`,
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
          imageBase64,
          fileName: `gemini-panel-${panel.panelNumber}.png`,
        },
        (resp) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          if (!resp || !resp.ok) {
            reject(new Error(resp?.error || "Upload về StoryCanvas thất bại"));
            return;
          }
          resolve(resp.data);
        },
      );
    });
  }

  async function runSinglePanel(idx) {
    const panel = activeJob.panels[idx];
    const [minPre, maxPre] = activeJob.pacing?.beforeSubmitDelayMs || [800, 1500];
    const timeoutMs = activeJob.pacing?.generationTimeoutMs || 90000;

    if (DOM.isSignedOutOrChallenge()) {
      throw new Error(
        "Trang Gemini chưa sẵn sàng hoặc đang yêu cầu đăng nhập/xác minh. Đã tạm dừng an toàn.",
      );
    }

    const prevCount = DOM.listGeneratedImages().length;
    setStatus(`Đang điền prompt Khung #${panel.panelNumber}...`);
    const textbox = DOM.fillPrompt(panel.turnPrompt);

    const preDelay = randomBetween(minPre, maxPre);
    await new Promise((r) => setTimeout(r, preDelay));
    if (paused) return false;

    DOM.clickSend(textbox);

    // Wait for new image + streaming finish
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
        `Đang chờ Gemini vẽ Khung #${panel.panelNumber}/${activeJob.panels.length} (${elapsedSec}s)...`,
      );

      if (curCount > prevCount && !streaming) {
        await new Promise((r) => setTimeout(r, 1800));
        setStatus(`Đang đẩy Khung #${panel.panelNumber} lên MinIO...`);
        const base64 = await DOM.extractLatestImageBase64();
        await uploadToStoryCanvas(panel, base64);
        setStatus(
          `✓ Đã lưu Khung #${panel.panelNumber}/${activeJob.panels.length} vào MinIO!`,
          "ok",
        );
        return true;
      }

      await new Promise((r) => setTimeout(r, 1000));
    }

    throw new Error(
      `Hết ${Math.round(timeoutMs / 1000)}s mà Khung #${panel.panelNumber} chưa ra ảnh (có thể Gemini trả lời bằng chữ). Kiểm tra lại rồi bấm "↻ 1 khung" hoặc "▶ Bắt đầu vẽ".`,
    );
  }

  async function runSequence(singleOnly = false) {
    if (!activeJob || running) return;
    running = true;
    paused = false;
    runBtn.classList.add("hidden");
    pauseBtn.classList.remove("hidden");
    retryBtn.disabled = true;
    startSelect.disabled = true;

    const startIdx = Number(startSelect.value) || 0;
    const endIdx = singleOnly ? startIdx : activeJob.panels.length - 1;
    const [minBetween, maxBetween] =
      activeJob.pacing?.betweenPanelsDelayMs || [6000, 10000];

    try {
      for (let i = startIdx; i <= endIdx; i++) {
        currentIndex = i;
        startSelect.value = String(i);
        const ok = await runSinglePanel(i);
        if (!ok || paused) {
          setStatus(
            `⏸ Đã tạm dừng tại Khung #${activeJob.panels[i].panelNumber}. Bấm "▶ Bắt đầu vẽ" để chạy tiếp.`,
          );
          break;
        }

        if (i < endIdx) {
          const nextNum = activeJob.panels[i + 1].panelNumber;
          const delayMs = randomBetween(minBetween, maxBetween);
          const continued = await sleepCountdown(
            delayMs,
            `✓ Xong Khung #${activeJob.panels[i].panelNumber}. Nghỉ tự nhiên trước Khung #${nextNum}`,
          );
          if (!continued) {
            startSelect.value = String(i + 1);
            setStatus(
              `⏸ Đã tạm dừng trước Khung #${nextNum}. Bấm "▶ Bắt đầu vẽ" để chạy tiếp.`,
            );
            break;
          }
        } else if (!singleOnly) {
          setStatus(
            `🎉 Hoàn tất toàn bộ ${activeJob.panels.length} khung! Quay lại tab StoryCanvas bấm Render Comic PNG ngay.`,
            "ok",
          );
        }
      }
    } catch (err) {
      setStatus(
        `⚠️ ${err instanceof Error ? err.message : String(err)}`,
        "err",
      );
    } finally {
      running = false;
      paused = false;
      pauseBtn.classList.add("hidden");
      runBtn.classList.remove("hidden");
      retryBtn.disabled = !activeJob;
      startSelect.disabled = false;
    }
  }

  runBtn.addEventListener("click", () => void runSequence(false));
  retryBtn.addEventListener("click", () => void runSequence(true));
  pauseBtn.addEventListener("click", () => {
    paused = true;
    setStatus("Đang tạm dừng...");
  });

  pasteBtn.addEventListener("click", async () => {
    try {
      const text = await navigator.clipboard.readText();
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.panels)) {
        throw new Error("Clipboard không chứa gói JSON hợp lệ từ StoryCanvas.");
      }
      chrome.storage.local.set({ [STORAGE_KEY_JOB]: parsed });
      renderJob(parsed);
      showCard();
    } catch (err) {
      setStatus(
        `⚠️ Không đọc được JSON: ${err instanceof Error ? err.message : String(err)}`,
        "err",
      );
    }
  });

  // Load saved job on startup
  chrome.storage.local.get([STORAGE_KEY_JOB], (res) => {
    if (res && res[STORAGE_KEY_JOB]) {
      renderJob(res[STORAGE_KEY_JOB]);
    }
  });

  // Receive live job dispatch from StoryCanvas tab
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "SC_JOB_UPDATED" && msg.payload) {
      renderJob(msg.payload);
      showCard();
    }
  });
})();
