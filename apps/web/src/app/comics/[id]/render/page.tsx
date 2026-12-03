"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useComicWorkspace } from "@/components/comics/ComicWorkspaceContext";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, type PanelAssetDetail } from "@/lib/api";

export default function ComicRenderPage() {
  const { comicId, activeVersion, refreshComic } = useComicWorkspace();
  const toast = useToast();

  const [layoutMode, setLayoutMode] = useState<
    "CAROUSEL" | "VERTICAL" | "GRID"
  >("CAROUSEL");
  const [rendering, setRendering] = useState(false);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  const renderedPages = useMemo(() => {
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

  useEffect(() => {
    if (activeSlideIdx >= renderedPages.length) {
      setActiveSlideIdx(Math.max(0, renderedPages.length - 1));
    }
  }, [renderedPages.length, activeSlideIdx]);

  // Keyboard arrow navigation for quick TikTok-style review
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (renderedPages.length === 0) return;
      if (e.key === "ArrowLeft") {
        setActiveSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowRight") {
        setActiveSlideIdx((i) => Math.min(renderedPages.length - 1, i + 1));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [renderedPages.length]);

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
      setActiveSlideIdx(0);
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

  const currentSlide = renderedPages[activeSlideIdx];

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
            <option value="CAROUSEL">TikTok Carousel (1 khung / slide 1080×1350)</option>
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

      {/* TikTok Photo Mode Slide Previewer */}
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
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Đang xem Slide{" "}
              <span className="font-mono text-indigo-600">
                {activeSlideIdx + 1} / {renderedPages.length}
              </span>{" "}
              <span className="font-normal text-zinc-400">
                (Dùng phím ← → trên bàn phím để lướt nhanh)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/comics/${comicId}/artwork`}
                className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700"
              >
                Sửa ảnh gốc
              </Link>
              {currentSlide && (
                <a
                  href={apiClient.getAssetDownloadUrl(currentSlide.asset.id)}
                  download
                  className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700"
                >
                  ⬇ Tải slide này
                </a>
              )}
            </div>
          </div>

          {/* Centered 4:5 TikTok Phone Frame */}
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              disabled={activeSlideIdx === 0}
              onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-sm font-bold shadow-sm hover:bg-zinc-100 disabled:opacity-30 dark:border-zinc-700 dark:bg-zinc-800"
              aria-label="Slide trước"
            >
              ←
            </button>

            <div className="w-full max-w-[420px] overflow-hidden rounded-2xl border border-zinc-300 bg-white shadow-lg dark:border-zinc-700">
              {currentSlide && (
                <img
                  src={apiClient.getAssetContentUrl(currentSlide.asset.id)}
                  alt={`Slide ${currentSlide.pageNumber}`}
                  className="aspect-[4/5] w-full object-contain"
                />
              )}
            </div>

            <button
              type="button"
              disabled={activeSlideIdx >= renderedPages.length - 1}
              onClick={() =>
                setActiveSlideIdx((i) =>
                  Math.min(renderedPages.length - 1, i + 1),
                )
              }
              className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-sm font-bold shadow-sm hover:bg-zinc-100 disabled:opacity-30 dark:border-zinc-700 dark:bg-zinc-800"
              aria-label="Slide tiếp theo"
            >
              →
            </button>
          </div>

          {/* Thumbnail Strip */}
          <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-2">
            {renderedPages.map((item, idx) => (
              <button
                key={item.asset.id}
                type="button"
                onClick={() => setActiveSlideIdx(idx)}
                className={`relative shrink-0 overflow-hidden rounded-lg border-2 transition ${
                  idx === activeSlideIdx
                    ? "border-indigo-600 shadow-sm"
                    : "border-zinc-200 opacity-65 hover:opacity-100 dark:border-zinc-700"
                }`}
              >
                <img
                  src={apiClient.getAssetContentUrl(item.asset.id)}
                  alt={`Slide ${item.pageNumber}`}
                  className="h-24 w-[76px] object-cover"
                />
                <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  {item.pageNumber}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
