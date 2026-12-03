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
        `Đã render xong ${res.totalPages} slide PNG (1080×1350)!`,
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
      <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
        Chưa có phiên bản Comic nào để render.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <h2 className="text-sm font-bold">
            Ghép khung + chữ tiếng Việt (Sharp — 0đ, ~2 giây)
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Kiểm tra toàn bộ slide ở tỷ lệ 4:5 (1080×1350) trước khi xuất bản TikTok.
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
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="CAROUSEL">
              TikTok Carousel (1 khung / slide 1080×1350)
            </option>
            <option value="VERTICAL">Dọc 2 khung / trang</option>
            <option value="GRID">Lưới 2×2 (4 khung / trang)</option>
          </select>

          <button
            type="button"
            disabled={rendering}
            onClick={() => void handleRender()}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {rendering ? "Đang render PNG..." : "Render Comic PNG"}
          </button>

          {renderedPages.length > 0 && (
            <Link
              href={`/comics/${comicId}/publish`}
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Sang bước Xuất bản →
            </Link>
          )}
        </div>
      </div>

      {renderedPages.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-14 text-center dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Chưa có slide PNG nào được render cho Version v
            {activeVersion.versionNumber}.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Bấm nút <strong>Render Comic PNG</strong> ở góc trên để ghép ảnh thô và chữ tiếng Việt ngay.
          </p>
        </div>
      ) : (
        <TikTokSlidePreviewer comicId={comicId} slides={renderedPages} />
      )}
    </div>
  );
}
