"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useComicWorkspace } from "@/components/comics/ComicWorkspaceContext";
import { useToast } from "@/components/ui/ToastProvider";
import {
  TikTokSlidePreviewer,
  type RenderedSlideItem,
} from "@/features/comics/components/TikTokSlidePreviewer";
import { apiClient, type PanelAssetDetail } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

export default function ComicRenderPage() {
  const { comicId, activeVersion, refreshComic } = useComicWorkspace();
  const toast = useToast();

  const [layoutMode, setLayoutMode] = useState<
    "CAROUSEL" | "VERTICAL" | "GRID"
  >("CAROUSEL");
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
      );
      toast.success(
        `Đã render xong ${res.totalPages} slide PNG (1080×1350).`,
        "Dùng phím mũi tên ← → để soi từng slide như trên TikTok.",
      );
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Render Comic PNG thất bại");
    } finally {
      setRendering(false);
    }
  }

  if (!activeVersion) {
    return (
      <div className="sc-panel p-12 text-center text-xs text-ink-muted">
        Chưa có phiên bản Comic nào để render.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="sc-panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <EyebrowLabel index="SHARP">
            GHÉP KHUNG &amp; CHỮ TIẾNG VIỆT
          </EyebrowLabel>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Kiểm tra toàn bộ slide ở tỷ lệ 4:5 (1080×1350) trước khi xuất bản
            TikTok Photo Mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={layoutMode}
            onChange={(e) =>
              setLayoutMode(
                e.target.value as "CAROUSEL" | "VERTICAL" | "GRID",
              )
            }
            className="rounded-md border border-line-strong bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
          >
            <option value="CAROUSEL">
              TikTok Carousel (1 khung / slide 1080×1350)
            </option>
            <option value="VERTICAL">Dọc 2 khung / trang</option>
            <option value="GRID">Lưới 2×2 (4 khung / trang)</option>
          </select>

          <StudioButton
            size="sm"
            disabled={rendering}
            onClick={() => void handleRender()}
          >
            {rendering ? "Đang render PNG..." : "Render Comic PNG"}
          </StudioButton>

          {renderedPages.length > 0 && (
            <Link
              href={`/comics/${comicId}/publish`}
              className="inline-flex items-center rounded-md border border-line-strong bg-surface px-3.5 py-1.5 text-xs font-medium text-ink transition hover:bg-elevated"
            >
              Sang bước Xuất bản →
            </Link>
          )}
        </div>
      </div>

      {renderedPages.length === 0 ? (
        <div className="sc-panel p-14 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
            NO RENDERED PLATES
          </p>
          <p className="mt-2 text-sm text-ink-secondary">
            Chưa có slide PNG nào được render cho Version v
            {activeVersion.versionNumber}.
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Bấm nút <strong className="text-ink">Render Comic PNG</strong> ở góc
            trên để ghép ảnh thô và lời dẫn tiếng Việt.
          </p>
        </div>
      ) : (
        <TikTokSlidePreviewer comicId={comicId} slides={renderedPages} />
      )}
    </div>
  );
}
