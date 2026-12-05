"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import {
  apiClient,
  downloadFileFromApi,
  type PanelAssetDetail,
} from "@/lib/api";
import { PrintMatFrame, StudioButton } from "@/shared/ui/primitives";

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
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,textarea,select,[contenteditable=true]")
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveSlideIdx((i) => (i - 1 + slides.length) % slides.length);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveSlideIdx((i) => (i + 1) % slides.length);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [slides.length]);

  const currentSlide = slides[activeSlideIdx];

  return (
    <div className="sc-panel min-w-0">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <strong className="font-mono text-sm text-ink">
            SLIDE {String(activeSlideIdx + 1).padStart(2, "0")} /{" "}
            {String(slides.length).padStart(2, "0")}
          </strong>
          <span className="text-sm text-ink-secondary">
            (Dùng phím ← → để lướt nhanh)
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/comics/${comicId}/artwork`}>
            <StudioButton variant="secondary">Sửa ảnh gốc</StudioButton>
          </Link>
          {currentSlide && (
            <StudioButton
              variant="secondary"
              onClick={() =>
                void downloadFileFromApi(
                  apiClient.getAssetDownloadUrl(currentSlide.asset.id),
                  `slide-${String(currentSlide.pageNumber).padStart(2, "0")}.png`,
                ).catch((err) =>
                  toast.fromError(err, "Không thể tải slide này"),
                )
              }
            >
              Tải slide này
            </StudioButton>
          )}
        </div>
      </div>

      {/* Centered 4:5 Archival Print Frame matching prototype grid */}
      <div className="mx-auto grid max-w-[610px] grid-cols-[44px_minmax(0,420px)_44px] items-center justify-center gap-2 px-2 py-6 sm:gap-5 sm:px-5 sm:py-8">
        <button
          type="button"
          disabled={slides.length <= 1}
          onClick={() =>
            setActiveSlideIdx((i) => (i - 1 + slides.length) % slides.length)
          }
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-transparent font-mono text-base text-ink transition hover:bg-canvas disabled:opacity-35"
          aria-label="Slide trước"
        >
          ←
        </button>

        <div className="min-w-0">
          {currentSlide && (
            <PrintMatFrame
              frameCode={`SLIDE #${String(currentSlide.pageNumber).padStart(2, "0")}`}
              className="sm:p-3"
            >
              <img
                src={apiClient.getAssetContentUrl(currentSlide.asset.id)}
                alt={`Slide ${currentSlide.pageNumber}`}
                className="aspect-[4/5] w-full object-contain bg-white"
              />
            </PrintMatFrame>
          )}
        </div>

        <button
          type="button"
          disabled={slides.length <= 1}
          onClick={() => setActiveSlideIdx((i) => (i + 1) % slides.length)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-transparent font-mono text-base text-ink transition hover:bg-canvas disabled:opacity-35"
          aria-label="Slide tiếp theo"
        >
          →
        </button>
      </div>

      {/* Cream-Mat Thumbnail Strip */}
      <div className="border-t border-hairline px-4 py-3">
        <div className="flex max-w-full gap-2 overflow-x-auto p-1">
          {slides.map((item, idx) => (
            <button
              key={item.asset.id}
              type="button"
              aria-label={`Xem slide ${String(item.pageNumber).padStart(2, "0")}`}
              aria-pressed={idx === activeSlideIdx}
              onClick={() => setActiveSlideIdx(idx)}
              className={`relative w-[72px] shrink-0 border-2 bg-mat p-1 transition ${
                idx === activeSlideIdx
                  ? "border-vermilion"
                  : "border-hairline opacity-75 hover:opacity-100"
              }`}
            >
              <img
                src={apiClient.getAssetContentUrl(item.asset.id)}
                alt={`Slide ${item.pageNumber}`}
                className="aspect-[4/5] w-full object-cover bg-white"
              />
              <span className="absolute bottom-1 left-1 bg-mat px-1 py-0.5 font-mono text-[11px] text-[#171412]">
                {String(item.pageNumber).padStart(2, "0")}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
