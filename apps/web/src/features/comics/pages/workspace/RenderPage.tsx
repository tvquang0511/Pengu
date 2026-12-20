"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { getStoryDirectionMeta } from "@/features/comics/config/story-directions";
import { useComicWorkspace } from "@/features/comics/context/ComicWorkspaceContext";
import { useToast } from "@/providers/ToastProvider";
import {
  TikTokSlidePreviewer,
  type RenderedSlideItem,
} from "@/features/comics/components/TikTokSlidePreviewer";
import { apiClient, type PanelAssetDetail } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

export default function ComicRenderPage() {
  const { comicId, comic, activeVersion, refreshComic } = useComicWorkspace();
  const toast = useToast();

  const directionMeta = getStoryDirectionMeta(
    comic?.direction ??
      ((comic?.artStyle?.visualRules as Record<string, unknown> | undefined)
        ?.visualMode === "SYMBOLIC_ABSTRACT"
        ? "SYMBOLIC_ABSTRACT"
        : "CHARACTER_COMIC"),
  );

  const readiness = useMemo(() => {
    const panels = activeVersion?.panels ?? [];
    const withImage = panels.filter((p) =>
      p.assets?.some((a) => a.type === "PANEL_IMAGE"),
    ).length;
    const longNarrations = panels.filter(
      (p) => (p.narration?.trim().length ?? 0) > 95,
    ).length;
    return {
      total: panels.length,
      withImage,
      missingImage: Math.max(0, panels.length - withImage),
      longNarrations,
    };
  }, [activeVersion]);

  const [layoutMode, setLayoutMode] = useState<
    "CAROUSEL" | "VERTICAL" | "GRID"
  >("CAROUSEL");
  const [skipTextOverlay, setSkipTextOverlay] = useState(false);
  const [rendering, setRendering] = useState(false);

  const renderedPages: RenderedSlideItem[] = useMemo(() => {
    if (!activeVersion) return [];
    const pageMap = new Map<number, PanelAssetDetail>();
    for (const panel of activeVersion.panels) {
      for (const asset of panel.assets ?? []) {
        if (asset.type !== "COMIC_PAGE") continue;
        const meta = (asset.metadata as Record<string, unknown> | null) ?? {};
        if (meta.comicVersionId && meta.comicVersionId !== activeVersion.id) {
          continue;
        }
        const pageNum = Number(meta.pageNumber ?? panel.panelNumber);
        if (!pageMap.has(pageNum)) {
          pageMap.set(pageNum, asset);
        }
      }
    }
    return Array.from(pageMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([pageNumber, asset]) => ({ pageNumber, asset }));
  }, [activeVersion]);

  async function handleRender() {
    if (!activeVersion) return;
    setRendering(true);
    try {
      const res = await apiClient.renderComicVersion(
        comicId,
        activeVersion.id,
        layoutMode,
        skipTextOverlay,
      );
      toast.success(
        skipTextOverlay
          ? `Đã đóng gói ${res.totalPages} slide PNG (bỏ qua chèn chữ).`
          : `Đã render xong ${res.totalPages} slide PNG (1080×1350).`,
        "Dùng phím mũi tên ← → để soi từng slide như trên TikTok.",
      );
      penguReact("RENDER_DONE", { count: res.totalPages });
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Render Comic PNG thất bại");
    } finally {
      setRendering(false);
    }
  }

  if (!activeVersion) {
    return (
      <div className="sc-panel p-12 text-center text-ink-secondary">
        Chưa có phiên bản Comic nào để render.
      </div>
    );
  }

  return (
    <section className="grid gap-5">
      {/* Toolbar matching prototype ComicFinish.tsx line 120 */}
      <div className="sc-panel flex flex-wrap items-end justify-between gap-4 p-4 sm:p-5">
        <div className="grid gap-2">
          <EyebrowLabel index="SHARP">
            GHÉP KHUNG &amp; CHỮ TIẾNG VIỆT
          </EyebrowLabel>
          <h2>Render &amp; Soi slide</h2>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-2">
            <span>Bố cục</span>
            <select
              disabled={rendering}
              value={layoutMode}
              onChange={(e) =>
                setLayoutMode(
                  e.target.value as "CAROUSEL" | "VERTICAL" | "GRID",
                )
              }
            >
              <option value="CAROUSEL">TikTok Carousel 1080×1350</option>
              <option value="VERTICAL">Dọc 2 khung</option>
              <option value="GRID">Lưới 2×2</option>
            </select>
          </label>

          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 border border-hairline bg-canvas px-3 text-xs text-ink">
            <input
              type="checkbox"
              disabled={rendering}
              checked={skipTextOverlay}
              onChange={(e) => setSkipTextOverlay(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>Ảnh đã có chữ (bỏ chèn chữ)</span>
          </label>

          <StudioButton
            disabled={rendering}
            onClick={() => void handleRender()}
          >
            {rendering ? "Đang render…" : "Render Comic PNG"}
          </StudioButton>

          {renderedPages.length > 0 && (
            <Link href={`/comics/${comicId}/publish`}>
              <StudioButton variant="secondary">
                Sang bước Xuất bản →
              </StudioButton>
            </Link>
          )}
        </div>
      </div>

      {/* Pre-Render Checklist Strip */}
      <div className="sc-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 font-mono">
          <span className="border border-hairline bg-canvas px-2.5 py-1 text-ink">
            HƯỚNG ĐI: {directionMeta.shortLabel.toUpperCase()} ·{" "}
            {comic?.artStyle?.name ?? "MẶC ĐỊNH"}
          </span>
          <span
            className={
              readiness.missingImage === 0
                ? "text-[var(--status-ok)]"
                : "text-[var(--status-warn)]"
            }
          >
            TRANH GỐC: {readiness.withImage}/{readiness.total} KHUNG
          </span>
          {readiness.longNarrations > 0 && !skipTextOverlay && (
            <span className="text-[var(--status-warn)]">
              LỜI DẪN DÀI (&gt;95 KÝ TỰ): {readiness.longNarrations} KHUNG
            </span>
          )}
        </div>
        {readiness.missingImage > 0 && (
          <Link
            href={`/comics/${comicId}/artwork`}
            className="font-mono text-xs text-vermilion underline"
          >
            ← Quay lại Vẽ tranh bổ sung {readiness.missingImage} khung thiếu
          </Link>
        )}
      </div>

      {renderedPages.length === 0 ? (
        <div className="sc-panel p-14 text-center">
          <p className="text-ink-secondary">
            Chưa có slide PNG nào được render cho Version v
            {activeVersion.versionNumber}. Bấm{" "}
            <strong className="text-ink">Render Comic PNG</strong> ở trên để
            ghép ảnh thô và lời dẫn tiếng Việt.
          </p>
        </div>
      ) : (
        <TikTokSlidePreviewer comicId={comicId} slides={renderedPages} />
      )}
    </section>
  );
}
