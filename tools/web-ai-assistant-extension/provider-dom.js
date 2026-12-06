/**
 * Multi-provider resilient DOM adapters for Web AI image generators:
 * - Google Gemini (gemini.google.com)
 * - ChatGPT (chatgpt.com / chat.openai.com)
 * Isolated in one file so adding new providers only requires adding a profile below.
 */

window.SCProviderDom = (() => {
  const PROFILES = {
    gemini: {
      id: "gemini",
      label: "GEMINI",
      authRegex: /accounts\.google\.com|ServiceLogin|signin|challenge/i,
      textboxSelectors: [
        'div[contenteditable="true"][role="textbox"]',
        'rich-textarea div[contenteditable="true"]',
        'textarea[aria-label*="prompt" i]',
      ],
      sendSelectors: [
        'button[aria-label*="Send" i]',
        'button[aria-label*="Gửi" i]',
        "button.send-button",
      ],
      stopSelectors: [
        'button[aria-label*="Stop" i]',
        'button[aria-label*="Dừng" i]',
      ],
      isIgnoredImageSrc: (src) => src.includes("googleusercontent.com/a/"),
    },
    chatgpt: {
      id: "chatgpt",
      label: "CHATGPT",
      authRegex: /auth\.openai\.com|\/auth\/login|challenge/i,
      textboxSelectors: [
        "#prompt-textarea",
        'div[contenteditable="true"]#prompt-textarea',
        'div[contenteditable="true"][data-virtualkeyboard="true"]',
        'textarea[name="prompt-textarea"]',
      ],
      sendSelectors: [
        'button[data-testid="send-button"]',
        'button[aria-label*="Send prompt" i]',
        'button[aria-label*="Gửi" i]',
      ],
      stopSelectors: [
        'button[data-testid="stop-button"]',
        'button[aria-label*="Stop streaming" i]',
        'button[aria-label*="Dừng" i]',
      ],
      isIgnoredImageSrc: (src) =>
        src.includes("gravatar.com") || src.includes("/profile"),
    },
  };

  function detectProvider() {
    const host = location.hostname.toLowerCase();
    if (host.includes("chatgpt.com") || host.includes("openai.com")) {
      return PROFILES.chatgpt;
    }
    return PROFILES.gemini;
  }

  const activeProfile = detectProvider();

  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.visibility !== "hidden" &&
      style.display !== "none"
    );
  }

  function findFirstVisible(selectors) {
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const el of nodes) {
        if (isVisible(el)) return el;
      }
    }
    return null;
  }

  function isSignedOutOrChallenge() {
    if (activeProfile.authRegex.test(location.href)) {
      return true;
    }
    const textbox = findFirstVisible(activeProfile.textboxSelectors);
    return !textbox;
  }

  function isStreaming() {
    return Boolean(findFirstVisible(activeProfile.stopSelectors));
  }

  function listGeneratedImages() {
    const imgs = Array.from(document.querySelectorAll("img"));
    return imgs.filter((img) => {
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if (w < 384 || h < 384) return false;
      const src = img.currentSrc || img.src || "";
      if (!src || activeProfile.isIgnoredImageSrc(src)) return false;
      return isVisible(img);
    });
  }

  function fillPrompt(text) {
    const textbox = findFirstVisible(activeProfile.textboxSelectors);
    if (!textbox) {
      throw new Error(
        `Không tìm thấy ô nhập prompt trên trang ${activeProfile.label}.`,
      );
    }
    textbox.focus();
    if (textbox.tagName === "TEXTAREA") {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        "value",
      )?.set;
      if (setter) setter.call(textbox, text);
      else textbox.value = text;
    } else {
      document.execCommand("selectAll", false);
      document.execCommand("insertText", false, text);
    }
    textbox.dispatchEvent(new Event("input", { bubbles: true }));
    return textbox;
  }

  function clickSend(textbox) {
    const sendBtn = findFirstVisible(activeProfile.sendSelectors);
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
      return;
    }
    if (textbox) {
      textbox.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          bubbles: true,
        }),
      );
    }
  }

  async function extractImageBase64(imgEl) {
    if (!imgEl) {
      throw new Error("Không tìm thấy ảnh để tải lên Pengu.");
    }

    const src = imgEl.currentSrc || imgEl.src;
    try {
      const res = await fetch(src, { credentials: "include" });
      if (res.ok) {
        const blob = await res.blob();
        return await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("FileReader failed"));
          reader.readAsDataURL(blob);
        });
      }
    } catch {
      // Try background worker fetch next (bypasses CDN CORS on googleusercontent / oaiusercontent)
    }

    if (src.startsWith("http")) {
      try {
        const bgResp = await new Promise((resolve) => {
          chrome.runtime.sendMessage(
            { type: "SC_FETCH_IMAGE_BASE64", url: src },
            (resp) => resolve(resp),
          );
        });
        if (bgResp?.ok && bgResp.dataUrl) {
          return bgResp.dataUrl;
        }
      } catch {
        // Fallback to canvas below
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = imgEl.naturalWidth || imgEl.width;
    canvas.height = imgEl.naturalHeight || imgEl.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");
    ctx.drawImage(imgEl, 0, 0);
    return canvas.toDataURL("image/png");
  }

  async function extractLatestImageBase64() {
    const imgs = listGeneratedImages();
    return extractImageBase64(imgs[imgs.length - 1]);
  }

  return {
    providerId: activeProfile.id,
    providerLabel: activeProfile.label,
    isSignedOutOrChallenge,
    isStreaming,
    listGeneratedImages,
    fillPrompt,
    clickSend,
    extractImageBase64,
    extractLatestImageBase64,
  };
})();
