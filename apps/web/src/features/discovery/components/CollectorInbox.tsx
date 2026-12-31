"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import {
  estimateRecommendedPanels,
  getStoryDirectionMeta,
} from "@/features/comics/config/story-directions";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import type { StoryResponseDto } from "@/shared/types/story";
import { AiScoreBadge } from "@/shared/ui/AiScoreBadge";
import { PaginationControls } from "@/shared/ui/PaginationControls";
import { StudioButton } from "@/shared/ui/primitives";
import { CandidateDetailPane } from "./CandidateDetailPane";
import { CollectorPurgeDrawer } from "./CollectorPurgeDrawer";

type SortMode =
  | "newest"
  | "overallScore"
  | "emotionScore"
  | "visualScore"
  | "engagement";

type SmartPreset =
  | "PENDING"
  | "HIGH_SCORE"
  | "LOW_SCORE"
  | "REJECTED"
  | "FOREIGN"
  | "BOOKMARKED"
  | "ALL";

interface CollectorInboxProps {
  candidates: StoryResponseDto[];
  loading: boolean;
  onRefresh: () => void | Promise<void>;
  onActionDone: () => void | Promise<void>;
  onOpenQuickCapture?: () => void;
  onSwitchToChannels?: () => void;
}

function getChannelTag(item: StoryResponseDto): string {
  const disc = (item.metadata as Record<string, any> | undefined)?.discovery;
  const extractor = String(disc?.extractor ?? "").toLowerCase();
  const sourceName = String(disc?.sourceName ?? item.sourceTitle ?? "").toLowerCase();
  if (extractor.includes("youtube-data-api") || sourceName.includes("youtube")) {
    return extractor.includes("transcript") ? "YT RADIO" : "YT MV";
  }
  if (extractor.includes("reddit") || sourceName.includes("reddit")) return "REDDIT";
  if (extractor.includes("apify")) return "APIFY";
  if (extractor.includes("seed")) return "SEED";
  if (extractor.includes("telegram")) return "TELEGRAM";
  if (extractor.includes("webhook") || extractor.includes("ingest")) return "WEBHOOK";
  if (extractor.includes("manual")) return "MANUAL";
  return "RSS";
}

function formatShortAge(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}p`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(iso).toLocaleDateString("vi-VN");
}

export function CollectorInbox({
  candidates,
  loading,
  onRefresh,
  onActionDone,
  onOpenQuickCapture,
  onSwitchToChannels,
}: CollectorInboxProps) {
  const toast = useToast();
  const listRef = useRef<HTMLDivElement | null>(null);

  const [preset, setPreset] = useState<SmartPreset>("PENDING");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortMode>("newest");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [decisionOverride, setDecisionOverride] = useState("ALL");
  const [minScore, setMinScore] = useState(0);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showPurgeDrawer, setShowPurgeDrawer] = useState(false);

  const presetCounts = useMemo(() => {
    let pending = 0;
    let highScore = 0;
    let lowScore = 0;
    let rejected = 0;
    let foreign = 0;
    let bookmarked = 0;
    for (const c of candidates) {
      const disc = (c.metadata as Record<string, any> | undefined)?.discovery;
      const decision = disc?.decision || "PENDING";
      const rawScore = disc?.score?.overallScore;
      const hasScore = typeof rawScore === "number";
      const overall = Number(rawScore ?? 0);
      if (decision === "PENDING") pending++;
      if (decision === "REJECTED") rejected++;
      if (overall >= 75) highScore++;
      if (decision === "PENDING" && hasScore && overall <= 50) lowScore++;
      if (c.language !== "vi" && !disc?.localization?.translation?.text) foreign++;
      if (disc?.isBookmarked) bookmarked++;
    }
    return {
      pending,
      highScore,
      lowScore,
      rejected,
      foreign,
      bookmarked,
      all: candidates.length,
    };
  }, [candidates]);

  const availableSources = useMemo(() => {
    const names = new Set<string>();
    for (const item of candidates) {
      const disc = (item.metadata as Record<string, any> | undefined)?.discovery;
      const name = disc?.sourceName || item.sourceTitle;
      if (name) names.add(String(name));
    }
    return Array.from(names).sort();
  }, [candidates]);

  const filtered = useMemo(() => {
    const list = candidates.filter((item) => {
      const disc = (item.metadata as Record<string, any> | undefined)?.discovery;
      const sourceName = disc?.sourceName || item.sourceTitle || "";
      const decision = disc?.decision || "PENDING";
      const overall = Number(disc?.score?.overallScore ?? 0);

      if (preset === "PENDING" && decision !== "PENDING") return false;
      if (preset === "REJECTED" && decision !== "REJECTED") return false;
      if (
        preset === "LOW_SCORE" &&
        !(
          decision === "PENDING" &&
          typeof disc?.score?.overallScore === "number" &&
          overall <= 50
        )
      ) {
        return false;
      }
      if (preset === "HIGH_SCORE" && overall < 75) return false;
      if (
        preset === "FOREIGN" &&
        !(item.language !== "vi" && !disc?.localization?.translation?.text)
      ) {
        return false;
      }
      if (preset === "BOOKMARKED" && !disc?.isBookmarked) return false;

      if (decisionOverride !== "ALL" && decision !== decisionOverride) return false;
      if (sourceFilter !== "ALL" && sourceName !== sourceFilter) return false;
      if (minScore > 0 && overall < minScore) return false;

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

      if (sortBy === "overallScore") {
        return (
          Number(discB?.score?.overallScore ?? -1) -
          Number(discA?.score?.overallScore ?? -1)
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
      if (sortBy === "engagement") {
        return (
          Number(discB?.engagementScore ?? 0) -
          Number(discA?.engagementScore ?? 0)
        );
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    candidates,
    decisionOverride,
    minScore,
    preset,
    search,
    sortBy,
    sourceFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () =>
      filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filtered, currentPage, pageSize],
  );

  // Keep selected item in sync with current filtered list
  useEffect(() => {
    if (pageItems.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !pageItems.some((i) => i.id === selectedId)) {
      setSelectedId(pageItems[0].id);
    }
  }, [pageItems, selectedId]);

  const selectedStory = useMemo(
    () => filtered.find((c) => c.id === selectedId) ?? pageItems[0] ?? null,
    [filtered, pageItems, selectedId],
  );

  const handleScore = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        await apiClient.scoreCandidate(id);
        toast.info("Đã xếp hàng chấm điểm AI");
        await onActionDone();
      } catch (err) {
        toast.fromError(err, "Chấm điểm AI thất bại");
      } finally {
        setBusyId(null);
      }
    },
    [onActionDone, toast],
  );

  const handleDecision = useCallback(
    async (id: string, decision: "APPROVED" | "REJECTED", autoAdapt: boolean) => {
      setBusyId(id);
      const currentIdx = pageItems.findIndex((i) => i.id === id);
      const nextCandidate =
        pageItems[currentIdx + 1] ?? pageItems[currentIdx - 1] ?? null;

      try {
        await apiClient.decideCandidate(id, { decision, autoAdapt });
        if (decision === "APPROVED") {
          toast.success("Đã duyệt truyện sang Kho truyện");
          penguReact("STORY_APPROVED");
        } else {
          toast.info("Đã loại bài khỏi danh sách chờ");
        }
        if (preset === "PENDING" && nextCandidate) {
          setSelectedId(nextCandidate.id);
        }
        await onActionDone();
      } catch (err) {
        toast.fromError(err, "Cập nhật trạng thái thất bại");
      } finally {
        setBusyId(null);
      }
    },
    [onActionDone, pageItems, preset, toast],
  );

  const handleToggleBookmark = useCallback(
    async (story: StoryResponseDto) => {
      const current = Boolean(
        (story.metadata as Record<string, any> | undefined)?.discovery
          ?.isBookmarked,
      );
      try {
        await apiClient.updateCandidate(story.id, { isBookmarked: !current });
        toast.info(current ? "Đã bỏ đánh dấu" : "Đã đánh dấu bài viết");
        await onActionDone();
      } catch (err) {
        toast.fromError(err, "Không thể đổi trạng thái đánh dấu");
      }
    },
    [onActionDone, toast],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      setBusyId(id);
      try {
        await apiClient.deleteCandidate(id);
        toast.success("Đã xóa bài viết");
        await onActionDone();
      } catch (err) {
        toast.fromError(err, "Xóa bài thất bại");
      } finally {
        setBusyId(null);
      }
    },
    [onActionDone, toast],
  );

  const handleBulkAction = async (
    action: "APPROVE" | "REJECT" | "DELETE" | "RESCORE",
  ) => {
    const ids = Array.from(checkedIds);
    if (ids.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await apiClient.bulkCandidateAction({ ids, action });
      toast.success(`Đã xử lý ${res.processedCount} bài viết`);
      setCheckedIds(new Set());
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Thao tác hàng loạt thất bại");
    } finally {
      setBulkBusy(false);
    }
  };

  // Keyboard Triage Shortcuts: J/K navigate, A approve, X reject, B bookmark
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        (e.target as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (pageItems.length === 0) return;

      const idx = pageItems.findIndex((i) => i.id === selectedStory?.id);
      const key = e.key.toLowerCase();

      if (key === "j" || key === "arrowdown") {
        e.preventDefault();
        const next = pageItems[Math.min(pageItems.length - 1, idx + 1)];
        if (next) setSelectedId(next.id);
      } else if (key === "k" || key === "arrowup") {
        e.preventDefault();
        const prev = pageItems[Math.max(0, idx - 1)];
        if (prev) setSelectedId(prev.id);
      } else if (key === "a" && selectedStory && busyId !== selectedStory.id) {
        e.preventDefault();
        void handleDecision(selectedStory.id, "APPROVED", false);
      } else if (key === "x" && selectedStory && busyId !== selectedStory.id) {
        e.preventDefault();
        void handleDecision(selectedStory.id, "REJECTED", false);
      } else if (key === "b" && selectedStory) {
        e.preventDefault();
        void handleToggleBookmark(selectedStory);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    busyId,
    handleDecision,
    handleToggleBookmark,
    pageItems,
    selectedStory,
  ]);

  const activeAdvancedCount =
    (sourceFilter !== "ALL" ? 1 : 0) +
    (decisionOverride !== "ALL" ? 1 : 0) +
    (minScore > 0 ? 1 : 0);

  return (
    <div className="space-y-3">
      {/* SMART PRESET & SEARCH BAR */}
      <div className="flex flex-col gap-2.5 border border-hairline bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "PENDING", label: "Chờ duyệt", count: presetCounts.pending },
                { id: "HIGH_SCORE", label: "Điểm cao ≥ 75", count: presetCounts.highScore },
                { id: "LOW_SCORE", label: "Điểm thấp ≤ 50", count: presetCounts.lowScore },
                { id: "REJECTED", label: "Đã loại", count: presetCounts.rejected },
                { id: "FOREIGN", label: "Cần dịch (EN)", count: presetCounts.foreign },
                { id: "BOOKMARKED", label: "Đã lưu", count: presetCounts.bookmarked },
                { id: "ALL", label: "Tất cả", count: presetCounts.all },
              ] as const
            ).map((p) => {
              const active = preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPreset(p.id);
                    setPage(1);
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 border px-3 text-xs font-semibold transition ${
                    active
                      ? "border-vermilion bg-vermilion-soft text-vermilion"
                      : "border-hairline bg-canvas text-ink-secondary hover:border-line-strong hover:text-ink"
                  }`}
                >
                  <span>{p.label}</span>
                  <span className="font-mono text-[11px] tabular-nums opacity-80">
                    {p.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm tiêu đề, nội dung..."
              className="h-8 w-48 border border-hairline bg-canvas px-2.5 text-xs text-ink placeholder:text-ink-muted sm:w-56"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="h-8 border border-hairline bg-canvas px-2 font-mono text-xs text-ink"
            >
              <option value="newest">Mới nhất</option>
              <option value="overallScore">Điểm AI cao nhất</option>
              <option value="emotionScore">Cảm xúc cao nhất</option>
              <option value="visualScore">Hình ảnh cao nhất</option>
              <option value="engagement">Tương tác cao nhất</option>
            </select>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 border px-2.5 font-mono text-xs transition ${
                showAdvanced || activeAdvancedCount > 0
                  ? "border-vermilion text-vermilion"
                  : "border-hairline text-ink-secondary hover:text-ink"
              }`}
            >
              <span>Lọc thêm</span>
              {activeAdvancedCount > 0 && <span>({activeAdvancedCount})</span>}
            </button>
            <button
              type="button"
              onClick={() => setShowPurgeDrawer(true)}
              className="inline-flex h-8 items-center border border-vermilion/60 px-2.5 font-mono text-xs text-vermilion transition hover:bg-vermilion hover:text-white"
            >
              Dọn rác nhanh
            </button>
            <button
              type="button"
              onClick={() => void onRefresh()}
              title="Làm mới danh sách"
              className="inline-flex h-8 items-center border border-hairline px-2.5 font-mono text-xs text-ink-secondary hover:border-line-strong hover:text-ink"
            >
              Làm mới
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="grid gap-2 border-t border-hairline pt-2.5 sm:grid-cols-4">
            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 border border-hairline bg-canvas px-2 text-xs text-ink"
            >
              <option value="ALL">Mọi nguồn ({availableSources.length})</option>
              {availableSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
            <select
              value={decisionOverride}
              onChange={(e) => {
                setDecisionOverride(e.target.value);
                setPage(1);
              }}
              className="h-8 border border-hairline bg-canvas px-2 text-xs text-ink"
            >
              <option value="ALL">Mọi trạng thái duyệt</option>
              <option value="PENDING">Chỉ Chờ duyệt</option>
              <option value="APPROVED">Chỉ Đã duyệt</option>
              <option value="REJECTED">Chỉ Đã loại</option>
            </select>
            <div className="flex items-center gap-2 border border-hairline bg-canvas px-2.5">
              <span className="font-mono text-[11px] text-ink-secondary">
                Min điểm:
              </span>
              <input
                type="number"
                min={0}
                max={100}
                value={minScore}
                onChange={(e) => {
                  setMinScore(Number(e.target.value) || 0);
                  setPage(1);
                }}
                className="w-14 bg-transparent font-mono text-xs text-ink focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setSourceFilter("ALL");
                setDecisionOverride("ALL");
                setMinScore(0);
                setSearch("");
              }}
              className="h-8 border border-hairline px-2.5 font-mono text-xs text-ink-secondary hover:text-ink"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        )}
      </div>

      {/* VIEWPORT-LOCKED MASTER-DETAIL TRIAGE DESK */}
      <div className="grid border border-hairline bg-surface lg:h-[calc(100vh-260px)] lg:min-h-[600px] lg:grid-cols-[370px_minmax(0,1fr)] xl:grid-cols-[410px_minmax(0,1fr)]">
        {/* LEFT COLUMN: CANDIDATE LIST */}
        <aside
          className={`flex min-h-0 flex-col border-hairline lg:border-r ${
            mobileDetailOpen ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Bulk Bar */}
          {checkedIds.size > 0 && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-vermilion/40 bg-vermilion-soft px-3 py-2">
              <span className="font-mono text-xs font-semibold text-vermilion">
                Đã chọn {checkedIds.size}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("APPROVE")}
                  className="border border-vermilion bg-vermilion px-2 py-0.5 font-mono text-[11px] font-semibold text-white"
                >
                  Duyệt
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("RESCORE")}
                  className="border border-hairline bg-surface px-2 py-0.5 font-mono text-[11px] text-ink"
                >
                  Chấm AI
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction("REJECT")}
                  className="border border-hairline bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-secondary"
                >
                  Loại
                </button>
                <button
                  type="button"
                  onClick={() => setCheckedIds(new Set())}
                  className="px-1.5 font-mono text-[11px] text-ink-secondary"
                >
                  Bỏ chọn
                </button>
              </div>
            </div>
          )}

          {/* List Scroll Area */}
          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto divide-y divide-hairline">
            {loading ? (
              <div className="space-y-0 divide-y divide-hairline">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="space-y-2 p-4 animate-pulse">
                    <div className="h-3 w-28 bg-elevated" />
                    <div className="h-4 w-full bg-elevated" />
                    <div className="h-3 w-40 bg-elevated" />
                  </div>
                ))}
              </div>
            ) : pageItems.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-ink">
                  {preset === "PENDING"
                    ? "Hộp duyệt đã sạch!"
                    : "Không có bài phù hợp bộ lọc"}
                </p>
                <p className="mt-2 text-xs text-ink-secondary">
                  {preset === "PENDING"
                    ? "Mọi bài mới đã được xử lý. Bạn có thể quét thêm nguồn hoặc nhập nhanh 1 câu chuyện."
                    : "Thử đổi preset hoặc xóa từ khóa tìm kiếm."}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {onOpenQuickCapture && (
                    <StudioButton size="sm" onClick={onOpenQuickCapture}>
                      Nhập nhanh
                    </StudioButton>
                  )}
                  {onSwitchToChannels && (
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      onClick={onSwitchToChannels}
                    >
                      Mở Kênh săn truyện
                    </StudioButton>
                  )}
                </div>
              </div>
            ) : (
              pageItems.map((item) => {
                const disc = (item.metadata as Record<string, any> | undefined)
                  ?.discovery;
                const isSelected = selectedStory?.id === item.id;
                const isChecked = checkedIds.has(item.id);
                const topRec = Array.isArray(disc?.score?.recommendedDirections)
                  ? disc.score.recommendedDirections[0]
                  : null;
                const topDirLabel = topRec
                  ? getStoryDirectionMeta(topRec.direction).shortLabel
                  : null;
                const topPanels = topRec
                  ? topRec.recommendedPanels ??
                    estimateRecommendedPanels(
                      item.originalText ?? "",
                      topRec.direction,
                    )
                  : null;
                const engagement = Number(disc?.engagementScore ?? 0);

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id);
                      setMobileDetailOpen(true);
                    }}
                    className={`cursor-pointer border-l-2 px-4 py-3 transition ${
                      isSelected
                        ? "border-l-vermilion bg-elevated"
                        : "border-l-transparent hover:bg-elevated/50"
                    }`}
                  >
                    {/* Line 1: Channel tag + age + AI score */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const next = new Set(checkedIds);
                            if (e.target.checked) next.add(item.id);
                            else next.delete(item.id);
                            setCheckedIds(next);
                          }}
                          className="h-3.5 w-3.5 accent-vermilion"
                        />
                        <span className="border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-ink-secondary">
                          {getChannelTag(item)}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                          {formatShortAge(item.createdAt)}
                        </span>
                        {disc?.isBookmarked && (
                          <span className="font-mono text-[10px] font-semibold text-vermilion">
                            LƯU
                          </span>
                        )}
                      </div>
                      {disc?.score?.overallScore !== undefined &&
                      disc?.score?.overallScore !== null ? (
                        <AiScoreBadge score={Number(disc.score.overallScore)} />
                      ) : (
                        <span className="font-mono text-[10px] text-ink-muted">
                          {disc?.scoringStatus === "RUNNING" ||
                          disc?.scoringStatus === "QUEUED"
                            ? "..."
                            : "—"}
                        </span>
                      )}
                    </div>

                    {/* Line 2: Title (max 2 lines) */}
                    <p className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug text-ink">
                      {item.title}
                    </p>

                    {/* Line 3: Compact metadata */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] text-ink-secondary">
                      {topDirLabel && (
                        <span className="text-ink">
                          {topDirLabel}
                          {topPanels ? ` · ${topPanels}k` : ""}
                        </span>
                      )}
                      <span>
                        {(item.language || "vi").toUpperCase()}
                        {disc?.localization?.translation?.text ? "→VI" : ""}
                      </span>
                      {engagement > 0 && (
                        <span>{engagement.toLocaleString()} tương tác</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination */}
          {filtered.length > pageSize && (
            <div className="shrink-0 border-t border-hairline bg-canvas/40 px-3 py-2">
              <PaginationControls
                page={currentPage}
                pageSize={pageSize}
                totalItems={filtered.length}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            </div>
          )}
        </aside>

        {/* RIGHT COLUMN: READING & TRIAGE PANE */}
        <section
          className={`min-h-0 flex-col ${
            mobileDetailOpen ? "flex" : "hidden lg:flex"
          }`}
        >
          {selectedStory ? (
            <CandidateDetailPane
              story={selectedStory}
              busy={busyId === selectedStory.id}
              onScore={handleScore}
              onDecision={handleDecision}
              onToggleBookmark={handleToggleBookmark}
              onDelete={handleDelete}
              onActionDone={onActionDone}
              onBackMobile={() => setMobileDetailOpen(false)}
            />
          ) : (
            <div className="flex h-full items-center justify-center p-10 text-center">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-ink-secondary">
                  Chọn một câu chuyện bên trái để đọc & duyệt
                </p>
                <p className="mt-1.5 text-xs text-ink-muted">
                  Hỗ trợ duyệt nhanh bằng phím tắt J / K / A / X / B
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* KEYBOARD SHORTCUT BAR */}
      <div className="hidden items-center justify-between border border-hairline bg-elevated/40 px-4 py-1.5 font-mono text-[11px] text-ink-secondary lg:flex">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            <kbd className="border border-hairline bg-surface px-1.5 py-0.5 text-[10px] text-ink">
              J
            </kbd>{" "}
            <kbd className="border border-hairline bg-surface px-1.5 py-0.5 text-[10px] text-ink">
              K
            </kbd>{" "}
            Di chuyển
          </span>
          <span>
            <kbd className="border border-hairline bg-surface px-1.5 py-0.5 text-[10px] text-ink">
              A
            </kbd>{" "}
            Duyệt
          </span>
          <span>
            <kbd className="border border-hairline bg-surface px-1.5 py-0.5 text-[10px] text-ink">
              X
            </kbd>{" "}
            Loại
          </span>
          <span>
            <kbd className="border border-hairline bg-surface px-1.5 py-0.5 text-[10px] text-ink">
              B
            </kbd>{" "}
            Đánh dấu
          </span>
        </div>
        <span>
          Hiển thị {pageItems.length}/{filtered.length} bài
        </span>
      </div>

      <CollectorPurgeDrawer
        open={showPurgeDrawer}
        availableSources={availableSources}
        onClose={() => setShowPurgeDrawer(false)}
        onPurged={async () => {
          setCheckedIds(new Set());
          await onActionDone();
        }}
      />
    </div>
  );
}
