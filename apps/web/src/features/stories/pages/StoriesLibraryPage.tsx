"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
import {
  EditorialHeader,
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";
import { PaginationControls } from "@/shared/ui/PaginationControls";
import type { StoryResponseDto, StoryStatus } from "@/features/stories/types";

const STORY_PAGE_SIZES = [12, 24, 48];
type StoryTimeFilter = "ALL" | "TODAY" | "7D" | "30D" | "90D" | "CUSTOM";

function getStoryDateRange(
  filter: StoryTimeFilter,
  fromDate: string,
  toDate: string,
): { from?: Date; to?: Date; error?: string } {
  if (filter === "ALL") return {};
  if (filter === "CUSTOM") {
    if (!fromDate || !toDate) {
      return { error: "Chọn ngày bắt đầu và ngày kết thúc." };
    }
    if (fromDate > toDate) {
      return { error: "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc." };
    }
    const from = new Date(`${fromDate}T00:00:00`);
    const to = new Date(`${toDate}T00:00:00`);
    to.setDate(to.getDate() + 1);
    return { from, to };
  }

  const now = new Date();
  const from = new Date(now);
  if (filter === "TODAY") {
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + 1);
    return { from, to };
  }
  from.setDate(
    from.getDate() - (filter === "7D" ? 7 : filter === "30D" ? 30 : 90),
  );
  return { from, to: now };
}

export default function StoriesPage() {
  const router = useRouter();
  const toast = useToast();

  const [stories, setStories] = useState<StoryResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | StoryStatus>("ALL");
  const [languageFilter, setLanguageFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [timeFilter, setTimeFilter] = useState<StoryTimeFilter>("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sortBy, setSortBy] = useState<
    "newest" | "oldest" | "title"
  >("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newText, setNewText] = useState("");
  const [newSourceUrl, setNewSourceUrl] = useState("");
  const [creating, setCreating] = useState(false);

  const loadStories = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.getStories();
      setStories(data);
    } catch (error) {
      toast.fromError(error, "Không tải được danh sách truyện");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  const dateRange = useMemo(
    () => getStoryDateRange(timeFilter, fromDate, toDate),
    [timeFilter, fromDate, toDate],
  );
  const languages = useMemo(
    () => Array.from(new Set(stories.map((story) => story.language))).sort(),
    [stories],
  );
  const sources = useMemo(
    () =>
      Array.from(
        new Set(
          stories
            .map((story) => story.sourceTitle?.trim())
            .filter((source): source is string => Boolean(source)),
        ),
      ).sort(),
    [stories],
  );

  const filteredStories = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = stories.filter((s) => {
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (languageFilter !== "ALL" && s.language !== languageFilter)
        return false;
      if (sourceFilter !== "ALL" && s.sourceTitle !== sourceFilter)
        return false;
      if (dateRange.from || dateRange.to) {
        const createdAt = new Date(s.createdAt).getTime();
        if (dateRange.from && createdAt < dateRange.from.getTime())
          return false;
        if (dateRange.to && createdAt >= dateRange.to.getTime()) return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.summary ?? "").toLowerCase().includes(q) ||
        (s.originalText ?? "").toLowerCase().includes(q) ||
        (s.sourceTitle ?? "").toLowerCase().includes(q)
      );
    });
    return filtered.sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title);
      const timeDifference =
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return sortBy === "newest" ? timeDifference : -timeDifference;
    });
  }, [
    dateRange,
    languageFilter,
    search,
    sortBy,
    sourceFilter,
    statusFilter,
    stories,
  ]);
  const totalPages = Math.max(1, Math.ceil(filteredStories.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStories = filteredStories.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  async function handleCreateStory(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newText.trim()) {
      toast.warning("Vui lòng nhập tiêu đề và nội dung truyện.");
      return;
    }
    setCreating(true);
    try {
      const created = await apiClient.createStory({
        title: newTitle.trim(),
        originalText: newText.trim(),
        sourceUrl: newSourceUrl.trim() || undefined,
        language: "vi",
      });
      toast.success("Đã tạo truyện mới.");
      setShowCreateModal(false);
      setNewTitle("");
      setNewText("");
      setNewSourceUrl("");
      router.push(`/stories/${created.id}`);
    } catch (error) {
      toast.fromError(error, "Tạo truyện thất bại");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div>
      <EditorialHeader
        eyebrow="PHÒNG BIÊN TẬP"
        eyebrowIndex="03"
        title="Kho truyện"
        serifSubtitle="Mỗi tập truyện bắt đầu từ một nhịp cảm xúc."
        actions={
          <StudioButton onClick={() => setShowCreateModal(true)}>
            + Nhập truyện mới
          </StudioButton>
        }
      />

      <section className="mb-6 space-y-4">
        <div className="flex flex-wrap gap-x-6 border-b border-hairline">
          {(
            [
              { value: "ALL", label: "Tất cả" },
              { value: "DRAFT", label: "Nháp" },
              { value: "READY", label: "Sẵn sàng" },
              { value: "ARCHIVED", label: "Đã lưu trữ" },
            ] as const
          ).map((tab) => {
            const count =
              tab.value === "ALL"
                ? stories.length
                : stories.filter((story) => story.status === tab.value).length;
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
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

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Tìm tiêu đề, nội dung, nguồn..."
            aria-label="Tìm trong kho truyện"
            className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
          />
          <select
            value={languageFilter}
            onChange={(event) => {
              setLanguageFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Lọc truyện theo ngôn ngữ"
            className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
          >
            <option value="ALL">Mọi ngôn ngữ</option>
            {languages.map((language) => (
              <option key={language} value={language}>
                {language.toUpperCase()}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(event) => {
              setSourceFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Lọc truyện theo nguồn"
            className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
          >
            <option value="ALL">Mọi nguồn</option>
            {sources.map((source) => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
          <select
            value={timeFilter}
            onChange={(event) => {
              setTimeFilter(event.target.value as StoryTimeFilter);
              setPage(1);
            }}
            aria-label="Lọc truyện theo thời gian tạo"
            className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
          >
            <option value="ALL">Mọi thời gian</option>
            <option value="TODAY">Hôm nay</option>
            <option value="7D">7 ngày qua</option>
            <option value="30D">30 ngày qua</option>
            <option value="90D">90 ngày qua</option>
            <option value="CUSTOM">Khoảng tùy chọn</option>
          </select>
          <select
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value as "newest" | "oldest" | "title");
              setPage(1);
            }}
            aria-label="Sắp xếp kho truyện"
            className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
          >
            <option value="newest">Mới nhất</option>
            <option value="oldest">Cũ nhất</option>
            <option value="title">Tiêu đề A–Z</option>
          </select>
          {timeFilter === "CUSTOM" && (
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
                  className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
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
                  className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
            </>
          )}
          <StudioButton
            variant="secondary"
            onClick={() => {
              setSearch("");
              setStatusFilter("ALL");
              setLanguageFilter("ALL");
              setSourceFilter("ALL");
              setTimeFilter("ALL");
              setFromDate("");
              setToDate("");
              setSortBy("newest");
              setPage(1);
            }}
          >
            Xóa bộ lọc
          </StudioButton>
        </div>
        {dateRange.error && (
          <p role="alert" className="text-sm text-vermilion">
            {dateRange.error}
          </p>
        )}
      </section>

      {/* Story Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="sc-panel h-52 animate-pulse" />
          ))}
        </div>
      ) : dateRange.error ? (
        <div className="sc-panel p-10 text-center text-sm text-ink-secondary">
          Hãy chọn khoảng thời gian hợp lệ để xem kết quả.
        </div>
      ) : filteredStories.length === 0 ? (
        <div className="sc-panel p-12 text-center text-sm text-ink-secondary">
          Không tìm thấy truyện phù hợp.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pageStories.map((story, idx) => {
            const adaptStatus =
              story.metadata?.adaptation?.adaptationStatus ?? "IDLE";
            const charCount = story.characters?.length ?? 0;

            return (
              <article
                key={story.id}
                className="sc-panel flex min-w-0 flex-col justify-between"
              >
                <div className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink-secondary">
                      SCRIPT{" "}
                      {String((currentPage - 1) * pageSize + idx + 1).padStart(
                        2,
                        "0",
                      )}
                    </span>
                    <StatusPill
                      tone={story.status === "READY" ? "ok" : "neutral"}
                    >
                      {story.status}
                    </StatusPill>
                  </div>

                  <h2 className="my-3 line-clamp-2 text-[20px] leading-snug font-bold tracking-[-0.03em] text-ink">
                    {story.title}
                  </h2>

                  <p className="line-clamp-3 text-sm leading-6 text-ink-secondary">
                    {story.summary || story.originalText || "Chưa có tóm tắt"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-hairline px-4">
                  <span className="font-mono text-xs text-ink-secondary">
                    ADAPT: {adaptStatus} · {charCount} CAST
                  </span>
                  <Link
                    href={`/stories/${story.id}`}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-ink transition hover:text-vermilion"
                  >
                    Mở →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && !dateRange.error && filteredStories.length > 0 && (
        <div className="mt-6">
          <PaginationControls
            page={currentPage}
            pageSize={pageSize}
            totalItems={filteredStories.length}
            totalPages={totalPages}
            ariaLabel="Phân trang kho truyện"
            pageSizeOptions={STORY_PAGE_SIZES}
            onPageChange={setPage}
            onPageSizeChange={(nextPageSize) => {
              setPageSize(nextPageSize);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Create Story Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="sc-panel max-h-[90dvh] w-full max-w-xl overflow-auto p-6">
            <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
              <div>
                <EyebrowLabel index="NEW">NHẬP TRUYỆN THỦ CÔNG</EyebrowLabel>
                <h2 className="sc-display mt-2 text-2xl">
                  Nhập truyện mới<span className="text-vermilion">.</span>
                </h2>
              </div>
              <StudioButton
                variant="secondary"
                size="sm"
                onClick={() => setShowCreateModal(false)}
              >
                Đóng
              </StudioButton>
            </div>

            <form
              onSubmit={(e) => void handleCreateStory(e)}
              className="mt-5 grid gap-4"
            >
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Tiêu đề *</span>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="VD: Tôi và cô ấy chia tay sau 5 năm bên nhau..."
                  className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Nội dung truyện *</span>
                <textarea
                  required
                  rows={7}
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  placeholder="Dán nội dung câu chuyện ngắn vào đây..."
                  className="w-full border border-hairline bg-canvas p-3 text-sm leading-relaxed text-ink outline-none focus:border-vermilion"
                />
              </label>
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Link nguồn (tuỳ chọn)</span>
                <input
                  type="url"
                  value={newSourceUrl}
                  onChange={(e) => setNewSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="min-h-11 w-full border border-hairline bg-canvas px-3 font-mono text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
              <div className="flex gap-2 pt-2">
                <StudioButton
                  variant="secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  Hủy
                </StudioButton>
                <StudioButton type="submit" disabled={creating}>
                  {creating ? "Đang lưu..." : "Lưu & Chuyển thể →"}
                </StudioButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
