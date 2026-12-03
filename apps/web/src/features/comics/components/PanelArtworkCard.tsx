"use client";

import { useState } from "react";
import { PanelUploadControls } from "@/components/studio/PanelUploadControls";
import { apiClient, type ComicPanelDetail } from "@/lib/api";

interface PanelArtworkCardProps {
  panel: ComicPanelDetail;
  regenerating: boolean;
  onRegenerate: (panel: ComicPanelDetail, promptOverride?: string) => Promise<void>;
  onSelectAsset: (panelId: string, assetId: string) => Promise<void>;
  onUploaded: () => Promise<void>;
}

export function PanelArtworkCard({
  panel,
  regenerating,
  onRegenerate,
  onSelectAsset,
  onUploaded,
}: PanelArtworkCardProps) {
  const [editingPrompt, setEditingPrompt] = useState(false);
  const [promptOverride, setPromptOverride] = useState(panel.imagePrompt ?? "");

  const panelAssets = (panel.assets ?? []).filter(
    (a) => a.type === "PANEL_IMAGE",
  );
  const selectedAsset =
    panelAssets.find((a) => a.isSelected) ?? panelAssets[0];
  const assetProvider =
    (selectedAsset?.metadata?.provider as string | undefined) ?? "";

  async function handleRegenerateWithOverride() {
    await onRegenerate(panel, promptOverride.trim() || undefined);
    setEditingPrompt(false);
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-100 px-3.5 py-2.5 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
            {panel.panelNumber}
          </span>
          <span className="text-xs font-semibold">
            Khung #{panel.panelNumber}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {assetProvider && (
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                assetProvider === "fallback"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {assetProvider}
            </span>
          )}
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {panel.status}
          </span>
        </div>
      </div>

      {/* Preview */}
      <div className="relative aspect-square w-full bg-zinc-50 dark:bg-zinc-950">
        {selectedAsset ? (
          <img
            src={apiClient.getAssetContentUrl(selectedAsset.id)}
            alt={`Panel #${panel.panelNumber}`}
            className="h-full w-full object-contain"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-xs text-zinc-400">
            {panel.status === "GENERATING" ? (
              <span className="animate-pulse font-medium text-indigo-600">
                Đang vẽ khung #{panel.panelNumber}...
              </span>
            ) : (
              <span>Chưa có ảnh thô</span>
            )}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col justify-between p-3.5">
        <p className="line-clamp-2 text-xs text-zinc-700 dark:text-zinc-300">
          {panel.narration || panel.sceneDescription || "—"}
        </p>

        {/* Asset history switcher */}
        {panelAssets.length > 1 && (
          <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
            {panelAssets.map((a, idx) => (
              <button
                key={a.id}
                type="button"
                onClick={() => void onSelectAsset(panel.id, a.id)}
                className={`h-10 w-10 shrink-0 overflow-hidden rounded-md border-2 transition ${
                  a.id === selectedAsset?.id
                    ? "border-indigo-600"
                    : "border-transparent opacity-60 hover:opacity-100"
                }`}
                title={`Chọn bản vẽ #${panelAssets.length - idx}`}
              >
                <img
                  src={apiClient.getAssetContentUrl(a.id)}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}

        {/* Quick Prompt Override */}
        {editingPrompt && (
          <div className="mt-2.5 space-y-1.5">
            <textarea
              rows={3}
              value={promptOverride}
              onChange={(e) => setPromptOverride(e.target.value)}
              placeholder="Nhập prompt tiếng Anh tùy chỉnh cho riêng tấm này..."
              className="w-full rounded-lg border border-indigo-300 p-2 text-[11px] outline-none dark:border-indigo-800 dark:bg-zinc-950"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditingPrompt(false)}
                className="rounded px-2 py-1 text-[11px] text-zinc-500 hover:bg-zinc-100"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={regenerating}
                onClick={() => void handleRegenerateWithOverride()}
                className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
              >
                Vẽ lại theo prompt này
              </button>
            </div>
          </div>
        )}

        <div className="mt-3 space-y-2 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={regenerating}
              onClick={() => void onRegenerate(panel)}
              className="flex-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              {regenerating ? "Đang xếp hàng..." : "↻ Vẽ lại"}
            </button>
            <button
              type="button"
              onClick={() => setEditingPrompt((cur) => !cur)}
              className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Sửa prompt
            </button>
          </div>

          <PanelUploadControls
            panelId={panel.id}
            panelNumber={panel.panelNumber}
            onUploaded={onUploaded}
          />
        </div>
      </div>
    </div>
  );
}
