"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PenguMascot } from "@/brand/components/PenguMascot";
import { penguReact } from "@/brand/events/pengu-bus";
import { useToast } from "@/providers/ToastProvider";
import { apiClient, downloadFileFromApi } from "@/lib/api";
import { request } from "@/shared/api/client";
import { ComicsCleanupDrawer } from "@/features/comics/components/ComicsCleanupDrawer";
import {
  EditorialHeader,
  PrintMatFrame,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";
import { PaginationControls } from "@/shared/ui/PaginationControls";
import {
  getStoryDirectionMeta,
  STORY_DIRECTIONS,
} from "@/features/comics/config/story-directions";
import type { ArtStyleResponseDto } from "@/features/art-styles/types";
import type {
  ComicLibraryItemDto,
  ComicLibraryResponseDto,
  ComicLibraryStageDto,
  ComicStatus,
} from "@/features/comics/types";

const PAGE_SIZE_OPTIONS = [12, 24, 48];
const STAGE_TABS: Array<{
  key: ComicLibraryStageDto | "ALL";
  label: string;
}> = [
  { key: "ALL", label: "Tất cả" },
  { key: "RENDERED", label: "Đã render" },
  { key: "ARTWORK_ONLY", label: "Đã có tranh" },
  { key: "STORYBOARD_ONLY", label: "Có storyboard" },
  { key: "NOT_STARTED", label: "Chưa bắt đầu" },
];

const STATUS_OPTIONS: Array<{ value: ComicStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "Mọi trạng thái" },
  { value: "DRAFT", label: "Nháp" },
  { value: "QUEUED", label: "Đang chờ" },
  { value: "GENERATING", label: "Đang tạo" },
  { value: "NEEDS_REVIEW", label: "Chờ duyệt" },
  { value: "APPROVED", label: "Đã duyệt" },
  { value: "FAILED", label: "Thất bại" },
];

type TimeRange = "ALL" | "TODAY" | "7D" | "30D" | "90D" | "CUSTOM";

function getCreatedAtRange(
  range: TimeRange,
  fromDate: string,
  toDate: string,
): { createdFrom?: string; createdTo?: string; error?: string } {
  if (range === "ALL") return {};

  if (range === "CUSTOM") {
    if (!fromDate || !toDate) {
      return { error: "Chọn ngày bắt đầu và ngày kết thúc." };
    }
    if (fromDate > toDate) {
      return { error: "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc." };
    }

    const start = new Date(`${fromDate}T00:00:00`);
    const endExclusive = new Date(`${toDate}T00:00:00`);
    endExclusive.setDate(endExclusive.getDate() + 1);
    return {
      createdFrom: start.toISOString(),
      createdTo: endExclusive.toISOString(),
    };
  }

  const now = new Date();
  const start = new Date(now);
  if (range === "TODAY") {
    start.setHours(0, 0, 0, 0);
    const endExclusive = new Date(start);
    endExclusive.setDate(endExclusive.getDate() + 1);
    return {
      createdFrom: start.toISOString(),
      createdTo: endExclusive.toISOString(),
    };
  }

  const days = range === "7D" ? 7 : range === "30D" ? 30 : 90;
  start.setDate(start.getDate() - days);
  return { createdFrom: start.toISOString(), createdTo: now.toISOString() };
}

export default function ComicsLibraryPage() {
  const toast = useToast();
  const [library, setLibrary] = useState<ComicLibraryResponseDto | null>(null);
  const [artStyles, setArtStyles] = useState<ArtStyleResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ComicStatus | "ALL">("ALL");
  const [stage, setStage] = useState<ComicLibraryStageDto | "ALL">("ALL");
  const [artStyleId, setArtStyleId] = useState("ALL");
  const [direction, setDirection] = useState("ALL");
  const [timeRange, setTimeRange] = useState<TimeRange>("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState<
    "updatedAt_desc" | "createdAt_desc" | "createdAt_asc" | "title_asc"
  >("updatedAt_desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [showCleanupDrawer, setShowCleanupDrawer] = useState(false);
  const requestSequence = useRef(0);

  const createdAtRange = useMemo(
    () => getCreatedAtRange(timeRange, fromDate, toDate),
    [timeRange, fromDate, toDate],
  );

  const loadLibrary = useCallback(async () => {
    if (createdAtRange.error) {
      setLoading(false);
      return;
    }

    const currentRequest = ++requestSequence.current;
    setLoading(true);
    try {
      const data = await apiClient.getComicLibrary({
        page,
        pageSize,
        q: search || undefined,
        status: status === "ALL" ? undefined : status,
        stage: stage === "ALL" ? undefined : stage,
        artStyleId: artStyleId === "ALL" ? undefined : artStyleId,
        direction: direction === "ALL" ? undefined : direction,
        createdFrom: createdAtRange.createdFrom,
        createdTo: createdAtRange.createdTo,
        sort,
      });
      if (currentRequest !== requestSequence.current) return;
      setLibrary(data);
      if (data.pagination.page !== page) setPage(data.pagination.page);
    } catch (error) {
      if (currentRequest === requestSequence.current) {
        toast.fromError(error, "Không tải được thư viện Comic");
      }
    } finally {
      if (currentRequest === requestSequence.current) setLoading(false);
    }
  }, [
    artStyleId,
    direction,
    createdAtRange,
    page,
    pageSize,
    search,
    sort,
    stage,
    status,
    toast,
  ]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadLibrary();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [loadLibrary]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

  useEffect(() => {
    void apiClient
      .getArtStyles()
      .then(setArtStyles)
      .catch((error) =>
        toast.fromError(error, "Không tải được danh sách phong cách vẽ"),
      );
  }, [toast]);

  const items = library?.items ?? [];
  const pagination = library?.pagination;
  const totalStageCount = library
    ? Object.values(library.stageCounts).reduce((sum, count) => sum + count, 0)
    : 0;

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setStatus("ALL");
    setStage("ALL");
    setArtStyleId("ALL");
    setTimeRange("ALL");
    setFromDate("");
    setToDate("");
    setSort("updatedAt_desc");
    setPage(1);
  }

  async function handleQuickZip(item: ComicLibraryItemDto) {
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

  async function handleBulkDeleteSelected() {
    if (selectedIds.size === 0) return;
    if (
      !window.confirm(
        `Xóa vĩnh viễn ${selectedIds.size} bộ truyện đã chọn và toàn bộ ảnh PNG trên Storage? (Các bộ đang có lịch hẹn đăng MXH sẽ tự động được giữ lại.)`,
      )
    ) {
      return;
    }
    setBulkDeleting(true);
    try {
      const res = await request<{
        deletedCount: number;
        protectedCount: number;
        freedAssetsCount: number;
        freedBytes: number;
      }>("/comics/bulk-delete", {
        method: "POST",
        body: JSON.stringify({
          ids: Array.from(selectedIds),
          dryRun: false,
        }),
      });
      const mb = (res.freedBytes / (1024 * 1024)).toFixed(2);
      toast.success(
        `Đã xóa ${res.deletedCount} bộ truyện · Giải phóng ${res.freedAssetsCount} ảnh (${mb} MB).${
          res.protectedCount > 0
            ? ` Giữ lại ${res.protectedCount} bộ đang hẹn đăng.`
            : ""
        }`,
      );
      setSelectedIds(new Set());
      await loadLibrary();
    } catch (error) {
      toast.fromError(error, "Không thể xóa hàng loạt bộ truyện");
    } finally {
      setBulkDeleting(false);
    }
  }

  return (
    <div>
      <EditorialHeader
        eyebrow="XƯỞNG TRUYỆN"
        eyebrowIndex="04"
        title="Thư viện Xưởng Truyện"
        serifSubtitle="Từ kịch bản phân cảnh đến bộ slide hoàn chỉnh."
        actions={
          <>
            <StudioButton
              variant="secondary"
              onClick={() => setShowCleanupDrawer(true)}
            >
              Dọn nhanh bản nháp
            </StudioButton>
            <StudioButton
              variant="secondary"
              onClick={() => void loadLibrary()}
            >
              Làm mới
            </StudioButton>
            <Link href="/stories">
              <StudioButton variant="primary">+ Tạo Truyện mới</StudioButton>
            </Link>
          </>
        }
      />

      <section className="mb-6 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="grid gap-1.5 text-xs text-ink-secondary">
            <span>Tìm comic, truyện hoặc phong cách</span>
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Nhập từ khóa..."
              className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
            />
          </label>

          <label className="grid gap-1.5 text-xs text-ink-secondary">
            <span>Trạng thái xử lý</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as ComicStatus | "ALL");
                setPage(1);
              }}
              className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1.5 text-xs text-ink-secondary">
            <span>Hướng đi</span>
            <select
              value={direction}
              onChange={(event) => {
                setDirection(event.target.value);
                setPage(1);
              }}
              className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
            >
              <option value="ALL">Mọi hướng đi</option>
              {STORY_DIRECTIONS.map((dir) => (
                <option key={dir.id} value={dir.id}>
                  {dir.name}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1.5 text-xs text-ink-secondary">
            <span>Phong cách vẽ</span>
            <select
              value={artStyleId}
              onChange={(event) => {
                setArtStyleId(event.target.value);
                setPage(1);
              }}
              className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
            >
              <option value="ALL">Mọi phong cách</option>
              {artStyles.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.name}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1.5 text-xs text-ink-secondary">
            <span>Thời gian tạo</span>
            <select
              value={timeRange}
              onChange={(event) => {
                setTimeRange(event.target.value as TimeRange);
                setPage(1);
              }}
              className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
            >
              <option value="ALL">Mọi thời gian</option>
              <option value="TODAY">Hôm nay</option>
              <option value="7D">7 ngày qua</option>
              <option value="30D">30 ngày qua</option>
              <option value="90D">90 ngày qua</option>
              <option value="CUSTOM">Khoảng tùy chọn</option>
            </select>
          </label>

          <label className="grid gap-1.5 text-xs text-ink-secondary">
            <span>Sắp xếp</span>
            <select
              value={sort}
              onChange={(event) => {
                setSort(
                  event.target.value as
                    | "updatedAt_desc"
                    | "createdAt_desc"
                    | "createdAt_asc"
                    | "title_asc",
                );
                setPage(1);
              }}
              className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
            >
              <option value="updatedAt_desc">Cập nhật gần đây</option>
              <option value="createdAt_desc">Mới tạo</option>
              <option value="createdAt_asc">Cũ nhất</option>
              <option value="title_asc">Tên A–Z</option>
            </select>
          </label>

          {timeRange === "CUSTOM" && (
            <>
              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Từ ngày</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(event) => {
                    setFromDate(event.target.value);
                    setPage(1);
                  }}
                  className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Đến hết ngày</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(event) => {
                    setToDate(event.target.value);
                    setPage(1);
                  }}
                  className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
            </>
          )}
        </div>

        {createdAtRange.error && (
          <p role="alert" className="text-sm text-vermilion">
            {createdAtRange.error}
          </p>
        )}

        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline">
          <div className="flex flex-wrap gap-x-6">
            {STAGE_TABS.map((tab) => {
              const active = stage === tab.key;
              const count =
                tab.key === "ALL"
                  ? totalStageCount
                  : (library?.stageCounts[tab.key] ?? 0);
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStage(tab.key);
                    setPage(1);
                  }}
                  aria-pressed={active}
                  className={`-mb-px inline-flex min-h-11 items-center gap-1.5 border-b-2 text-sm transition ${
                    active
                      ? "border-vermilion text-ink"
                      : "border-transparent text-ink-secondary hover:text-ink"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-xs">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="mb-2 flex flex-wrap items-center gap-3">
            <label className="flex min-h-11 items-center gap-2 text-xs text-ink-secondary">
              Mỗi trang
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
                className="min-h-11 border border-hairline bg-canvas px-2 text-sm text-ink outline-none focus:border-vermilion"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <StudioButton variant="secondary" onClick={clearFilters}>
              Xóa bộ lọc
            </StudioButton>
          </div>
        </div>

        {/* Bulk Selection Bar */}
        {items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border border-hairline bg-surface px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 font-mono text-ink">
                <input
                  type="checkbox"
                  checked={
                    items.length > 0 &&
                    items.every((it) => selectedIds.has(it.comic.id))
                  }
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedIds(new Set(items.map((it) => it.comic.id)));
                    } else {
                      setSelectedIds(new Set());
                    }
                  }}
                  className="accent-[var(--accent)]"
                />
                <span>Chọn tất cả trang này ({items.length})</span>
              </label>
              {selectedIds.size > 0 && (
                <span className="font-mono text-vermilion">
                  Đang chọn {selectedIds.size} bộ
                </span>
              )}
            </div>
            {selectedIds.size > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="font-mono text-ink-secondary hover:text-ink"
                >
                  Bỏ chọn
                </button>
                <StudioButton
                  variant="primary"
                  size="sm"
                  disabled={bulkDeleting}
                  onClick={() => void handleBulkDeleteSelected()}
                >
                  {bulkDeleting
                    ? "Đang xóa..."
                    : `Xóa ${selectedIds.size} bộ & dọn ảnh`}
                </StudioButton>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Comic Card Grid */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: Math.min(pageSize, 6) }, (_, index) => (
            <div key={index} className="sc-panel h-96 animate-pulse" />
          ))}
        </div>
      ) : createdAtRange.error ? (
        <div className="sc-panel p-10 text-center text-sm text-ink-secondary">
          Hãy chọn khoảng thời gian hợp lệ để xem kết quả.
        </div>
      ) : items.length === 0 ? (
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
          {items.map((item, idx) => {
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
                    <label className="inline-flex items-center gap-2 font-mono text-xs text-ink-secondary">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(comic.id)}
                        onChange={(e) => {
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(comic.id);
                            else next.delete(comic.id);
                            return next;
                          });
                        }}
                        className="accent-[var(--accent)]"
                      />
                      <span>
                        ISSUE{" "}
                        {String((page - 1) * pageSize + idx + 1).padStart(2, "0")}{" "}
                        · {getStoryDirectionMeta(comic.direction).shortLabel}
                      </span>
                    </label>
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
                          Hiển thị v{item.displayVersionNumber} ·{" "}
                          {item.versionCount} bản
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StudioButton
                        variant="secondary"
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
                      <button
                        type="button"
                        disabled={bulkDeleting}
                        onClick={async () => {
                          if (
                            !window.confirm(
                              `Xóa vĩnh viễn bộ truyện "${comic.title}" và toàn bộ ảnh PNG trên Storage?`,
                            )
                          ) {
                            return;
                          }
                          setBulkDeleting(true);
                          try {
                            const res = await request<{
                              freedAssetsCount: number;
                              freedBytes: number;
                            }>(`/comics/${encodeURIComponent(comic.id)}`, {
                              method: "DELETE",
                            });
                            const mb = (
                              res.freedBytes /
                              (1024 * 1024)
                            ).toFixed(2);
                            toast.success(
                              `Đã xóa "${comic.title}" · Giải phóng ${res.freedAssetsCount} ảnh (${mb} MB).`,
                            );
                            await loadLibrary();
                          } catch (err) {
                            toast.fromError(err, "Xóa bộ truyện thất bại");
                          } finally {
                            setBulkDeleting(false);
                          }
                        }}
                        className="border border-hairline px-2.5 py-2 font-mono text-xs text-ink-secondary transition hover:border-[var(--status-warn)] hover:text-[var(--status-warn)]"
                      >
                        Xóa
                      </button>
                    </div>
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

      {!loading &&
        !createdAtRange.error &&
        pagination &&
        pagination.total > 0 && (
          <div className="mt-6">
            <PaginationControls
              page={pagination.page}
              pageSize={pagination.pageSize}
              totalItems={pagination.total}
              totalPages={pagination.totalPages}
              ariaLabel="Phân trang thư viện Xưởng Truyện"
              onPageChange={setPage}
            />
          </div>
        )}

      <ComicsCleanupDrawer
        open={showCleanupDrawer}
        onClose={() => setShowCleanupDrawer(false)}
        onCleaned={async () => {
          setSelectedIds(new Set());
          await loadLibrary();
        }}
      />
    </div>
  );
}
