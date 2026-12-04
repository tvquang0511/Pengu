"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useComicWorkspace } from "@/components/comics/ComicWorkspaceContext";
import { useToast } from "@/components/ui/ToastProvider";
import { CharacterSheetsBar } from "@/features/comics/components/CharacterSheetsBar";
import { ExternalAiBridgePanel } from "@/features/comics/components/ExternalAiBridgePanel";
import { PanelArtworkCard } from "@/features/comics/components/PanelArtworkCard";
import { API_IMAGE_PROVIDERS } from "@/features/comics/config/image-providers";
import { apiClient, type ComicPanelDetail } from "@/lib/api";
import { PrintMatFrame, StudioButton } from "@/shared/ui/primitives";

type GenTab = "bridge" | "api";

interface LightboxState {
  panelNumber: number;
  assetId: string;
  caption: string;
}

export default function ComicArtworkPage() {
  const { comicId, comic, activeVersion, refreshComic } = useComicWorkspace();
  const toast = useToast();

  const [genTab, setGenTab] = useState<GenTab>("bridge");
  const [provider, setProvider] = useState("auto");
  const [generatingAll, setGeneratingAll] = useState(false);
  const [showCharacters, setShowCharacters] = useState(false);
  const [filterMode, setFilterMode] = useState<"ALL" | "ISSUES">("ALL");
  const [regenPanelId, setRegenPanelId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setLightbox(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox]);

  const panels = useMemo(() => activeVersion?.panels ?? [], [activeVersion]);

  const filteredPanels = useMemo(() => {
    if (filterMode === "ALL") return panels;
    return panels.filter((p) => {
      const panelAssets = (p.assets ?? []).filter(
        (a) => a.type === "PANEL_IMAGE",
      );
      const selected = panelAssets.find((a) => a.isSelected) ?? panelAssets[0];
      const prov = (selected?.metadata?.provider as string | undefined) ?? "";
      return !selected || p.status === "FAILED" || prov === "fallback";
    });
  }, [panels, filterMode]);

  async function handleGenerateAll() {
    if (!activeVersion) return;
    setGeneratingAll(true);
    try {
      const res = await apiClient.generateVersionImages(
        comicId,
        activeVersion.id,
        provider,
      );
      toast.info(
        `Đã xếp hàng vẽ ${res.queuedPanels} khung tranh (${provider}). Hệ thống tự cập nhật khi xong.`,
      );
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Không thể xếp hàng vẽ ảnh");
    } finally {
      setGeneratingAll(false);
    }
  }

  async function handleRegeneratePanel(
    panel: ComicPanelDetail,
    promptOverride?: string,
  ) {
    setRegenPanelId(panel.id);
    try {
      await apiClient.regeneratePanel(panel.id, {
        provider,
        promptOverride,
      });
      toast.info(`Đã xếp hàng vẽ lại Khung #${panel.panelNumber}...`);
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Vẽ lại panel thất bại");
    } finally {
      setRegenPanelId(null);
    }
  }

  async function handleSelectAsset(panelId: string, assetId: string) {
    try {
      await apiClient.selectPanelAsset(panelId, assetId);
      toast.success("Đã đổi ảnh đang chọn cho khung tranh.");
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Đổi ảnh thất bại");
    }
  }

  async function handleGenerateCharacterSheet(characterId: string) {
    try {
      await apiClient.generateCharacterSheet(characterId, provider);
      toast.info("Đã xếp hàng vẽ Character Reference Sheet...");
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Không thể vẽ Character Sheet");
    }
  }

  if (!activeVersion) {
    return (
      <div className="sc-panel p-12 text-center text-xs text-ink-muted">
        Chưa có Storyboard version nào để vẽ tranh.
      </div>
    );
  }

  const characters = comic?.story?.characters ?? [];

  return (
    <div className="space-y-6">
      {/* 2-Tab Generation Control */}
      <section className="sc-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-3">
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => setGenTab("bridge")}
              className={`-mb-3.5 inline-flex items-center gap-2 border-b-2 pb-3 text-xs font-medium transition ${
                genTab === "bridge"
                  ? "border-vermilion text-ink"
                  : "border-transparent text-ink-muted hover:text-ink-secondary"
              }`}
            >
              <span
                className={`font-mono text-[10px] ${
                  genTab === "bridge" ? "text-vermilion" : "text-ink-muted"
                }`}
              >
                01
              </span>
              Cầu nối Web AI &amp; Tải hàng loạt (0đ)
            </button>
            <button
              type="button"
              onClick={() => setGenTab("api")}
              className={`-mb-3.5 inline-flex items-center gap-2 border-b-2 pb-3 text-xs font-medium transition ${
                genTab === "api"
                  ? "border-vermilion text-ink"
                  : "border-transparent text-ink-muted hover:text-ink-secondary"
              }`}
            >
              <span
                className={`font-mono text-[10px] ${
                  genTab === "api" ? "text-vermilion" : "text-ink-muted"
                }`}
              >
                02
              </span>
              Vẽ tự động qua API
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {characters.length > 0 && (
              <StudioButton
                variant="secondary"
                size="sm"
                onClick={() => setShowCharacters((v) => !v)}
              >
                {showCharacters ? "Ẩn" : "Nhân vật"} ({characters.length})
              </StudioButton>
            )}
            <Link
              href={`/comics/${comicId}/render`}
              className="inline-flex items-center rounded-md bg-vermilion px-3.5 py-1.5 text-xs font-medium text-vermilion-fg transition hover:bg-vermilion-hover"
            >
              Sang bước Render →
            </Link>
          </div>
        </div>

        <div className="mt-4">
          {genTab === "bridge" ? (
            <ExternalAiBridgePanel
              comicId={comicId}
              versionId={activeVersion.id}
              panels={panels}
              onUploaded={refreshComic}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 py-2">
              <div>
                <p className="text-xs font-medium text-ink">
                  Xếp hàng vẽ tự động qua Image API Provider
                </p>
                <p className="mt-1 text-[11px] text-ink-secondary">
                  Gemini Image API hỗ trợ 2-Anchor Reference (Style + Khung #1).
                  Chế độ Auto sẽ tự fallback qua các provider miễn phí nếu hết
                  quota.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="rounded-md border border-line-strong bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
                >
                  {API_IMAGE_PROVIDERS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <StudioButton
                  size="sm"
                  disabled={generatingAll}
                  onClick={() => void handleGenerateAll()}
                >
                  {generatingAll
                    ? "Đang xếp hàng..."
                    : `Vẽ toàn bộ ${panels.length} ảnh`}
                </StudioButton>
              </div>
            </div>
          )}
        </div>
      </section>

      {showCharacters && (
        <CharacterSheetsBar
          characters={characters}
          onGenerateSheet={handleGenerateCharacterSheet}
        />
      )}

      {/* Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
          CONTACT SHEET · {filteredPanels.length} / {panels.length} PANELS
        </span>
        <div className="flex items-center gap-4 text-xs">
          <button
            type="button"
            onClick={() => setFilterMode("ALL")}
            className={`border-b-2 pb-1 font-medium transition ${
              filterMode === "ALL"
                ? "border-vermilion text-ink"
                : "border-transparent text-ink-muted hover:text-ink-secondary"
            }`}
          >
            Tất cả ({panels.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("ISSUES")}
            className={`border-b-2 pb-1 font-medium transition ${
              filterMode === "ISSUES"
                ? "border-vermilion text-ink"
                : "border-transparent text-ink-muted hover:text-ink-secondary"
            }`}
          >
            Cần sửa / Fallback
          </button>
        </div>
      </div>

      {/* Panels Artwork Grid */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredPanels.map((panel) => (
          <PanelArtworkCard
            key={panel.id}
            panel={panel}
            regenerating={regenPanelId === panel.id}
            onRegenerate={handleRegeneratePanel}
            onSelectAsset={handleSelectAsset}
            onUploaded={refreshComic}
            onPreview={(assetId) =>
              setLightbox({
                panelNumber: panel.panelNumber,
                assetId,
                caption: panel.narration || panel.sceneDescription || "",
              })
            }
          />
        ))}
      </div>

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
          onClick={() => setLightbox(null)}
        >
          <div
            className="w-full max-w-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between text-xs text-ink">
              <span className="font-mono uppercase tracking-[0.14em]">
                PANEL #{String(lightbox.panelNumber).padStart(2, "0")}
              </span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-secondary hover:text-vermilion"
              >
                Đóng (ESC)
              </button>
            </div>
            <PrintMatFrame
              frameCode={`PANEL #${String(lightbox.panelNumber).padStart(2, "0")}`}
            >
              <img
                src={apiClient.getAssetContentUrl(lightbox.assetId)}
                alt={`Panel #${lightbox.panelNumber}`}
                className="max-h-[75vh] w-full object-contain"
              />
            </PrintMatFrame>
            {lightbox.caption && (
              <p className="mt-3 text-center text-xs text-ink-secondary">
                {lightbox.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
