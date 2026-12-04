"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, type ComicPanelDetail } from "@/lib/api";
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

      // Wait briefly to see if the Chrome Extension content script acknowledges receipt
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
          `Đã đẩy gói ${payload.panels.length} khung sang Chrome Extension!`,
          "Chuyển sang tab Gemini Pro và bấm '▶ Bắt đầu vẽ' trên bảng nổi góc phải.",
        );
      } else {
        toast.info(
          `Đã copy JSON ${payload.panels.length} khung vào clipboard!`,
          "Nếu chưa cài Extension, vào chrome://extensions -> Load unpacked thư mục tools/gemini-assistant-extension (hoặc bấm nút 📋 JSON trên bảng nổi).",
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
          `Đã copy Master Prompt (${res.totalPanels} khung) & mở ${selectedTool.name}!`,
          "Chỉ cần nhấn Ctrl+V vào ô chat (có thể đính kèm thêm 1 ảnh mẫu) để vẽ lần lượt.",
        );
      } else {
        toast.success(
          `Đã copy Master Prompt (${res.totalPanels} khung)!`,
          `Dán vào ${selectedTool?.name ?? "AI tạo ảnh"} để vẽ lần lượt Panel 1 → ${res.totalPanels}.`,
        );
      }
    } catch (error) {
      toast.fromError(error, "Không lấy được Master Prompt");
    } finally {
      setCopyingPrompt(false);
    }
  }

  return (
    <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/70 via-white to-violet-50/50 p-4 shadow-sm dark:border-indigo-900/60 dark:from-indigo-950/30 dark:via-zinc-900 dark:to-violet-950/20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
            ✨ Cầu nối AI Web tạo ảnh (0đ) &amp; Tải hàng loạt
          </h3>
          <p className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
            Chọn bất kỳ AI web nào bạn hay dùng → Copy Master Prompt &amp; Mở → vẽ cả bộ → kéo-thả ảnh vào khung dưới.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={dispatchingExt}
            onClick={() => void handleDispatchToExtension()}
            className="rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50"
            title="Đẩy trọn bộ kịch bản từng khung sang Chrome Extension Trợ Lý (chạy ngay trên Chrome thật của bạn)"
          >
            {dispatchingExt
              ? "Đang gửi..."
              : "🚀 Đẩy sang Gemini Extension"}
          </button>
          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-zinc-900 dark:text-indigo-300"
          >
            ⚙ Cấu hình AI Tools ({tools.length})
          </button>
          <button
            type="button"
            disabled={copyingPrompt}
            onClick={() => void handleCopyMasterPrompt(false)}
            className="rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-800 dark:bg-zinc-900 dark:text-indigo-300"
          >
            📋 Chỉ Copy Prompt
          </button>
          <button
            type="button"
            disabled={copyingPrompt}
            onClick={() => void handleCopyMasterPrompt(true)}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {copyingPrompt
              ? "Đang tạo..."
              : `📋 Copy Prompt & Mở ${selectedTool?.name ?? "AI"} ↗`}
          </button>
        </div>
      </div>

      {/* Tool selector pills */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {tools.map((tool) => {
          const active = tool.id === selectedTool?.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setSelectedToolId(tool.id)}
              title={tool.tip}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                active
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "border border-zinc-200 bg-white text-zinc-700 hover:border-indigo-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
              }`}
            >
              {tool.name}
            </button>
          );
        })}
      </div>

      {selectedTool?.tip && (
        <p className="mt-2 text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
          💡 <strong>{selectedTool.name}:</strong> {selectedTool.tip} (
          <a
            href={selectedTool.url}
            target="_blank"
            rel="noreferrer"
            className="underline"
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
    </section>
  );
}
