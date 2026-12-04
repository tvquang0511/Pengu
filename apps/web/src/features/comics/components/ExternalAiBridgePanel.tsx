"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, type ComicPanelDetail } from "@/lib/api";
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

  async function handleDispatchToExtension() {
    setDispatchingExt(true);
    try {
      const payload = await apiClient.getVersionExtensionJob(comicId, versionId);
      await navigator.clipboard
        .writeText(JSON.stringify(payload))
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
          { type: "STORYCANVAS_EXTENSION_JOB", payload },
          "*",
        );
      });

      if (acked) {
        toast.success(
          `Đã đẩy gói ${payload.panels.length} khung sang Chrome Extension.`,
          "Chuyển sang tab Gemini Pro và bấm Bắt đầu vẽ trên bảng nổi góc phải.",
        );
      } else {
        toast.info(
          `Đã copy JSON ${payload.panels.length} khung vào clipboard.`,
          "Nếu chưa cài Extension, vào chrome://extensions -> Load unpacked thư mục tools/gemini-assistant-extension.",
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
      const res = await apiClient.getVersionBatchPrompt(comicId, versionId);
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink">
            Đẩy sang Chrome Extension hoặc Copy Master Prompt sang Web AI
          </p>
          <p className="mt-0.5 text-[11px] text-ink-secondary">
            Chọn công cụ AI web → Copy Prompt &amp; Mở → vẽ cả bộ → kéo-thả ảnh
            vào khung bên dưới.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StudioButton
            size="sm"
            disabled={dispatchingExt}
            onClick={() => void handleDispatchToExtension()}
            title="Đẩy trọn bộ kịch bản từng khung sang Chrome Extension Trợ Lý"
          >
            {dispatchingExt ? "Đang gửi..." : "Đẩy sang Gemini Extension"}
          </StudioButton>
          <StudioButton
            variant="secondary"
            size="sm"
            disabled={copyingPrompt}
            onClick={() => void handleCopyMasterPrompt(true)}
          >
            {copyingPrompt
              ? "Đang tạo..."
              : `Copy Prompt & Mở ${selectedTool?.name ?? "AI"} ↗`}
          </StudioButton>
          <StudioButton
            variant="ghost"
            size="sm"
            disabled={copyingPrompt}
            onClick={() => void handleCopyMasterPrompt(false)}
          >
            Chỉ Copy Prompt
          </StudioButton>
          <StudioButton
            variant="ghost"
            size="sm"
            onClick={() => setShowConfig((v) => !v)}
          >
            Cấu hình ({tools.length})
          </StudioButton>
        </div>
      </div>

      {/* Tool selector pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {tools.map((tool) => {
          const active = tool.id === selectedTool?.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setSelectedToolId(tool.id)}
              title={tool.tip}
              className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition ${
                active
                  ? "border-vermilion bg-vermilion-soft text-ink"
                  : "border-hairline bg-canvas text-ink-secondary hover:border-line-strong hover:text-ink"
              }`}
            >
              {tool.name}
            </button>
          );
        })}
      </div>

      {selectedTool?.tip && (
        <p className="border-l-2 border-hairline pl-3 text-[11px] text-ink-secondary">
          <strong className="text-ink">{selectedTool.name}:</strong>{" "}
          {selectedTool.tip} (
          <a
            href={selectedTool.url}
            target="_blank"
            rel="noreferrer"
            className="font-mono underline decoration-hairline underline-offset-2 hover:text-vermilion"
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
