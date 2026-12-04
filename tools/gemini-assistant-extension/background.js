/**
 * StoryCanvas Gemini Assistant — Background Service Worker (Manifest V3)
 * 1) Stores dispatched Comic jobs from localhost:3000 in chrome.storage.local
 * 2) Focuses or opens https://gemini.google.com/app
 * 3) Proxies POST /panels/:id/upload-asset to localhost:4000 (avoids HTTPS->HTTP mixed content)
 */

const STORAGE_KEY_JOB = "storycanvas.activeJob";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "SC_DISPATCH_JOB") {
    const payload = message.payload;
    chrome.storage.local.set({ [STORAGE_KEY_JOB]: payload }, async () => {
      try {
        const tabs = await chrome.tabs.query({
          url: "https://gemini.google.com/*",
        });
        if (tabs.length > 0 && tabs[0].id) {
          await chrome.tabs.update(tabs[0].id, { active: true });
          if (tabs[0].windowId) {
            await chrome.windows.update(tabs[0].windowId, { focused: true });
          }
          chrome.tabs
            .sendMessage(tabs[0].id, { type: "SC_JOB_UPDATED", payload })
            .catch(() => undefined);
        } else {
          await chrome.tabs.create({ url: "https://gemini.google.com/app" });
        }
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    });
    return true;
  }

  if (message.type === "SC_UPLOAD_PANEL_IMAGE") {
    const { apiBaseUrl, panelId, panelNumber, imageBase64, fileName } = message;
    const base = (apiBaseUrl || "http://localhost:4000/api/v1").replace(
      /\/+$/,
      "",
    );
    const url = `${base}/panels/${encodeURIComponent(panelId)}/upload-asset`;

    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageBase64,
        mimeType: "image/png",
        fileName: fileName || `gemini-panel-${panelNumber}.png`,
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
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    return true;
  }

  if (message.type === "SC_FETCH_STYLE_REF") {
    const { styleReferenceUrl } = message;
    fetch(styleReferenceUrl)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const reader = new FileReader();
        reader.onloadend = () =>
          sendResponse({ ok: true, dataUrl: String(reader.result || "") });
        reader.onerror = () =>
          sendResponse({ ok: false, error: "FileReader failed" });
        reader.readAsDataURL(blob);
      })
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    return true;
  }

  return false;
});
