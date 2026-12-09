"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PenguMascot } from "@/components/brand/PenguMascot";
import { penguReact } from "@/components/brand/pengu-bus";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, downloadFileFromApi } from "@/lib/api";
import {
  EditorialHeader,
  PrintMatFrame,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";
import type { ComicResponseDto } from "@/types/api";

interface ComicCardSummary {
  comic: ComicResponseDto;
  displayVersionId: string | null;
  displayVersionNumber: number | null;
  versionCount: number;
  totalPanels: number;
  generatedCount: number;
  renderedCount: number;
  thumbnailAssetId: string | null;
  recommendedHref: string;
}

function inspectVersion(
  version: NonNullable<ComicResponseDto["versions"]>[number],
) {
  const panels = version.panels ?? [];
  const totalPanels = version.totalPanels ?? panels.length;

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

  return {
    version,
    totalPanels,
    generatedCount,
    renderedCount,
    thumbnailAssetId: firstRenderedId ?? firstPanelImageId,
  };
}

function summarizeComic(comic: ComicResponseDto): ComicCardSummary {
  const versions = comic.versions ?? [];
  const inspected = versions.map(inspectVersion);

  const chosen =
    inspected.find((v) => v.renderedCount > 0) ??
    inspected.find((v) => v.generatedCount > 0) ??
    inspected[0] ??
    null;

  const totalPanels = chosen?.totalPanels ?? 0;
  const generatedCount = chosen?.generatedCount ?? 0;
  const renderedCount = chosen?.renderedCount ?? 0;
  const thumbnailAssetId = chosen?.thumbnailAssetId ?? null;

  const recommendedHref =
    renderedCount > 0
      ? `/comics/${comic.id}/render`
      : generatedCount > 0
        ? `/comics/${comic.id}/artwork`
        : `/comics/${comic.id}/storyboard`;

  return {
    comic,
    displayVersionId: chosen?.version.id ?? null,
    displayVersionNumber: chosen?.version.versionNumber ?? null,
    versionCount: versions.length,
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
  const [filter, setFilter] = useState<
    "ALL" | "RENDERED" | "GENERATED" | "DRAFT"
  >("ALL");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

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
      if (
        filter === "DRAFT" &&
        (item.generatedCount > 0 || item.renderedCount > 0)
      ) {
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

  async function handleQuickZip(item: ComicCardSummary) {
    if (!item.displayVersionId) return;
    setDownloadingId(item.comic.id);
    try {
      await downloadFileFromApi(
        apiClient.getVersionExportZipUrl(item.comic.id, item.displayVersionId),
        `pengu-${item.comic.id}.zip`,
      );
      toast.success("Đang tải gói ZIP về máy.");
      penguReact("ZIP_EXPORTED");
    } catch (error) {
      toast.fromError(error, "Không thể tải file ZIP");
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div>
      <EditorialHeader
        eyebrow="XƯỞNG TRUYỆN TRANH"
        eyebrowIndex="04"
        title="Thư viện Comic"
        serifSubtitle="Từ kịch bản phân cảnh đến bộ slide hoàn chỉnh."
        actions={
          <>
            <StudioButton variant="secondary" onClick={() => void loadComics()}>
              Làm mới
            </StudioButton>
            <Link href="/stories">
              <StudioButton variant="primary">+ Tạo Comic</StudioButton>
            </Link>
          </>
        }
      />

      {/* Underline Filter Bar matching prototype */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-hairline">
        <div className="flex flex-wrap gap-x-6">
          {[
            { key: "ALL", label: "Tất cả", count: summaries.length },
            {
              key: "RENDERED",
              label: "Đã Render",
              count: summaries.filter((s) => s.renderedCount > 0).length,
            },
            {
              key: "GENERATED",
              label: "Có ảnh vẽ",
              count: summaries.filter((s) => s.generatedCount > 0).length,
            },
            {
              key: "DRAFT",
              label: "Chưa vẽ",
              count: summaries.filter(
                (s) => s.generatedCount === 0 && s.renderedCount === 0,
              ).length,
            },
          ].map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key as typeof filter)}
                className={`-mb-px inline-flex min-h-11 items-center gap-1.5 border-b-2 text-sm transition ${
                  active
                    ? "border-vermilion text-ink"
                    : "border-transparent text-ink-secondary hover:text-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-xs">({tab.count})</span>
              </button>
            );
          })}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm tên comic…"
          className="mb-2 min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion sm:w-64"
        />
      </div>

      {/* Comic Card Grid */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="sc-panel h-96 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="sc-panel flex flex-col items-center p-12 text-center">
          <PenguMascot variant="peek" size="lg" className="mb-3" />
          <p className="text-sm text-ink-secondary">
            Không tìm thấy comic phù hợp.
          </p>
          <Link href="/stories" className="mt-4 inline-block">
            <StudioButton variant="primary">Đi tới Kho truyện →</StudioButton>
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item, idx) => {
            const {
              comic,
              totalPanels,
              generatedCount,
              renderedCount,
              thumbnailAssetId,
            } = item;
            const statusTone =
              comic.status === "APPROVED"
                ? "ok"
                : comic.status === "FAILED"
                  ? "danger"
                  : comic.status === "GENERATING" || comic.status === "QUEUED"
                    ? "vermilion"
                    : "neutral";

            return (
              <article
                key={comic.id}
                className="sc-panel flex min-w-0 flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 px-4 py-3">
                    <span className="font-mono text-xs text-ink-secondary">
                      ISSUE {String(idx + 1).padStart(2, "0")}
                    </span>
                    <StatusPill tone={statusTone}>{comic.status}</StatusPill>
                  </div>

                  {/* Cream Print Mat 4:3 */}
                  <Link href={item.recommendedHref} className="mx-4 block">
                    <PrintMatFrame
                      frameCode={
                        item.displayVersionNumber
                          ? `v${item.displayVersionNumber} · ${renderedCount > 0 ? `${renderedCount}/${totalPanels} RENDERED` : `${generatedCount}/${totalPanels} PANELS`}`
                          : `${generatedCount}/${totalPanels} PANELS`
                      }
                    >
                      {thumbnailAssetId ? (
                        <img
                          src={apiClient.getAssetContentUrl(thumbnailAssetId)}
                          alt={comic.title}
                          className="aspect-[4/3] w-full object-cover transition duration-300 hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="grid aspect-[4/3] w-full place-items-center text-center text-xs text-[#302a23]">
                          Chưa có ảnh xem trước
                        </div>
                      )}
                    </PrintMatFrame>
                  </Link>

                  <div className="grid gap-2.5 p-4">
                    <Link
                      href={item.recommendedHref}
                      className="line-clamp-2 text-[20px] leading-snug font-bold tracking-[-0.03em] text-ink transition hover:text-vermilion"
                    >
                      {comic.title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                      {comic.artStyle?.name && (
                        <span className="sc-tag">{comic.artStyle.name}</span>
                      )}
                      {item.versionCount > 1 && item.displayVersionNumber && (
                        <span className="sc-tag font-mono">
                          Hiển thị v{item.displayVersionNumber} · {item.versionCount} bản
                        </span>
                      )}
                    </div>
                    <StudioButton
                      variant="secondary"
                      className="justify-self-start"
                      disabled={
                        renderedCount === 0 ||
                        !item.displayVersionId ||
                        downloadingId === comic.id
                      }
                      onClick={() => void handleQuickZip(item)}
                    >
                      {downloadingId === comic.id
                        ? "Đang tải ZIP..."
                        : "Tải nhanh gói ZIP ↓"}
                    </StudioButton>
                  </div>
                </div>

                {/* 2x2 Step Links matching prototype */}
                <div className="grid grid-cols-2 border-t border-hairline">
                  {[
                    { code: "01", label: "Kịch bản", slug: "storyboard" },
                    { code: "02", label: "Tranh", slug: "artwork" },
                    { code: "03", label: "Slide", slug: "render" },
                    { code: "04", label: "Xuất", slug: "publish" },
                  ].map((s) => (
                    <Link
                      key={s.slug}
                      href={`/comics/${comic.id}/${s.slug}`}
                      className="inline-flex min-h-11 items-center gap-2 px-4 text-sm font-semibold text-ink transition hover:bg-canvas"
                    >
                      <span className="font-mono text-xs text-ink-secondary">
                        {s.code}
                      </span>
                      <span>{s.label}</span>
                    </Link>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
