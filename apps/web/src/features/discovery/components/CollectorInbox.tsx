"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
import { AiScoreBadge } from "@/shared/ui/AiScoreBadge";
import { StudioButton } from "@/shared/ui/primitives";
import { PaginationControls } from "@/shared/ui/PaginationControls";
import type { StoryResponseDto } from "@/shared/types/story";
import { CandidateDetailPane } from "./CandidateDetailPane";

type SortMode =
  | "newest"
  | "overallScore"
  | "emotionScore"
  | "visualScore"
  | "longest"
  | "shortest";

interface CollectorInboxProps {
  candidates: StoryResponseDto[];
  loading: boolean;
  onRefresh: () => void | Promise<void>;
  onActionDone: () => void | Promise<void>;
}

export function CollectorInbox({
  candidates,
  loading,
  onRefresh,
  onActionDone,
}: CollectorInboxProps) {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [decisionFilter, setDecisionFilter] = useState("ALL");
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState<SortMode>("newest");
  const [minChars, setMinChars] = useState(0);
  const [extractorFilter, setExtractorFilter] = useState("ALL");
  const [scoringFilter, setScoringFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState<
    "ALL" | "today" | "7d" | "30d"
  >("ALL");
  const [dateFilterReferenceTime, setDateFilterReferenceTime] = useState(0);
  const [tagFilter, setTagFilter] = useState("ALL");
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const availableSources = useMemo(() => {
    const names = new Set<string>();
    for (const item of candidates) {
      const disc = (item.metadata as Record<string, any> | undefined)?.discovery;
      const name = disc?.sourceName || item.sourceTitle;
      if (name) names.add(String(name));
    }
    return Array.from(names).sort();
  }, [candidates]);

  const availableTags = useMemo(() => {
    const tags = new Set<string>();
    for (const item of candidates) {
      const disc = (item.metadata as Record<string, any> | undefined)?.discovery;
      if (Array.isArray(disc?.score?.tags)) {
        for (const t of disc.score.tags) {
          if (typeof t === "string" && t.trim()) tags.add(t.trim());
        }
      }
    }
    return Array.from(tags).sort();
  }, [candidates]);

  const resetFilters = () => {
    setSearch("");
    setSourceFilter("ALL");
    setDecisionFilter("ALL");
    setMinScore(0);
    setSortBy("newest");
    setMinChars(0);
    setExtractorFilter("ALL");
    setScoringFilter("ALL");
    setDateFilter("ALL");
    setDateFilterReferenceTime(0);
    setTagFilter("ALL");
    setBookmarkedOnly(false);
    setPage(1);
  };

  const filtered = useMemo(() => {
    const now = dateFilterReferenceTime;
    const list = candidates.filter((item) => {
      const disc = (item.metadata as Record<string, any> | undefined)?.discovery;
      const sourceName = disc?.sourceName || item.sourceTitle || "";
      const decision = disc?.decision || "PENDING";
      const overall = Number(disc?.score?.overallScore ?? 0);
      const charLen = item.originalText?.length ?? 0;
      const extractor = disc?.extractor || "rss-feed";
      const scoringStatus = disc?.scoringStatus || "IDLE";

      if (sourceFilter !== "ALL" && sourceName !== sourceFilter) return false;
      if (decisionFilter !== "ALL" && decision !== decisionFilter) return false;
      if (minScore > 0 && overall < minScore) return false;
      if (minChars > 0 && charLen < minChars) return false;
      if (extractorFilter !== "ALL" && extractor !== extractorFilter)
        return false;
      if (scoringFilter !== "ALL" && scoringStatus !== scoringFilter)
        return false;
      if (bookmarkedOnly && !disc?.isBookmarked) return false;

      if (tagFilter !== "ALL") {
        const tags: string[] = Array.isArray(disc?.score?.tags)
          ? disc.score.tags
          : [];
        if (!tags.includes(tagFilter)) return false;
      }

      if (dateFilter !== "ALL") {
        const createdMs = new Date(item.createdAt).getTime();
        const maxAgeMs =
          dateFilter === "today"
            ? 24 * 60 * 60 * 1000
            : dateFilter === "7d"
              ? 7 * 24 * 60 * 60 * 1000
              : 30 * 24 * 60 * 60 * 1000;
        if (now - createdMs > maxAgeMs) return false;
      }

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay =
          `${item.title} ${item.originalText ?? ""} ${sourceName} ${disc?.editorNote ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const discA = (a.metadata as Record<string, any> | undefined)?.discovery;
      const discB = (b.metadata as Record<string, any> | undefined)?.discovery;

      if (sortBy === "newest") {
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
      if (sortBy === "emotionScore") {
        return (
          Number(discB?.score?.emotionScore ?? -1) -
          Number(discA?.score?.emotionScore ?? -1)
        );
      }
      if (sortBy === "visualScore") {
        return (
          Number(discB?.score?.visualScore ?? -1) -
          Number(discA?.score?.visualScore ?? -1)
        );
      }
      if (sortBy === "longest") {
        return (b.originalText?.length ?? 0) - (a.originalText?.length ?? 0);
      }
      if (sortBy === "shortest") {
        return (a.originalText?.length ?? 0) - (b.originalText?.length ?? 0);
      }
      return (
        Number(discB?.score?.overallScore ?? -1) -
        Number(discA?.score?.overallScore ?? -1)
      );
    });
  }, [
    candidates,
    sourceFilter,
    decisionFilter,
    minScore,
    minChars,
    extractorFilter,
    scoringFilter,
    bookmarkedOnly,
    tagFilter,
    dateFilter,
    dateFilterReferenceTime,
    search,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleItems = useMemo(
    () =>
      filtered.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize,
      ),
    [currentPage, filtered, pageSize],
  );

  const activeStory =
    visibleItems.find((c) => c.id === selectedId) ?? visibleItems[0] ?? null;

  const handleScore = useCallback(
    async (storyId: string) => {
      setBusyId(storyId);
      try {
        await apiClient.scoreCandidate(storyId);
        toast.info("Đã đẩy bài vào hàng đợi AI chấm điểm.");
        await onActionDone();
      } catch (err) {
        toast.fromError(err, "Không thể đẩy chấm điểm AI");
      } finally {
        setBusyId(null);
      }
    },
    [onActionDone, toast],
  );

  const handleDecision = useCallback(
    async (
      storyId: string,
      decision: "APPROVED" | "REJECTED",
      autoAdapt: boolean,
    ) => {
      setBusyId(storyId);
      try {
        await apiClient.decideCandidate(storyId, { decision, autoAdapt });
        if (decision === "APPROVED") {
          toast.success(
            "Đã duyệt câu chuyện.",
            "Đã tự động đẩy sang Kho truyện để chuyển thể.",
          );
          penguReact("STORY_APPROVED");
        } else {
          toast.info("Đã bỏ qua bài viết.");
        }
        await onActionDone();
      } catch (err) {
        toast.fromError(err, "Không thể cập nhật quyết định");
      } finally {
        setBusyId(null);
      }
    },
    [onActionDone, toast],
  );

  const handleDelete = useCallback(
    async (storyId: string) => {
      if (
        !window.confirm("Xóa vĩnh viễn câu chuyện này khỏi cơ sở dữ liệu?")
      ) {
        return;
      }
      setBusyId(storyId);
      try {
        await apiClient.deleteCandidate(storyId);
        setCheckedIds((prev) => {
          const next = new Set(prev);
          next.delete(storyId);
          return next;
        });
        toast.success("Đã xóa vĩnh viễn câu chuyện.");
        await onActionDone();
      } catch (err) {
        toast.fromError(err, "Không thể xóa câu chuyện này");
      } finally {
        setBusyId(null);
      }
    },
    [onActionDone, toast],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!activeStory || visibleItems.length === 0) return;

      const idx = visibleItems.findIndex((c) => c.id === activeStory.id);
      if (e.key === "ArrowDown" && idx < visibleItems.length - 1) {
        e.preventDefault();
        setSelectedId(visibleItems[idx + 1].id);
      } else if (e.key === "ArrowUp" && idx > 0) {
        e.preventDefault();
        setSelectedId(visibleItems[idx - 1].id);
      } else if (e.key.toLowerCase() === "a") {
        e.preventDefault();
        void handleDecision(activeStory.id, "APPROVED", true);
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        void handleDecision(activeStory.id, "REJECTED", false);
      } else if (e.key === "Delete") {
        e.preventDefault();
        void handleDelete(activeStory.id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeStory, visibleItems, handleDecision, handleDelete]);

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (checkedIds.size === filtered.length && filtered.length > 0) {
      setCheckedIds(new Set());
    } else {
      setCheckedIds(new Set(filtered.map((c) => c.id)));
    }
  };

  const handleBulkAction = async (
    action: "APPROVE" | "REJECT" | "DELETE" | "RESCORE",
  ) => {
    const ids = Array.from(checkedIds);
    if (ids.length === 0) return;
    if (
      action === "DELETE" &&
      !window.confirm(`Xóa vĩnh viễn ${ids.length} câu chuyện đã chọn?`)
    ) {
      return;
    }

    setBulkBusy(true);
    try {
      const res = await apiClient.bulkCandidateAction({
        ids,
        action,
        autoAdapt: action === "APPROVE",
      });
      setCheckedIds(new Set());
      if (action === "DELETE" && res.skippedLinkedCount) {
        toast.warning(
          `Đã xóa ${res.processedCount} câu chuyện`,
          `Giữ lại ${res.skippedLinkedCount} bài vì đã có Comic liên kết`,
        );
      } else {
        toast.success(
          `Đã thực hiện ${action} cho ${res.processedCount} câu chuyện.`,
        );
      }
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Thao tác hàng loạt thất bại");
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2>Hộp thư biên tập</h2>
        <span className="font-mono text-xs tracking-[0.09em] text-ink-secondary">
          {String(filtered.length).padStart(2, "0")} BÀI HIỂN THỊ
        </span>
      </div>

      <div className="sc-panel">
        {/* Main Filter & Sort Bar matching prototype Collector.tsx line 63 */}
        <div className="flex flex-wrap gap-2 border-b border-hairline p-3">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm trong hộp thư…"
            className="min-w-0 grow basis-48"
          />
          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">Mọi nguồn ({candidates.length})</option>
            {availableSources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
          <select
            value={decisionFilter}
            onChange={(e) => {
              setDecisionFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="PENDING">Chờ duyệt</option>
            <option value="APPROVED">Đã duyệt</option>
            <option value="REJECTED">Bỏ qua</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortMode);
              setPage(1);
            }}
          >
            <option value="newest">Mới nhất</option>
            <option value="overallScore">Điểm tổng cao nhất</option>
            <option value="emotionScore">Điểm cảm xúc</option>
            <option value="visualScore">Điểm hình ảnh</option>
            <option value="longest">Dài → Ngắn</option>
            <option value="shortest">Ngắn → Dài</option>
          </select>
          <StudioButton
            variant="secondary"
            onClick={() => setShowAdvanced((v) => !v)}
          >
            Lọc nâng cao
          </StudioButton>
          <StudioButton variant="secondary" onClick={() => void onRefresh()}>
            Làm mới
          </StudioButton>

          {showAdvanced && (
            <div className="flex w-full flex-wrap items-end gap-3 border-t border-hairline pt-3">
              <select
                value={minScore}
                onChange={(e) => {
                  setMinScore(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={0}>Mọi điểm AI</option>
                <option value={60}>Điểm &gt;= 60</option>
                <option value={75}>Điểm &gt;= 75</option>
                <option value={85}>Điểm &gt;= 85</option>
              </select>
              <select
                value={minChars}
                onChange={(e) => {
                  setMinChars(Number(e.target.value));
                  setPage(1);
                }}
              >
                <option value={0}>Mọi độ dài</option>
                <option value={400}>&gt;= 400 ký tự</option>
                <option value={800}>&gt;= 800 ký tự</option>
                <option value={1500}>&gt;= 1.500 ký tự</option>
              </select>
              <select
                value={extractorFilter}
                onChange={(e) => {
                  setExtractorFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">Mọi bộ bóc bài</option>
                <option value="readability">Readability</option>
                <option value="jina-reader">Jina Reader</option>
                <option value="rss-feed">RSS tóm tắt</option>
                <option value="manual">Nhập thủ công</option>
              </select>
              <select
                value={scoringFilter}
                onChange={(e) => {
                  setScoringFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">Mọi trạng thái AI</option>
                <option value="COMPLETED">Đã chấm xong</option>
                <option value="QUEUED">Đang chờ chấm</option>
                <option value="FAILED">Chấm lỗi</option>
                <option value="IDLE">Chưa chấm</option>
              </select>
              <select
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(
                    e.target.value as "ALL" | "today" | "7d" | "30d",
                  );
                  setDateFilterReferenceTime(Date.now());
                  setPage(1);
                }}
              >
                <option value="ALL">Mọi thời gian</option>
                <option value="today">24 giờ qua</option>
                <option value="7d">7 ngày qua</option>
                <option value="30d">30 ngày qua</option>
              </select>
              {availableTags.length > 0 && (
                <select
                  value={tagFilter}
                  onChange={(e) => {
                    setTagFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="ALL">Mọi tag</option>
                  {availableTags.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </select>
              )}
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 border border-hairline px-3 font-semibold">
                <input
                  type="checkbox"
                  checked={bookmarkedOnly}
                  onChange={(e) => {
                    setBookmarkedOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="accent-[var(--accent)]"
                />
                <span>Chỉ bài gắn sao</span>
              </label>
              <StudioButton variant="secondary" onClick={resetFilters}>
                Reset bộ lọc
              </StudioButton>
            </div>
          )}

          {/* Bulk actions + Keyboard hint */}
          <div className="flex w-full flex-wrap items-center gap-2 pt-1">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 border border-hairline px-3 font-semibold">
              <input
                type="checkbox"
                checked={
                  filtered.length > 0 && checkedIds.size === filtered.length
                }
                onChange={toggleSelectAllFiltered}
                className="accent-[var(--accent)]"
              />
              <span>Chọn tất cả</span>
            </label>
            {checkedIds.size > 0 && (
              <>
                <span className="font-mono text-ink-secondary">
                  {checkedIds.size} đã chọn
                </span>
                <StudioButton
                  variant="secondary"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("APPROVE")}
                >
                  Duyệt nhóm
                </StudioButton>
                <StudioButton
                  variant="secondary"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("REJECT")}
                >
                  Bỏ qua nhóm
                </StudioButton>
                <StudioButton
                  variant="secondary"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("RESCORE")}
                >
                  Chấm lại
                </StudioButton>
                <StudioButton
                  variant="secondary"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("DELETE")}
                >
                  Xóa nhóm
                </StudioButton>
              </>
            )}
            <span className="ml-auto hidden font-mono text-xs text-ink-secondary sm:inline">
              ↑/↓ · A duyệt · R bỏ qua · Del xóa
            </span>
          </div>
        </div>

        {/* 2-Column Master-Detail matching prototype Collector.tsx line 67 */}
        {loading ? (
          <div className="p-10 text-center font-mono text-ink-secondary">
            Đang tải dữ liệu thu thập...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-ink-secondary">
            Không có bài phù hợp. Hãy bấm{" "}
            <strong className="text-ink">Reset bộ lọc</strong> hoặc{" "}
            <strong className="text-ink">Quét tất cả nguồn</strong>.
          </div>
        ) : (
          <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            {/* Left Column */}
            <div className="max-h-[700px] overflow-y-auto border-b border-hairline lg:border-r lg:border-b-0">
              {visibleItems.map((story) => {
                const disc = (story.metadata as Record<string, any> | undefined)
                  ?.discovery;
                const score = disc?.score?.overallScore;
                const decision = disc?.decision ?? "PENDING";
                const isSelected = activeStory?.id === story.id;
                const charLen = story.originalText?.length ?? 0;

                return (
                  <div
                    key={story.id}
                    onClick={() => setSelectedId(story.id)}
                    className={`flex cursor-pointer items-start gap-2 border-b border-b-hairline px-2 py-2 transition ${
                      isSelected
                        ? "bg-canvas"
                        : "hover:bg-canvas/50"
                    }`}
                  >
                    <label
                      className="grid h-11 w-11 shrink-0 place-items-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={checkedIds.has(story.id)}
                        onChange={() => toggleCheck(story.id)}
                        className="accent-[var(--accent)]"
                      />
                    </label>
                    <div className="min-w-0 flex-1 py-1.5 pr-2">
                      <div className="flex flex-wrap justify-between gap-x-2 font-semibold text-ink">
                        <span className="line-clamp-2">
                          {disc?.isBookmarked && (
                            <span className="mr-1 text-[var(--status-warn)]">
                              ★
                            </span>
                          )}
                          {story.title}
                        </span>
                        {typeof score === "number" ? (
                          <AiScoreBadge score={score} />
                        ) : (
                          <span className="shrink-0 font-mono text-xs text-ink-secondary">
                            {disc?.scoringStatus ?? "IDLE"}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-ink-secondary">
                        <span>
                          {disc?.sourceName ?? story.sourceTitle ?? "Nguồn"} ·{" "}
                          {charLen.toLocaleString("vi-VN")} ký tự
                        </span>
                        <span className="sc-tag rounded-full">{decision}</span>
                      </div>
                    </div>
                  </div>
                );
              })}

            </div>

            {/* Right Column */}
            <div className="max-h-[700px] overflow-y-auto p-4 sm:p-5">
              {activeStory && (
                <CandidateDetailPane
                  story={activeStory}
                  busy={busyId === activeStory.id}
                  onScore={handleScore}
                  onDecision={handleDecision}
                  onDelete={handleDelete}
                  onActionDone={onActionDone}
                />
              )}
            </div>
          </div>
        )}
        {!loading && filtered.length > 0 && (
          <div className="px-3 pb-3">
            <PaginationControls
              page={currentPage}
              pageSize={pageSize}
              totalItems={filtered.length}
              totalPages={totalPages}
              ariaLabel="Phân trang hộp thư biên tập"
              pageSizeOptions={[20, 40, 80]}
              onPageChange={setPage}
              onPageSizeChange={(nextPageSize) => {
                setPageSize(nextPageSize);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
