"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import {
  apiClient,
  downloadFileFromApi,
  type PanelAssetDetail,
} from "@/lib/api";

export interface RenderedSlideItem {
  pageNumber: number;
  asset: PanelAssetDetail;
}

interface TikTokSlidePreviewerProps {
  comicId: string;
  slides: RenderedSlideItem[];
}

export function TikTokSlidePreviewer({
  comicId,
  slides,
}: TikTokSlidePreviewerProps) {
  const toast = useToast();
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  useEffect(() => {
    if (activeSlideIdx >= slides.length) {
      setActiveSlideIdx(Math.max(0, slides.length - 1));
    }
  }, [slides.length, activeSlideIdx]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (slides.length === 0) return;
      if (e.key === "ArrowLeft") {
        setActiveSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowRight") {
        setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [slides.length]);

  const currentSlide = slides[activeSlideIdx];

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
        <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Đang xem Slide{" "}
          <span className="font-mono text-indigo-600">
            {activeSlideIdx + 1} / {slides.length}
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
            <button
              type="button"
              onClick={() =>
                void downloadFileFromApi(
                  apiClient.getAssetDownloadUrl(currentSlide.asset.id),
                  `slide-${String(currentSlide.pageNumber).padStart(2, "0")}.png`,
                ).catch((err) =>
                  toast.fromError(err, "Không thể tải slide này"),
                )
              }
              className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700"
            >
              ⬇ Tải slide này
            </button>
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
          disabled={activeSlideIdx >= slides.length - 1}
          onClick={() =>
            setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1))
          }
          className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-sm font-bold shadow-sm hover:bg-zinc-100 disabled:opacity-30 dark:border-zinc-700 dark:bg-zinc-800"
          aria-label="Slide tiếp theo"
        >
          →
        </button>
      </div>

      {/* Thumbnail Strip */}
      <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-2">
        {slides.map((item, idx) => (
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
  );
}
