/**
 * Bridge script injected on StoryCanvas Web (http://localhost:3000)
 * Listens for window.postMessage({ type: "STORYCANVAS_EXTENSION_JOB", payload })
 * and forwards it to the extension background service worker.
 */

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || typeof data !== "object") return;

  if (data.type === "STORYCANVAS_EXTENSION_PING") {
    window.postMessage(
      { type: "STORYCANVAS_EXTENSION_PONG", version: "1.2.0" },
      "*",
    );
    return;
  }

  if (data.type === "STORYCANVAS_EXTENSION_JOB" && data.payload) {
    try {
      chrome.runtime.sendMessage(
        { type: "SC_DISPATCH_JOB", payload: data.payload },
        (response) => {
          const runtimeErr = chrome.runtime.lastError?.message || null;
          window.postMessage(
            {
              type: "STORYCANVAS_EXTENSION_ACK",
              ok: Boolean(response && response.ok && !runtimeErr),
              error: response?.error || runtimeErr,
            },
            "*",
          );
        },
      );
    } catch (err) {
      window.postMessage(
        {
          type: "STORYCANVAS_EXTENSION_ACK",
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        },
        "*",
      );
    }
  }
});
