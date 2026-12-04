"use client";

import { useState } from "react";
import { PanelUploadControls } from "@/components/studio/PanelUploadControls";
import { apiClient, type ComicPanelDetail } from "@/lib/api";
import {
  PrintMatFrame,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";

interface PanelArtworkCardProps {
  panel: ComicPanelDetail;
  regenerating: boolean;
  onRegenerate: (
    panel: ComicPanelDetail,
    promptOverride?: string,
  ) => Promise<void>;
  onSelectAsset: (panelId: string, assetId: string) => Promise<void>;
  onUploaded: () => Promise<void>;
  onPreview?: (assetId: string) => void;
}

export function PanelArtworkCard({
  panel,
  regenerating,
  onRegenerate,
  onSelectAsset,
  onUploaded,
  onPreview,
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
    <article className="sc-panel flex flex-col justify-between p-4">
      <div>
        {/* Header */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-medium text-vermilion">
              #{String(panel.panelNumber).padStart(2, "0")}
            </span>
            <span className="text-xs font-semibold text-ink">
              Khung {panel.panelNumber}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {assetProvider && (
              <StatusPill
                tone={assetProvider === "fallback" ? "warn" : "ok"}
              >
                {assetProvider}
              </StatusPill>
            )}
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
              {panel.status}
            </span>
          </div>
        </div>

        {/* Preview */}
        {selectedAsset ? (
          <button
            type="button"
            onClick={() => onPreview?.(selectedAsset.id)}
            className="block w-full text-left transition hover:opacity-95"
            title="Nhấn để phóng to ảnh"
          >
            <PrintMatFrame
              frameCode={`PANEL #${String(panel.panelNumber).padStart(2, "0")}`}
            >
              <img
                src={apiClient.getAssetContentUrl(selectedAsset.id)}
                alt={`Panel #${panel.panelNumber}`}
                className="aspect-square w-full object-contain"
              />
            </PrintMatFrame>
          </button>
        ) : (
          <div className="flex aspect-square w-full flex-col items-center justify-center border border-dashed border-line-strong bg-canvas p-4 text-center">
            {panel.status === "GENERATING" ? (
              <span className="animate-pulse font-mono text-[11px] uppercase tracking-[0.12em] text-vermilion">
                Đang vẽ khung #{panel.panelNumber}...
              </span>
            ) : (
              <>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  UNEXPOSED FRAME
                </span>
                <span className="mt-1 text-xs text-ink-secondary">
                  Chưa có ảnh thô
                </span>
              </>
            )}
          </div>
        )}

        {/* Narration preview */}
        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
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
                className={`h-10 w-10 shrink-0 overflow-hidden border-2 transition ${
                  a.id === selectedAsset?.id
                    ? "border-vermilion"
                    : "border-hairline opacity-60 hover:opacity-100"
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
          <div className="mt-3 space-y-2 border-t border-hairline pt-3">
            <textarea
              rows={3}
              value={promptOverride}
              onChange={(e) => setPromptOverride(e.target.value)}
              placeholder="Nhập prompt tiếng Anh tùy chỉnh cho riêng tấm này..."
              className="w-full rounded-md border border-line-strong bg-canvas p-2 font-mono text-[11px] text-ink outline-none focus:border-vermilion"
            />
            <div className="flex justify-end gap-1.5">
              <StudioButton
                variant="ghost"
                size="sm"
                onClick={() => setEditingPrompt(false)}
              >
                Hủy
              </StudioButton>
              <StudioButton
                size="sm"
                disabled={regenerating}
                onClick={() => void handleRegenerateWithOverride()}
              >
                Vẽ lại theo prompt
              </StudioButton>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="mt-4 space-y-2 border-t border-hairline pt-3">
        <div className="flex items-center gap-2">
          <StudioButton
            variant="secondary"
            size="sm"
            className="flex-1"
            disabled={regenerating}
            onClick={() => void onRegenerate(panel)}
          >
            {regenerating ? "Đang xếp hàng..." : "Vẽ lại"}
          </StudioButton>
          <StudioButton
            variant="ghost"
            size="sm"
            onClick={() => setEditingPrompt((cur) => !cur)}
          >
            Sửa prompt
          </StudioButton>
        </div>

        <PanelUploadControls
          panelId={panel.id}
          panelNumber={panel.panelNumber}
          onUploaded={onUploaded}
        />
      </div>
    </article>
  );
}
