/**
 * Resilient DOM helpers for gemini.google.com/app.
 * Isolated in one file so UI selector updates only need edits here.
 */

window.SCGeminiDom = (() => {
  const TEXTBOX_SELECTORS = [
    'div[contenteditable="true"][role="textbox"]',
    'rich-textarea div[contenteditable="true"]',
    'textarea[aria-label*="prompt" i]',
  ];

  const SEND_SELECTORS = [
    'button[aria-label*="Send" i]',
    'button[aria-label*="Gửi" i]',
    "button.send-button",
  ];

  const STOP_SELECTORS = [
    'button[aria-label*="Stop" i]',
    'button[aria-label*="Dừng" i]',
  ];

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
    if (/accounts\.google\.com|ServiceLogin|signin|challenge/i.test(location.href)) {
      return true;
    }
    const textbox = findFirstVisible(TEXTBOX_SELECTORS);
    return !textbox;
  }

  function isStreaming() {
    return Boolean(findFirstVisible(STOP_SELECTORS));
  }

  function listGeneratedImages() {
    const imgs = Array.from(document.querySelectorAll("img"));
    return imgs.filter((img) => {
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      if (w < 384 || h < 384) return false;
      const src = img.currentSrc || img.src || "";
      if (!src || src.includes("googleusercontent.com/a/")) return false;
      return isVisible(img);
    });
  }

  function fillPrompt(text) {
    const textbox = findFirstVisible(TEXTBOX_SELECTORS);
    if (!textbox) {
      throw new Error("Không tìm thấy ô nhập prompt trên trang Gemini.");
    }
    textbox.focus();
    if (textbox.tagName === "TEXTAREA") {
      textbox.value = text;
    } else {
      document.execCommand("selectAll", false);
      document.execCommand("insertText", false, text);
    }
    textbox.dispatchEvent(new Event("input", { bubbles: true }));
    return textbox;
  }

  function clickSend(textbox) {
    const sendBtn = findFirstVisible(SEND_SELECTORS);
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

  async function extractLatestImageBase64() {
    const imgs = listGeneratedImages();
    const latest = imgs[imgs.length - 1];
    if (!latest) {
      throw new Error("Không tìm thấy ảnh mới nào để tải lên StoryCanvas.");
    }

    const src = latest.currentSrc || latest.src;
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
      // Fallback to canvas drawImage below
    }

    const canvas = document.createElement("canvas");
    canvas.width = latest.naturalWidth || latest.width;
    canvas.height = latest.naturalHeight || latest.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");
    ctx.drawImage(latest, 0, 0);
    return canvas.toDataURL("image/png");
  }

  return {
    isSignedOutOrChallenge,
    isStreaming,
    listGeneratedImages,
    fillPrompt,
    clickSend,
    extractLatestImageBase64,
  };
})();
