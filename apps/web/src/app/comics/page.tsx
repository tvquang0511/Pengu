"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import type { ComicResponseDto } from "@/types/api";

interface ComicCardSummary {
  comic: ComicResponseDto;
  totalPanels: number;
  generatedCount: number;
  renderedCount: number;
  thumbnailAssetId: string | null;
  recommendedHref: string;
}

function summarizeComic(comic: ComicResponseDto): ComicCardSummary {
  const latestVersion = comic.versions?.[0];
  const panels = latestVersion?.panels ?? [];
  const totalPanels = latestVersion?.totalPanels ?? panels.length;

  let generatedCount = 0;
  let renderedCount = 0;
  let firstRenderedId: string | null = null;
  let firstPanelImageId: string | null = null;

  for (const p of panels) {
    const assets = p.assets ?? [];
    const panelImg = assets.find((a) => a.type === "PANEL_IMAGE");
    const pageImg = assets.find((a) => a.type === "COMIC_PAGE");
    if (panelImg) {
      generatedCount += 1;
      if (!firstPanelImageId) firstPanelImageId = panelImg.id;
    }
    if (pageImg) {
      renderedCount += 1;
      if (!firstRenderedId) firstRenderedId = pageImg.id;
    }
  }

  const thumbnailAssetId = firstRenderedId ?? firstPanelImageId;
  const recommendedHref =
    renderedCount > 0
      ? `/comics/${comic.id}/render`
      : generatedCount > 0
        ? `/comics/${comic.id}/artwork`
        : `/comics/${comic.id}/storyboard`;

  return {
    comic,
    totalPanels,
    generatedCount,
    renderedCount,
    thumbnailAssetId,
    recommendedHref,
  };
}

export default function ComicsLibraryPage() {
  const toast = useToast();
  const [comics, setComics] = useState<ComicResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "RENDERED" | "GENERATED" | "DRAFT">("ALL");

  const loadComics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.getComics();
      setComics(data);
    } catch (error) {
      toast.fromError(error, "Không tải được danh sách Comic");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadComics();
  }, [loadComics]);

  const summaries = useMemo(() => comics.map(summarizeComic), [comics]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return summaries.filter((item) => {
      if (filter === "RENDERED" && item.renderedCount === 0) return false;
      if (filter === "GENERATED" && item.generatedCount === 0) return false;
      if (filter === "DRAFT" && (item.generatedCount > 0 || item.renderedCount > 0)) {
        return false;
      }
      if (!q) return true;
      return (
        item.comic.title.toLowerCase().includes(q) ||
        (item.comic.story?.title ?? "").toLowerCase().includes(q) ||
        (item.comic.artStyle?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [summaries, search, filter]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            3. Thư viện Comic &amp; Bộ ảnh đã tạo
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Xem lại toàn bộ truyện đã sinh, kiểm tra tiến độ vẽ/render và mở thẳng vào từng bước.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadComics()}
            className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Làm mới
          </button>
          <Link
            href="/stories"
            className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            + Tạo Comic từ Kho truyện
          </Link>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo tên bộ Comic, truyện gốc hoặc ArtStyle..."
          className="w-full max-w-md rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "ALL", label: `Tất cả (${summaries.length})` },
            {
              key: "RENDERED",
              label: `Đã Render (${summaries.filter((s) => s.renderedCount > 0).length})`,
            },
            {
              key: "GENERATED",
              label: `Đã có ảnh vẽ (${summaries.filter((s) => s.generatedCount > 0).length})`,
            },
            {
              key: "DRAFT",
              label: `Chưa vẽ (${summaries.filter((s) => s.generatedCount === 0 && s.renderedCount === 0).length})`,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key as typeof filter)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filter === tab.key
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Comic Card Grid */}
      <div className="mt-5">
        {loading ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
            Đang tải thư viện Comic...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center dark:border-zinc-700 dark:bg-zinc-900">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Chưa có bộ Comic nào trong mục này.
            </p>
            <Link
              href="/stories"
              className="mt-3 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Đi tới Kho truyện để tạo mới →
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => {
              const { comic, totalPanels, generatedCount, renderedCount, thumbnailAssetId } = item;
              return (
                <div
                  key={comic.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition hover:border-indigo-400 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900"
                >
                  {/* Thumbnail */}
                  <Link
                    href={item.recommendedHref}
                    className="relative block aspect-[4/3] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-950"
                  >
                    {thumbnailAssetId ? (
                      <img
                        src={apiClient.getAssetContentUrl(thumbnailAssetId)}
                        alt={comic.title}
                        className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center text-zinc-400">
                        <span className="text-2xl">🎨</span>
                        <span className="mt-1 text-xs">Chưa có ảnh xem trước</span>
                      </div>
                    )}
                    <span className="absolute right-2.5 top-2.5 rounded-full bg-black/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white backdrop-blur">
                      {comic.status}
                    </span>
                  </Link>

                  {/* Body */}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <Link
                        href={item.recommendedHref}
                        className="line-clamp-2 text-sm font-semibold text-zinc-900 group-hover:text-indigo-600 dark:text-zinc-100"
                      >
                        {comic.title}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                        {comic.artStyle?.name && (
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 dark:bg-zinc-800">
                            {comic.artStyle.name}
                          </span>
                        )}
                        <span>
                          • {generatedCount}/{totalPanels} ảnh vẽ
                        </span>
                        {renderedCount > 0 && (
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            • {renderedCount} slide PNG
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Quick step jump links */}
                    <div className="mt-4 grid grid-cols-4 gap-1 border-t border-zinc-100 pt-3 text-center text-[11px] font-medium dark:border-zinc-800">
                      <Link
                        href={`/comics/${comic.id}/storyboard`}
                        className="rounded-md py-1 text-zinc-600 hover:bg-zinc-100 hover:text-indigo-600 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      >
                        1. Kịch bản
                      </Link>
                      <Link
                        href={`/comics/${comic.id}/artwork`}
                        className="rounded-md py-1 text-zinc-600 hover:bg-zinc-100 hover:text-indigo-600 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      >
                        2. Tranh
                      </Link>
                      <Link
                        href={`/comics/${comic.id}/render`}
                        className="rounded-md py-1 text-zinc-600 hover:bg-zinc-100 hover:text-indigo-600 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      >
                        3. Soi slide
                      </Link>
                      <Link
                        href={`/comics/${comic.id}/publish`}
                        className="rounded-md py-1 text-zinc-600 hover:bg-zinc-100 hover:text-indigo-600 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      >
                        4. Xuất bản
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
