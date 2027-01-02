/**
 * StoryCanvas Web AI Assistant — Background Service Worker (Manifest V3)
 * 1) Stores dispatched Comic jobs from localhost:3000 in chrome.storage.local
 * 2) Focuses an open Gemini or ChatGPT tab (or opens the requested provider)
 * 3) Proxies POST /panels/:id/upload-asset to localhost:4000 (avoids HTTPS->HTTP mixed content)
 */

const STORAGE_KEY_JOB = "storycanvas.activeJob";
const STORAGE_KEY_API_BASE = "storycanvas.apiBaseUrl";
const DEFAULT_API_BASE = "http://localhost:4000/api/v1";
const ALARM_POLL_NAME = "pengu-agent-extension-poll";

let sseAbortController = null;
let lastDispatchedRunKey = "";

async function getApiBaseUrl() {
  try {
    const res = await chrome.storage.local.get([STORAGE_KEY_API_BASE]);
    const saved = res?.[STORAGE_KEY_API_BASE];
    if (typeof saved === "string" && saved.trim()) {
      return saved.trim().replace(/\/+$/, "");
    }
  } catch {
    // fallback to default
  }
  return DEFAULT_API_BASE;
}

async function pollPendingAgentJob() {
  const base = await getApiBaseUrl();
  try {
    const res = await fetch(`${base}/agent/extension/pending-job`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return;
    const data = await res.json();
    const job = data?.job;
    if (job && Array.isArray(job.panels) && job.panels.length > 0) {
      const key = `${job.agentRunId || job.versionId}:${job.panels.length}:${job.dispatchedAt || 0}`;
      if (key !== lastDispatchedRunKey) {
        lastDispatchedRunKey = key;
        await handleDispatchJob(job);
      }
    }
  } catch {
    // Backend may be offline locally; silently retry on next alarm
  }
}

async function connectExtensionStream() {
  if (sseAbortController) return;
  const base = await getApiBaseUrl();
  const controller = new AbortController();
  sseAbortController = controller;

  try {
    const res = await fetch(`${base}/agent/extension/stream`, {
      method: "GET",
      headers: { Accept: "text/event-stream" },
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      sseAbortController = null;
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() || "";

      for (const chunk of chunks) {
        const lines = chunk.split("\n");
        let eventType = "message";
        let dataStr = "";
        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataStr += line.slice(5).trim();
          }
        }
        if ((eventType === "extension_job" || dataStr.includes('"panels"')) && dataStr) {
          try {
            const job = JSON.parse(dataStr);
            if (job && Array.isArray(job.panels) && job.panels.length > 0) {
              lastDispatchedRunKey = `${job.agentRunId || job.versionId}:${job.panels.length}:${job.dispatchedAt || Date.now()}`;
              await handleDispatchJob(job);
            }
          } catch {
            // ignore malformed chunk
          }
        }
      }
    }
  } catch {
    // Connection closed or backend offline; alarm will reconnect
  } finally {
    sseAbortController = null;
  }
}

function ensureAgentBridgeAlarms() {
  try {
    chrome.alarms.create(ALARM_POLL_NAME, { periodInMinutes: 0.5 });
  } catch {
    // ignore
  }
  void connectExtensionStream();
  void pollPendingAgentJob();
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAgentBridgeAlarms();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAgentBridgeAlarms();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm?.name === ALARM_POLL_NAME) {
    void connectExtensionStream();
    void pollPendingAgentJob();
  }
});

// Bootstrap immediately when Service Worker loads
ensureAgentBridgeAlarms();

const PROVIDER_URLS = {
  gemini: {
    patterns: ["https://gemini.google.com/*"],
    openUrl: "https://gemini.google.com/app",
  },
  chatgpt: {
    patterns: ["https://chatgpt.com/*", "https://chat.openai.com/*"],
    openUrl: "https://chatgpt.com/",
  },
};

async function handleDispatchJob(payload) {
  const stampedPayload = {
    ...payload,
    _dispatchedAt: Date.now(),
  };

  if (payload?.apiBaseUrl) {
    await chrome.storage.local.set({
      [STORAGE_KEY_API_BASE]: String(payload.apiBaseUrl).replace(/\/+$/, ""),
    });
  }
  await chrome.storage.local.set({ [STORAGE_KEY_JOB]: stampedPayload });

  const preferred =
    stampedPayload?.targetProvider === "chatgpt" ? "chatgpt" : "gemini";
  const target = PROVIDER_URLS[preferred];

  const tabs = await chrome.tabs.query({ url: target.patterns });
  if (tabs.length > 0 && tabs[0].id) {
    const tab = tabs[0];
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    try {
      await chrome.tabs.sendMessage(tab.id, {
        type: "SC_JOB_UPDATED",
        payload: stampedPayload,
      });
    } catch {
      // Tab may have been open before extension install/reload — storage.onChanged or refresh will pick it up
    }
  } else {
    await chrome.tabs.create({ url: target.openUrl });
  }

  return { ok: true, targetProvider: preferred };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "SC_DISPATCH_JOB") {
    handleDispatchJob(message.payload)
      .then((res) => sendResponse(res))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    return true;
  }

  if (message.type === "SC_UPLOAD_PANEL_IMAGE") {
    const {
      apiBaseUrl,
      panelId,
      panelNumber,
      imageBase64,
      fileName,
      providerName,
    } = message;
    const base = (apiBaseUrl || "http://localhost:4000/api/v1").replace(
      /\/+$/,
      "",
    );
    const url = `${base}/panels/${encodeURIComponent(panelId)}/upload-asset`;
    const prefix = providerName || "webai";

    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageBase64,
        mimeType: "image/png",
        fileName: fileName || `${prefix}-panel-${panelNumber}.png`,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const text = await res.text().catch(() => res.statusText);
          throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
        }
        const data = await res.json();
        sendResponse({ ok: true, data });
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        sendResponse({
          ok: false,
          error: `Upload lỗi (${url}): ${msg}`,
        });
      });

    return true;
  }

  if (
    message.type === "SC_FETCH_STYLE_REF" ||
    message.type === "SC_FETCH_IMAGE_BASE64"
  ) {
    const targetUrl = message.url || message.styleReferenceUrl;
    fetch(targetUrl, { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const contentType = res.headers.get("content-type") || "image/png";
        const bytes = new Uint8Array(await res.arrayBuffer());
        let binary = "";
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
        }
        const base64 = btoa(binary);
        sendResponse({ ok: true, dataUrl: `data:${contentType};base64,${base64}` });
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        sendResponse({
          ok: false,
          error: `Tải ảnh lỗi (${(targetUrl || "").slice(0, 70)}): ${msg}`,
        });
      });
    return true;
  }

  if (message.type === "SC_REPORT_EXTENSION_ISSUE" && message.agentRunId) {
    const base = (message.apiBaseUrl || DEFAULT_API_BASE).replace(/\/+$/, "");
    fetch(
      `${base}/agent/extension/runs/${encodeURIComponent(message.agentRunId)}/report`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message.error || "Extension paused" }),
      },
    )
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  return false;
});
