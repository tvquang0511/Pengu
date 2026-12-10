/**
 * StoryCanvas Web AI Assistant — Background Service Worker (Manifest V3)
 * 1) Stores dispatched Comic jobs from localhost:3000 in chrome.storage.local
 * 2) Focuses an open Gemini or ChatGPT tab (or opens the requested provider)
 * 3) Proxies POST /panels/:id/upload-asset to localhost:4000 (avoids HTTPS->HTTP mixed content)
 */

const STORAGE_KEY_JOB = "storycanvas.activeJob";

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

  return false;
});
