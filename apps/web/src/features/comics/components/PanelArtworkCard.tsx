"use client";

import { useState } from "react";
import { PanelUploadControls } from "@/components/studio/PanelUploadControls";
import { apiClient, type ComicPanelDetail } from "@/lib/api";
import { StudioButton } from "@/shared/ui/primitives";

interface PanelArtworkCardProps {
  panel: ComicPanelDetail;
  regenerating: boolean;
  onRegenerate: (
    panel: ComicPanelDetail,
    promptOverride?: string,
  ) => Promise<void>;
  onSelectAsset: (panelId: string, assetId: string) => Promise<void>;
  onSaveNarration?: (panelId: string, narration: string) => Promise<void>;
  onUploaded: () => Promise<void>;
  onPreview?: (assetId: string) => void;
}

export function PanelArtworkCard({
  panel,
  regenerating,
  onRegenerate,
  onSelectAsset,
  onSaveNarration,
  onUploaded,
  onPreview,
}: PanelArtworkCardProps) {
  const [editingPrompt, setEditingPrompt] = useState(false);
  const [promptOverride, setPromptOverride] = useState(panel.imagePrompt ?? "");
  const [editingNarration, setEditingNarration] = useState(false);
  const [narrationDraft, setNarrationDraft] = useState(panel.narration ?? "");
  const [savingNarration, setSavingNarration] = useState(false);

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

  async function handleSaveNarration() {
    if (!onSaveNarration) return;
    setSavingNarration(true);
    try {
      await onSaveNarration(panel.id, narrationDraft);
      setEditingNarration(false);
    } finally {
      setSavingNarration(false);
    }
  }

  return (
    <article className="sc-panel grid content-start gap-3 p-3">
      {/* Header matching prototype Comics.tsx line 94 */}
      <div className="flex items-center justify-between gap-2">
        <strong className="font-mono text-ink">
          #{String(panel.panelNumber).padStart(2, "0")}
        </strong>
        <span className="sc-tag rounded-full">
          {assetProvider ||
            (panel.status === "GENERATING" ? "Đang vẽ..." : "Chưa vẽ")}
        </span>
      </div>

      {/* Cream Mat Square Preview matching prototype Comics.tsx line 95 */}
      <button
        type="button"
        disabled={!selectedAsset}
        onClick={() => selectedAsset && onPreview?.(selectedAsset.id)}
        aria-label={`Xem ảnh khung ${panel.panelNumber}`}
        className="aspect-square overflow-hidden bg-mat p-2 text-left transition hover:opacity-95 disabled:cursor-default"
      >
        {selectedAsset ? (
          <img
            src={apiClient.getAssetContentUrl(selectedAsset.id)}
            alt={`Panel #${panel.panelNumber}`}
            className="h-full w-full object-cover bg-white"
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-[#dbd3c6] p-4 text-center text-[#302a23]">
            {panel.status === "GENERATING"
              ? `Đang vẽ khung #${panel.panelNumber}...`
              : "Chưa có ảnh xem trước"}
          </div>
        )}
      </button>

      {/* Narration preview / inline editor */}
      {editingNarration ? (
        <div className="grid gap-2 border-t border-hairline pt-2.5">
          <textarea
            rows={3}
            value={narrationDraft}
            onChange={(e) => setNarrationDraft(e.target.value)}
            placeholder="Nhập lời dẫn tiếng Việt hiển thị trên slide..."
            className="w-full text-sm"
          />
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-mono text-[11px] ${
                narrationDraft.trim().length > 95
                  ? "text-[var(--status-warn)]"
                  : "text-ink-secondary"
              }`}
            >
              {narrationDraft.trim().length} / 90 KÝ TỰ
            </span>
            <div className="flex gap-1.5">
              <StudioButton
                variant="secondary"
                size="sm"
                disabled={savingNarration}
                onClick={() => {
                  setNarrationDraft(panel.narration ?? "");
                  setEditingNarration(false);
                }}
              >
                Hủy
              </StudioButton>
              <StudioButton
                size="sm"
                disabled={savingNarration}
                onClick={() => void handleSaveNarration()}
              >
                {savingNarration ? "Đang lưu..." : "Lưu lời"}
              </StudioButton>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 flex-1 text-ink">
            {panel.narration || panel.sceneDescription || "Chưa có lời dẫn."}
          </p>
          {onSaveNarration && (
            <button
              type="button"
              onClick={() => {
                setNarrationDraft(panel.narration ?? "");
                setEditingNarration(true);
              }}
              className="shrink-0 font-mono text-[11px] text-ink-secondary underline hover:text-vermilion"
            >
              Sửa lời
            </button>
          )}
        </div>
      )}

      {/* Asset history switcher matching prototype Comics.tsx line 96 */}
      {panelAssets.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {panelAssets.map((a, idx) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={a.id === selectedAsset?.id}
              onClick={() => void onSelectAsset(panel.id, a.id)}
              className={`h-11 w-11 border-2 transition ${
                a.id === selectedAsset?.id
                  ? "border-ink-secondary"
                  : "border-hairline opacity-70 hover:opacity-100"
              }`}
              title={`Ảnh phiên bản ${panelAssets.length - idx}`}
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
        <div className="grid gap-2 border-t border-hairline pt-3">
          <textarea
            rows={4}
            value={promptOverride}
            onChange={(e) => setPromptOverride(e.target.value)}
            placeholder="Nhập prompt tiếng Anh tùy chỉnh cho riêng tấm này..."
            className="w-full font-mono"
          />
          <div className="flex gap-2">
            <StudioButton
              variant="secondary"
              onClick={() => setEditingPrompt(false)}
            >
              Hủy
            </StudioButton>
            <StudioButton
              disabled={regenerating}
              onClick={() => void handleRegenerateWithOverride()}
            >
              Lưu &amp; Vẽ lại
            </StudioButton>
          </div>
        </div>
      )}

      {/* Action Buttons matching prototype Comics.tsx line 97 */}
      <div className="flex flex-wrap gap-2">
        <StudioButton
          variant="secondary"
          disabled={regenerating}
          onClick={() => void onRegenerate(panel)}
        >
          {regenerating ? "Đang xếp hàng..." : "Vẽ lại"}
        </StudioButton>
        <StudioButton
          variant="secondary"
          onClick={() => setEditingPrompt((cur) => !cur)}
        >
          Sửa prompt
        </StudioButton>
        <PanelUploadControls
          panelId={panel.id}
          panelNumber={panel.panelNumber}
          onUploaded={onUploaded}
        />
      </div>
    </article>
  );
}
