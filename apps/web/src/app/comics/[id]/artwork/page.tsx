"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { penguReact } from "@/components/brand/pengu-bus";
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
  const router = useRouter();
  const toast = useToast();

  const [genTab, setGenTab] = useState<GenTab>("bridge");
  const [provider, setProvider] = useState("auto");
  const [generatingAll, setGeneratingAll] = useState(false);
  const [publishingRaw, setPublishingRaw] = useState(false);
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

  const generatedCount = useMemo(
    () =>
      panels.filter((p) => p.assets?.some((a) => a.type === "PANEL_IMAGE"))
        .length,
    [panels],
  );

  const prevGeneratedRef = useRef<number | null>(null);
  useEffect(() => {
    const prev = prevGeneratedRef.current;
    prevGeneratedRef.current = generatedCount;
    if (
      prev !== null &&
      panels.length > 0 &&
      prev < panels.length &&
      generatedCount === panels.length
    ) {
      penguReact("ARTWORK_DONE");
    }
  }, [generatedCount, panels.length]);

  async function handleArtworkUploaded() {
    await refreshComic();
    penguReact("ARTWORK_DONE");
  }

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

  async function handleSaveNarration(panelId: string, narration: string) {
    if (!activeVersion) return;
    try {
      await apiClient.updateSinglePanel(comicId, activeVersion.id, panelId, {
        narration,
      });
      toast.success("Đã cập nhật lời dẫn (giữ nguyên ảnh đã vẽ).");
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Cập nhật lời dẫn thất bại");
    }
  }

  async function handleSkipRenderToPublish() {
    if (!activeVersion) return;
    setPublishingRaw(true);
    try {
      const res = await apiClient.renderComicVersion(
        comicId,
        activeVersion.id,
        "CAROUSEL",
        true,
      );
      toast.success(
        `Đã đóng gói ${res.totalPages} slide từ ảnh có sẵn chữ (bỏ qua chèn chữ).`,
        "Chuyển thẳng sang bước Xuất bản.",
      );
      penguReact("RENDER_DONE", { count: res.totalPages });
      await refreshComic();
      router.push(`/comics/${comicId}/publish`);
    } catch (error) {
      toast.fromError(error, "Đóng gói slide bỏ qua chèn chữ thất bại");
    } finally {
      setPublishingRaw(false);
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
      <div className="sc-panel p-12 text-center text-ink-secondary">
        Chưa có Storyboard version nào để vẽ tranh.
      </div>
    );
  }

  const characters = comic?.story?.characters ?? [];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2>Nhân vật &amp; Vẽ tranh</h2>
        <div className="flex flex-wrap gap-2">
          {characters.length > 0 && (
            <StudioButton
              variant="secondary"
              onClick={() => setShowCharacters((v) => !v)}
            >
              {showCharacters ? "Ẩn nhân vật" : `Nhân vật (${characters.length})`}
            </StudioButton>
          )}
          {generatedCount > 0 && (
            <StudioButton
              variant="secondary"
              disabled={publishingRaw}
              onClick={() => void handleSkipRenderToPublish()}
              title="Dùng khi ảnh AI đã có sẵn chữ — đóng gói thẳng 1080×1350 sang bước Xuất bản mà không chèn thêm chữ"
            >
              {publishingRaw
                ? "Đang đóng gói..."
                : "Ảnh đã có chữ → Xuất bản luôn"}
            </StudioButton>
          )}
          <Link href={`/comics/${comicId}/render`}>
            <StudioButton variant="primary">Sang bước Render →</StudioButton>
          </Link>
        </div>
      </div>

      {/* 2-Tab Generation Control Box matching prototype Comics.tsx line 91 */}
      <section className="sc-panel mb-7 p-4 sm:p-5">
        <div className="flex flex-wrap gap-x-6 border-b border-hairline">
          <button
            type="button"
            role="tab"
            aria-selected={genTab === "bridge"}
            onClick={() => setGenTab("bridge")}
            className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 transition ${
              genTab === "bridge"
                ? "border-vermilion text-ink"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            <span className="font-mono text-xs">01</span>
            <span>Cầu nối Web AI &amp; Tải hàng loạt</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={genTab === "api"}
            onClick={() => setGenTab("api")}
            className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 transition ${
              genTab === "api"
                ? "border-vermilion text-ink"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            <span className="font-mono text-xs">02</span>
            <span>Vẽ tự động qua API</span>
          </button>
        </div>

        {genTab === "bridge" ? (
          <div className="pt-4">
            <ExternalAiBridgePanel
              comicId={comicId}
              versionId={activeVersion.id}
              panels={panels}
              onUploaded={handleArtworkUploaded}
            />
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3 pt-4">
            <label className="grid gap-2">
              <span>Nhà cung cấp</span>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
              >
                {API_IMAGE_PROVIDERS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <StudioButton
              disabled={generatingAll}
              onClick={() => void handleGenerateAll()}
            >
              {generatingAll
                ? "Đang xếp hàng..."
                : `Vẽ toàn bộ ${panels.length} ảnh`}
            </StudioButton>
            <p className="w-full text-ink-secondary">
              Gemini Image API hỗ trợ 2-Anchor Reference (Style + Khung #1). Chế
              độ Auto sẽ tự fallback qua các provider miễn phí nếu hết quota.
            </p>
          </div>
        )}
      </section>

      {showCharacters && (
        <div className="mb-7">
          <CharacterSheetsBar
            characters={characters}
            onGenerateSheet={handleGenerateCharacterSheet}
          />
        </div>
      )}

      {/* Section Head + Filter */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <h2>Bảng ảnh phân cảnh</h2>
          <span className="font-mono text-xs tracking-[0.09em] text-ink-secondary">
            {generatedCount}/{panels.length} ẢNH
          </span>
        </div>

        <div className="flex gap-x-5">
          <button
            type="button"
            onClick={() => setFilterMode("ALL")}
            className={`min-h-11 border-b-2 transition ${
              filterMode === "ALL"
                ? "border-vermilion text-ink"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            Tất cả ({panels.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("ISSUES")}
            className={`min-h-11 border-b-2 transition ${
              filterMode === "ISSUES"
                ? "border-vermilion text-ink"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            Cần sửa / Fallback
          </button>
        </div>
      </div>

      {/* 3-Column Artwork Contact Sheet */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredPanels.map((panel) => (
          <PanelArtworkCard
            key={panel.id}
            panel={panel}
            regenerating={regenPanelId === panel.id}
            onRegenerate={handleRegeneratePanel}
            onSelectAsset={handleSelectAsset}
            onSaveNarration={handleSaveNarration}
            onUploaded={handleArtworkUploaded}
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

      {/* Lightbox Modal matching prototype */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="sc-panel max-h-[90dvh] w-[min(92vw,580px)] overflow-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2>Ảnh khung #{String(lightbox.panelNumber).padStart(2, "0")}</h2>
              <StudioButton
                variant="secondary"
                onClick={() => setLightbox(null)}
              >
                Đóng
              </StudioButton>
            </div>
            <PrintMatFrame
              frameCode={`PANEL #${String(lightbox.panelNumber).padStart(2, "0")}`}
            >
              <img
                src={apiClient.getAssetContentUrl(lightbox.assetId)}
                alt={`Panel #${lightbox.panelNumber}`}
                className="max-h-[70dvh] w-full object-contain bg-white"
              />
            </PrintMatFrame>
            {lightbox.caption && (
              <p className="mt-3 text-ink-secondary">{lightbox.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
