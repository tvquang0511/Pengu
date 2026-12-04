"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import { StatusPill, StudioButton } from "@/shared/ui/primitives";
import type { StoryResponseDto } from "@/types/api";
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

const PAGE_SIZE = 20;

export function CollectorInbox({
  candidates,
  loading,
  onRefresh,
  onActionDone,
}: CollectorInboxProps) {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [decisionFilter, setDecisionFilter] = useState("ALL");
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState<SortMode>("newest");
  const [minChars, setMinChars] = useState(0);
  const [extractorFilter, setExtractorFilter] = useState("ALL");
  const [scoringFilter, setScoringFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState<"ALL" | "today" | "7d">("ALL");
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
    setTagFilter("ALL");
    setBookmarkedOnly(false);
    setVisibleCount(PAGE_SIZE);
  };

  const filtered = useMemo(() => {
    const now = Date.now();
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
            : 7 * 24 * 60 * 60 * 1000;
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
    search,
    sortBy,
  ]);

  const visibleItems = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  );

  const activeStory =
    filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? null;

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
      if (!activeStory || filtered.length === 0) return;

      const idx = filtered.findIndex((c) => c.id === activeStory.id);
      if (e.key === "ArrowDown" && idx < filtered.length - 1) {
        e.preventDefault();
        setSelectedId(filtered[idx + 1].id);
      } else if (e.key === "ArrowUp" && idx > 0) {
        e.preventDefault();
        setSelectedId(filtered[idx - 1].id);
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
  }, [activeStory, filtered, handleDecision, handleDelete]);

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
    <section className="sc-panel">
      {/* Main Filter & Sort Bar */}
      <div className="space-y-3 border-b border-hairline p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tiêu đề, nội dung, ghi chú..."
              className="w-56 rounded-md border border-line-strong bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
            />
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
            >
              <option value="ALL">Tất cả nguồn ({candidates.length})</option>
              {availableSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
            <select
              value={decisionFilter}
              onChange={(e) => setDecisionFilter(e.target.value)}
              className="rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
            >
              <option value="ALL">Mọi trạng thái</option>
              <option value="PENDING">Chờ duyệt</option>
              <option value="APPROVED">Đã duyệt</option>
              <option value="REJECTED">Đã loại</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
            >
              <option value="newest">Mới thu thập nhất</option>
              <option value="overallScore">Điểm tổng AI cao nhất</option>
              <option value="emotionScore">Điểm Cảm xúc cao nhất</option>
              <option value="visualScore">Điểm Hình ảnh cao nhất</option>
              <option value="longest">Dài → Ngắn</option>
              <option value="shortest">Ngắn → Dài</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <StudioButton
              variant={showAdvanced ? "primary" : "secondary"}
              size="sm"
              onClick={() => setShowAdvanced((v) => !v)}
            >
              Lọc nâng cao {showAdvanced ? "−" : "+"}
            </StudioButton>
            <StudioButton
              variant="ghost"
              size="sm"
              onClick={() => void onRefresh()}
            >
              Làm mới ({filtered.length})
            </StudioButton>
          </div>
        </div>

        {/* Advanced Filter Drawer */}
        {showAdvanced && (
          <div className="flex flex-wrap items-center gap-2 border border-hairline bg-canvas p-3 text-xs">
            <select
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="rounded border border-line-strong bg-surface px-2 py-1 text-ink"
            >
              <option value={0}>Mọi điểm AI</option>
              <option value={60}>Điểm &gt;= 60</option>
              <option value={75}>Điểm &gt;= 75</option>
              <option value={85}>Điểm &gt;= 85</option>
            </select>
            <select
              value={minChars}
              onChange={(e) => setMinChars(Number(e.target.value))}
              className="rounded border border-line-strong bg-surface px-2 py-1 text-ink"
            >
              <option value={0}>Mọi độ dài</option>
              <option value={400}>&gt;= 400 ký tự</option>
              <option value={800}>&gt;= 800 ký tự</option>
              <option value={1500}>&gt;= 1.500 ký tự</option>
            </select>
            <select
              value={extractorFilter}
              onChange={(e) => setExtractorFilter(e.target.value)}
              className="rounded border border-line-strong bg-surface px-2 py-1 text-ink"
            >
              <option value="ALL">Mọi bộ bóc bài</option>
              <option value="readability">Readability</option>
              <option value="jina-reader">Jina Reader</option>
              <option value="rss-feed">RSS tóm tắt</option>
              <option value="manual">Nhập thủ công</option>
            </select>
            <select
              value={scoringFilter}
              onChange={(e) => setScoringFilter(e.target.value)}
              className="rounded border border-line-strong bg-surface px-2 py-1 text-ink"
            >
              <option value="ALL">Mọi trạng thái AI</option>
              <option value="COMPLETED">Đã chấm xong</option>
              <option value="QUEUED">Đang chờ chấm</option>
              <option value="FAILED">Chấm lỗi</option>
              <option value="IDLE">Chưa chấm</option>
            </select>
            <select
              value={dateFilter}
              onChange={(e) =>
                setDateFilter(e.target.value as "ALL" | "today" | "7d")
              }
              className="rounded border border-line-strong bg-surface px-2 py-1 text-ink"
            >
              <option value="ALL">Mọi thời gian</option>
              <option value="today">24 giờ qua</option>
              <option value="7d">7 ngày qua</option>
            </select>
            {availableTags.length > 0 && (
              <select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="rounded border border-line-strong bg-surface px-2 py-1 text-ink"
              >
                <option value="ALL">Mọi tag</option>
                {availableTags.map((t) => (
                  <option key={t} value={t}>
                    #{t}
                  </option>
                ))}
              </select>
            )}
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-line-strong bg-surface px-2.5 py-1 text-ink-secondary">
              <input
                type="checkbox"
                checked={bookmarkedOnly}
                onChange={(e) => setBookmarkedOnly(e.target.checked)}
                className="accent-[var(--accent-vermilion)]"
              />
              <span>Chỉ bài gắn sao</span>
            </label>
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto font-mono text-[11px] uppercase tracking-[0.1em] text-vermilion hover:underline"
            >
              Reset bộ lọc
            </button>
          </div>
        )}

        {/* Bulk Actions + Keyboard Shortcut Hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-secondary">
              <input
                type="checkbox"
                checked={
                  filtered.length > 0 && checkedIds.size === filtered.length
                }
                onChange={toggleSelectAllFiltered}
                className="accent-[var(--accent-vermilion)]"
              />
              <span className="font-mono text-[11px]">
                Chọn tất cả ({checkedIds.size}/{filtered.length})
              </span>
            </label>
            {checkedIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <StudioButton
                  size="sm"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("APPROVE")}
                >
                  Duyệt ({checkedIds.size})
                </StudioButton>
                <StudioButton
                  variant="secondary"
                  size="sm"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("REJECT")}
                >
                  Bỏ qua ({checkedIds.size})
                </StudioButton>
                <StudioButton
                  variant="ghost"
                  size="sm"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("RESCORE")}
                >
                  Chấm lại ({checkedIds.size})
                </StudioButton>
                <StudioButton
                  variant="danger"
                  size="sm"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("DELETE")}
                >
                  Xóa ({checkedIds.size})
                </StudioButton>
              </div>
            )}
          </div>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted sm:inline">
            ↑/↓ chuyển bài · A duyệt · R bỏ qua · Del xóa
          </span>
        </div>
      </div>

      {/* 2-Column Master-Detail */}
      {loading ? (
        <div className="p-10 text-center font-mono text-xs uppercase tracking-[0.12em] text-ink-muted">
          Đang tải dữ liệu thu thập...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center text-xs text-ink-secondary">
          Chưa có bài viết nào khớp bộ lọc. Hãy bấm{" "}
          <strong className="text-ink">Reset bộ lọc</strong> hoặc{" "}
          <strong className="text-ink">Quét tất cả nguồn đang bật</strong>.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column */}
          <div className="max-h-[700px] divide-y divide-hairline overflow-y-auto border-b border-hairline lg:col-span-5 lg:border-r lg:border-b-0">
            {visibleItems.map((story) => {
              const disc = (story.metadata as Record<string, any> | undefined)
                ?.discovery;
              const score = disc?.score?.overallScore;
              const decision = disc?.decision ?? "PENDING";
              const isSelected = activeStory?.id === story.id;
              const charLen = story.originalText?.length ?? 0;
              const isNew =
                Date.now() - new Date(story.createdAt).getTime() <
                15 * 60 * 1000;

              return (
                <div
                  key={story.id}
                  onClick={() => setSelectedId(story.id)}
                  className={`flex cursor-pointer gap-2.5 border-l-2 p-3.5 transition ${
                    isSelected
                      ? "border-l-vermilion bg-elevated"
                      : "border-l-transparent hover:bg-canvas/70"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checkedIds.has(story.id)}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleCheck(story.id)}
                    className="mt-1 shrink-0 accent-[var(--accent-vermilion)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="line-clamp-2 text-xs font-semibold leading-snug text-ink">
                        {disc?.isBookmarked && (
                          <span className="mr-1 text-[var(--status-warn)]">
                            ★
                          </span>
                        )}
                        {isNew && (
                          <span className="mr-1.5 font-mono text-[9px] uppercase text-vermilion">
                            NEW
                          </span>
                        )}
                        {story.title}
                      </h4>
                      <span
                        className={`shrink-0 font-mono text-[11px] font-medium ${
                          typeof score === "number"
                            ? score >= 75
                              ? "text-[var(--status-ok)]"
                              : "text-[var(--status-warn)]"
                            : "text-ink-muted"
                        }`}
                      >
                        {typeof score === "number"
                          ? `${score}đ`
                          : (disc?.scoringStatus ?? "IDLE")}
                      </span>
                    </div>

                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-secondary">
                      {story.originalText}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[10px] text-ink-muted">
                      <span className="text-ink-secondary">
                        {disc?.sourceName ?? story.sourceTitle ?? "Nguồn"}
                      </span>
                      <span>·</span>
                      <span>{charLen.toLocaleString("vi-VN")} kt</span>
                      {disc?.extractor && (
                        <span className="border border-hairline px-1 py-0.5">
                          {disc.extractor}
                        </span>
                      )}
                      <span className="ml-auto">
                        <StatusPill
                          tone={
                            decision === "APPROVED"
                              ? "ok"
                              : decision === "REJECTED"
                                ? "danger"
                                : "neutral"
                          }
                        >
                          {decision}
                        </StatusPill>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            {visibleCount < filtered.length && (
              <div className="p-3 text-center">
                <StudioButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                >
                  Tải thêm ({filtered.length - visibleCount} bài còn lại)
                </StudioButton>
              </div>
            )}
          </div>

          {/* Right Column */}
          <div className="max-h-[700px] overflow-y-auto p-6 lg:col-span-7">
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
    </section>
  );
}
