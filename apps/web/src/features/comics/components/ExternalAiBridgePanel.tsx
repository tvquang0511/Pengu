"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { API_BASE_URL, apiClient, type ComicPanelDetail } from "@/lib/api";
import { StudioButton } from "@/shared/ui/primitives";
import { useExternalAiTools } from "../hooks/useExternalAiTools";
import { AiToolsConfigPanel } from "./AiToolsConfigPanel";
import { BatchUploadDropzone } from "./BatchUploadDropzone";

interface ExternalAiBridgePanelProps {
  comicId: string;
  versionId: string;
  panels: ComicPanelDetail[];
  onUploaded: () => Promise<void>;
}

export function ExternalAiBridgePanel({
  comicId,
  versionId,
  panels,
  onUploaded,
}: ExternalAiBridgePanelProps) {
  const toast = useToast();
  const {
    tools,
    selectedTool,
    setSelectedToolId,
    addTool,
    removeTool,
    resetDefaults,
    defaultCount,
  } = useExternalAiTools();

  const [showConfig, setShowConfig] = useState(false);
  const [copyingPrompt, setCopyingPrompt] = useState(false);
  const [dispatchingExt, setDispatchingExt] = useState(false);
  const [includeTextInImage, setIncludeTextInImage] = useState(false);

  async function handleDispatchToExtension() {
    setDispatchingExt(true);
    try {
      const payload = await apiClient.getVersionExtensionJob(
        comicId,
        versionId,
        includeTextInImage,
      );
      const targetProvider =
        selectedTool?.id === "chatgpt-image" ? "chatgpt" : "gemini";
      const resolvedApiBase = API_BASE_URL.replace(/\/+$/, "");
      const dispatchPayload = {
        ...payload,
        apiBaseUrl: resolvedApiBase,
        styleReferenceUrl: payload.styleReferenceUrl
          ? payload.styleReferenceUrl.replace(
              /^https?:\/\/[^/]+\/api\/v1/i,
              resolvedApiBase,
            )
          : null,
        targetProvider,
      };
      await navigator.clipboard
        .writeText(JSON.stringify(dispatchPayload))
        .catch(() => undefined);

      const acked = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => {
          window.removeEventListener("message", onAck);
          resolve(false);
        }, 1200);

        function onAck(event: MessageEvent) {
          if (
            event.source === window &&
            event.data?.type === "STORYCANVAS_EXTENSION_ACK"
          ) {
            clearTimeout(timer);
            window.removeEventListener("message", onAck);
            resolve(Boolean(event.data.ok));
          }
        }

        window.addEventListener("message", onAck);
        window.postMessage(
          { type: "STORYCANVAS_EXTENSION_JOB", payload: dispatchPayload },
          "*",
        );
      });

      if (acked) {
        toast.success(
          `Đã đẩy gói ${payload.panels.length} khung sang Chrome Extension.`,
          `Chuyển sang tab ${targetProvider === "chatgpt" ? "ChatGPT" : "Gemini Pro"} và bấm Bắt đầu vẽ trên bảng nổi góc phải.`,
        );
      } else {
        toast.info(
          `Đã copy JSON ${payload.panels.length} khung vào clipboard.`,
          "Nếu bạn vừa cài hoặc reload Extension, hãy bấm F5 tải lại trang Pengu này 1 lần (hoặc bấm Dán JSON trên bảng nổi góc phải).",
        );
      }
    } catch (error) {
      toast.fromError(error, "Không lấy được gói Extension Job");
    } finally {
      setDispatchingExt(false);
    }
  }

  async function handleCopyMasterPrompt(openExternal = false) {
    setCopyingPrompt(true);
    try {
      const res = await apiClient.getVersionBatchPrompt(
        comicId,
        versionId,
        includeTextInImage,
      );
      await navigator.clipboard.writeText(res.masterPrompt);
      if (openExternal && selectedTool?.url) {
        window.open(selectedTool.url, "_blank", "noopener,noreferrer");
        toast.success(
          `Đã copy Master Prompt (${res.totalPanels} khung) & mở ${selectedTool.name}.`,
          "Nhấn Ctrl+V vào ô chat để vẽ lần lượt từng khung.",
        );
      } else {
        toast.success(
          `Đã copy Master Prompt (${res.totalPanels} khung).`,
          `Dán vào ${selectedTool?.name ?? "AI tạo ảnh"} để vẽ Panel 1 → ${res.totalPanels}.`,
        );
      }
    } catch (error) {
      toast.fromError(error, "Không lấy được Master Prompt");
    } finally {
      setCopyingPrompt(false);
    }
  }

  return (
    <div className="grid gap-4">
      <label className="inline-flex cursor-pointer items-center gap-2.5 border border-hairline bg-canvas px-3.5 py-2.5 text-xs text-ink">
        <input
          type="checkbox"
          checked={includeTextInImage}
          onChange={(e) => setIncludeTextInImage(e.target.checked)}
          className="h-4 w-4 accent-[var(--accent)]"
        />
        <span>
          <strong>Để AI vẽ luôn chữ tiếng Việt vào ảnh</strong>{" "}
          <span className="text-ink-secondary">
            (đưa lời dẫn vào prompt Gemini / ChatGPT — vẽ xong có thể bỏ qua
            chèn chữ ở bước Render)
          </span>
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        <StudioButton
          disabled={dispatchingExt}
          onClick={() => void handleDispatchToExtension()}
        >
          {dispatchingExt
            ? "Đang gửi..."
            : selectedTool?.id === "chatgpt-image"
              ? "Đẩy sang ChatGPT Extension"
              : "Đẩy sang Gemini Extension"}
        </StudioButton>
        <StudioButton
          variant="secondary"
          disabled={copyingPrompt}
          onClick={() => void handleCopyMasterPrompt(true)}
        >
          {copyingPrompt
            ? "Đang tạo..."
            : `Copy Prompt & Mở ${selectedTool?.name ?? "Gemini Pro"} ↗`}
        </StudioButton>
        <StudioButton
          variant="secondary"
          disabled={copyingPrompt}
          onClick={() => void handleCopyMasterPrompt(false)}
        >
          Chỉ Copy Prompt
        </StudioButton>
        <StudioButton
          variant="secondary"
          onClick={() => setShowConfig((v) => !v)}
        >
          Cấu hình ({tools.length})
        </StudioButton>
      </div>

      {/* Tool selector pills matching prototype Comics.tsx line 92 */}
      <div className="flex flex-wrap gap-2">
        {tools.map((tool) => {
          const active = tool.id === selectedTool?.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setSelectedToolId(tool.id)}
              title={tool.tip}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold transition ${
                active
                  ? "border-vermilion bg-vermilion-soft text-ink"
                  : "border-hairline bg-transparent text-ink hover:bg-canvas"
              }`}
            >
              {tool.name} ↗
            </button>
          );
        })}
      </div>

      {selectedTool?.tip && (
        <p className="text-ink-secondary">
          <strong className="text-ink">{selectedTool.name}:</strong>{" "}
          {selectedTool.tip} (
          <a
            href={selectedTool.url}
            target="_blank"
            rel="noreferrer"
            className="font-mono underline decoration-hairline hover:text-vermilion"
          >
            {selectedTool.url}
          </a>
          )
        </p>
      )}

      {showConfig && (
        <AiToolsConfigPanel
          tools={tools}
          defaultCount={defaultCount}
          onAdd={addTool}
          onRemove={removeTool}
          onResetDefaults={resetDefaults}
        />
      )}

      <BatchUploadDropzone panels={panels} onUploaded={onUploaded} />
    </div>
  );
}
