"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import type { ViralTrendBriefDto } from "@/features/discovery/types";
import { apiClient } from "@/lib/api";
import {
  getStoryDirectionMeta,
  STORY_DIRECTIONS,
} from "@/features/comics/config/story-directions";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface ViralTrendRadarPanelProps {
  refreshSignal?: number;
  onStoryGenerated?: () => void | Promise<void>;
}

type TrendSortMode = "newest" | "views" | "shares" | "outlier" | "unused";

function formatCompact(n?: number): string {
  if (!n || n <= 0) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function ViralTrendRadarPanel({
  refreshSignal = 0,
  onStoryGenerated,
}: ViralTrendRadarPanelProps) {
  const toast = useToast();
  const [trends, setTrends] = useState<ViralTrendBriefDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ACTIVE" | "NEW" | "USED" | "ARCHIVED" | "ALL"
  >("ACTIVE");
  const [visualModeFilter, setVisualModeFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<TrendSortMode>("newest");

  const [busyId, setBusyId] = useState<string | null>(null);
  const [enrichingUrl, setEnrichingUrl] = useState<string | null>(null);
  const [pendingApifyNames, setPendingApifyNames] = useState<string[]>([]);
  const [syncingPending, setSyncingPending] = useState(false);
  const [customNotes, setCustomNotes] = useState<Record<string, string>>({});

  const loadPendingApify = useCallback(async () => {
    try {
      const sources = await apiClient.getDiscoverySources();
      const pending = sources.filter((s) => {
        if (!s.type.startsWith("APIFY_")) return false;
        const cfg = s.config ?? {};
        return (
          Boolean(cfg.lastApifyRunId) &&
          (cfg.apifyRunStatus === "RUNNING" || cfg.apifyRunStatus === "READY")
        );
      });
      setPendingApifyNames(pending.map((s) => s.name));
    } catch {
      setPendingApifyNames([]);
    }
  }, []);

  const loadTrends = useCallback(async () => {
    try {
      const data = await apiClient.getViralTrends({
        platform: platformFilter,
        status: statusFilter === "ACTIVE" ? undefined : statusFilter,
      });
      setTrends(data);
    } catch {
      setTrends([]);
    } finally {
      setLoading(false);
    }
  }, [platformFilter, statusFilter]);

  useEffect(() => {
    void loadTrends();
    void loadPendingApify();
  }, [loadTrends, loadPendingApify, refreshSignal]);

  const handleSyncAllPending = async () => {
    setSyncingPending(true);
    try {
      const res = await apiClient.syncAllPendingApifyRuns();
      toast.success(
        `Đã kiểm tra ${res.checkedCount} Run Apify`,
        `Đồng bộ xong: ${res.syncedCount} · Đang chạy: ${res.stillRunningCount} · +${res.totalTrendsCreated} Trend mới`,
      );
      await Promise.all([loadTrends(), loadPendingApify()]);
      if (onStoryGenerated) await onStoryGenerated();
    } catch (err) {
      toast.fromError(err, "Đồng bộ Run Apify thất bại");
    } finally {
      setSyncingPending(false);
    }
  };

  const handleEnrichComments = async (trendId: string, postUrl: string) => {
    setEnrichingUrl(postUrl);
    try {
      const res = await apiClient.enrichTrendComments(trendId, { postUrl });
      toast.success("Đã kích hoạt Stage 2 Đào bình luận", res.message);
      await loadPendingApify();
    } catch (err) {
      toast.fromError(err, "Không thể kích hoạt Stage 2 đào bình luận");
    } finally {
      setEnrichingUrl(null);
    }
  };

  const filteredTrends = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = trends.filter((trend) => {
      if (
        visualModeFilter !== "ALL" &&
        trend.recommendedVisualMode !== visualModeFilter
      ) {
        return false;
      }
      if (q) {
        const hay = [
          trend.topicTitle,
          trend.emotionalCore,
          trend.apifyRunId ?? "",
          ...(Array.isArray(trend.hookTemplates) ? trend.hookTemplates : []),
          ...(Array.isArray(trend.visualMotifs) ? trend.visualMotifs : []),
          ...(Array.isArray(trend.hashtags) ? trend.hashtags : []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "outlier") {
        const aRatio = a.viralMetrics?.maxOutlierRatio ?? 0;
        const bRatio = b.viralMetrics?.maxOutlierRatio ?? 0;
        if (bRatio !== aRatio) return bRatio - aRatio;
        return (
          (b.viralMetrics?.avgViews ?? 0) - (a.viralMetrics?.avgViews ?? 0)
        );
      }
      if (sortBy === "views") {
        return (
          (b.viralMetrics?.avgViews ?? 0) - (a.viralMetrics?.avgViews ?? 0)
        );
      }
      if (sortBy === "shares") {
        return (
          (b.viralMetrics?.topShareCount ?? 0) -
          (a.viralMetrics?.topShareCount ?? 0)
        );
      }
      if (sortBy === "unused") {
        const aNew = a.status === "NEW" ? 1 : 0;
        const bNew = b.status === "NEW" ? 1 : 0;
        if (bNew !== aNew) return bNew - aNew;
        return (
          (b.viralMetrics?.avgViews ?? 0) - (a.viralMetrics?.avgViews ?? 0)
        );
      }
      return (
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
  }, [trends, visualModeFilter, search, sortBy]);

  // Group left list by Apify run when sorting by newest for super clear run-by-run browsing
  const groupedByRun = useMemo(() => {
    if (sortBy !== "newest") {
      return [
        {
          key: "flat",
          label: `Danh sách đã lọc (${filteredTrends.length})`,
          items: filteredTrends,
        },
      ];
    }

    const groups: Array<{
      key: string;
      label: string;
      items: ViralTrendBriefDto[];
    }> = [];
    const indexByKey = new Map<string, number>();

    for (const item of filteredTrends) {
      const runKey = item.apifyRunId || `batch-${item.createdAt.slice(0, 16)}`;
      const existingIdx = indexByKey.get(runKey);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(item);
      } else {
        const shortRun = item.apifyRunId
          ? `Run #${item.apifyRunId.slice(0, 8)}`
          : "Đợt quét";
        indexByKey.set(runKey, groups.length);
        groups.push({
          key: runKey,
          label: `${item.platform} · ${shortRun} · ${formatShortDate(item.createdAt)}`,
          items: [item],
        });
      }
    }

    return groups;
  }, [filteredTrends, sortBy]);

  const activeTrend =
    filteredTrends.find((t) => t.id === selectedId) ??
    filteredTrends[0] ??
    null;

  const hasActiveFilter =
    search.trim().length > 0 ||
    platformFilter !== "ALL" ||
    statusFilter !== "ACTIVE" ||
    visualModeFilter !== "ALL" ||
    sortBy !== "newest";

  const resetFilters = () => {
    setSearch("");
    setPlatformFilter("ALL");
    setStatusFilter("ACTIVE");
    setVisualModeFilter("ALL");
    setSortBy("newest");
  };

  const handleGenerateStory = async (trend: ViralTrendBriefDto) => {
    setBusyId(trend.id);
    try {
      const res = await apiClient.generateStoryFromTrend(trend.id, {
        customNote: customNotes[trend.id]?.trim() || undefined,
        autoScore: true,
      });
      toast.success(
        `Đã sáng tạo Story mới từ Trend "${trend.topicTitle.slice(0, 50)}".`,
        "Truyện gốc mới 100% đã vào tab 01 Hộp duyệt và đang được AI chấm điểm.",
      );
      penguReact("SEED_GENERATED", { count: res.collectedCount || 1 });
      await loadTrends();
      await onStoryGenerated?.();
    } catch (err) {
      toast.fromError(err, "Sáng tạo Story từ Trend thất bại");
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyPrompt = async (trend: ViralTrendBriefDto) => {
    setBusyId(trend.id);
    try {
      const res = await apiClient.buildTrendRemixPrompt(
        trend.id,
        customNotes[trend.id]?.trim() || undefined,
      );
      await navigator.clipboard.writeText(res.prompt);
      toast.success(
        "Đã copy Prompt Remix vào clipboard.",
        "Dán vào ChatGPT / Gemini Web để sáng tác truyện mới theo Trend này.",
      );
    } catch (err) {
      toast.fromError(err, "Không copy được Prompt Remix");
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateStatus = async (
    trend: ViralTrendBriefDto,
    nextStatus: "NEW" | "ARCHIVED",
  ) => {
    setBusyId(trend.id);
    try {
      await apiClient.updateViralTrendStatus(trend.id, nextStatus);
      toast.info(
        nextStatus === "ARCHIVED"
          ? "Đã lưu trữ Trend Brief."
          : "Đã khôi phục Trend Brief.",
      );
      await loadTrends();
    } catch (err) {
      toast.fromError(err, "Không thể cập nhật trạng thái Trend");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      {/* SMART PENDING SYNC STRIP (auto-hidden when 0 pending runs) */}
      {pendingApifyNames.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-vermilion bg-vermilion-soft/40 px-4 py-3">
          <div className="min-w-0">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-vermilion">
              ĐANG CHỜ ĐỒNG BỘ ({pendingApifyNames.length} RUN)
            </span>
            <p className="mt-0.5 truncate text-xs text-ink">
              {pendingApifyNames.join(" · ")}
            </p>
          </div>
          <StudioButton
            size="sm"
            disabled={syncingPending}
            onClick={() => void handleSyncAllPending()}
          >
            {syncingPending
              ? "Đang đồng bộ..."
              : `Đồng bộ tất cả (${pendingApifyNames.length})`}
          </StudioButton>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <EyebrowLabel index="APIFY RADAR">XU HƯỚNG VIRAL MXH</EyebrowLabel>
          <h2 className="mt-1">Trend &amp; Hook Radar</h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-ink-secondary">
            {filteredTrends.length} / {trends.length} TREND
          </span>
          <StudioButton
            variant="secondary"
            size="sm"
            onClick={() => void loadTrends()}
          >
            Làm mới
          </StudioButton>
        </div>
      </div>

      {/* Filter & Sort Bar */}
      <div className="sc-panel grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-6">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm chủ đề, hook, #hashtag, Run ID..."
          aria-label="Tìm kiếm Trend Brief"
          className="w-full lg:col-span-2"
        />

        <select
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value)}
          aria-label="Lọc theo nền tảng"
        >
          <option value="ALL">Mọi nền tảng</option>
          <option value="TIKTOK">TikTok</option>
          <option value="INSTAGRAM">Instagram</option>
          <option value="FACEBOOK">Facebook</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as "ACTIVE" | "NEW" | "USED" | "ARCHIVED" | "ALL",
            )
          }
          aria-label="Lọc theo trạng thái"
        >
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="NEW">Mới (chưa viết)</option>
          <option value="USED">Đã viết Story</option>
          <option value="ARCHIVED">Đã lưu trữ</option>
          <option value="ALL">Tất cả trạng thái</option>
        </select>

        <select
          value={visualModeFilter}
          onChange={(e) => setVisualModeFilter(e.target.value)}
          aria-label="Lọc theo phong cách gợi ý"
        >
          <option value="ALL">Mọi phong cách vẽ</option>
          {STORY_DIRECTIONS.map((dir) => (
            <option key={dir.id} value={dir.id}>
              {dir.shortLabel}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as TrendSortMode)}
          aria-label="Sắp xếp Trend"
        >
          <option value="newest">Theo từng đợt quét</option>
          <option value="outlier">Outlier đối thủ cao nhất</option>
          <option value="views">Views TB cao nhất</option>
          <option value="shares">Shares cao nhất</option>
          <option value="unused">Ưu tiên chưa viết</option>
        </select>

        {hasActiveFilter && (
          <div className="sm:col-span-2 lg:col-span-6">
            <StudioButton variant="secondary" size="sm" onClick={resetFilters}>
              Xóa bộ lọc
            </StudioButton>
          </div>
        )}
      </div>

      {/* Master-Detail Split Pane (matching CollectorInbox) */}
      {loading ? (
        <div className="sc-panel p-10 text-center font-mono text-xs text-ink-secondary">
          Đang tải bản tin xu hướng...
        </div>
      ) : filteredTrends.length === 0 ? (
        <div className="sc-panel p-10 text-center text-sm text-ink-secondary">
          {trends.length === 0 ? (
            <>
              Chưa có bản tin Trend nào. Vào tab{" "}
              <strong className="text-ink">02 Kho nguồn</strong> → thêm nguồn{" "}
              <strong className="text-ink">APIFY · TikTok / IG Radar</strong> →
              bấm <strong>Chạy Apify</strong> rồi{" "}
              <strong>Đồng bộ kết quả</strong>.
            </>
          ) : (
            "Không có Trend nào khớp với bộ lọc hiện tại."
          )}
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(320px,4fr)_minmax(0,7fr)]">
          {/* LEFT PANE: Grouped Runs & Trend List */}
          <aside className="sc-panel max-h-[780px] overflow-y-auto">
            {groupedByRun.map((group) => (
              <div key={group.key}>
                <div className="sticky top-0 z-10 border-b border-hairline bg-canvas px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.11em] text-ink-secondary">
                  {group.label} ({group.items.length})
                </div>
                <div className="divide-y divide-hairline">
                  {group.items.map((trend) => {
                    const selected = activeTrend?.id === trend.id;
                    const isNew = trend.status === "NEW";
                    const isArchived = trend.status === "ARCHIVED";

                    return (
                      <button
                        key={trend.id}
                        type="button"
                        onClick={() => setSelectedId(trend.id)}
                        className={`block w-full px-4 py-3.5 text-left transition ${
                          selected
                            ? "bg-canvas border-l-2 border-l-vermilion"
                            : "hover:bg-canvas/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase">
                          <span className="text-ink-secondary">
                            {trend.platform} ·{" "}
                            {getStoryDirectionMeta(trend.recommendedVisualMode).shortLabel}
                            {trend.viralMetrics?.isCompetitorOutlier
                              ? ` · OUTLIER ${trend.viralMetrics.maxOutlierRatio ?? 2.5}x`
                              : ""}
                          </span>
                          <span
                            className={
                              isNew
                                ? "font-semibold text-vermilion"
                                : isArchived
                                  ? "text-ink-muted"
                                  : "text-[var(--status-ok)]"
                            }
                          >
                            {isNew
                              ? "MỚI"
                              : isArchived
                                ? "LƯU TRỮ"
                                : `ĐÃ VIẾT (${trend.generatedCount})`}
                          </span>
                        </div>
                        <div className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-ink">
                          {trend.topicTitle}
                        </div>
                        <div className="mt-1.5 flex items-center gap-3 font-mono text-[11px] text-ink-muted">
                          <span>
                            {formatCompact(trend.viralMetrics?.avgViews)} views
                          </span>
                          <span>·</span>
                          <span>
                            {formatCompact(trend.viralMetrics?.topShareCount)}{" "}
                            shares
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>

          {/* RIGHT PANE: Detailed Evaluation & Remix Workspace */}
          {activeTrend && (() => {
            const hooks = Array.isArray(activeTrend.hookTemplates)
              ? activeTrend.hookTemplates
              : [];
            const motifs = Array.isArray(activeTrend.visualMotifs)
              ? activeTrend.visualMotifs
              : [];
            const hashtags = Array.isArray(activeTrend.hashtags)
              ? activeTrend.hashtags
              : [];
            const samplePosts = activeTrend.viralMetrics?.samplePosts ?? [];
            const isBusy = busyId === activeTrend.id;
            const isNew = activeTrend.status === "NEW";
            const isArchived = activeTrend.status === "ARCHIVED";

            return (
              <article className="sc-panel flex flex-col">
                {/* Detail Top Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-5 py-3 font-mono text-[11px] uppercase tracking-[0.08em]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="border border-hairline bg-canvas px-2 py-0.5 font-semibold text-ink">
                      {activeTrend.platform}
                    </span>
                    {activeTrend.viralMetrics?.isCompetitorOutlier && (
                      <span className="border border-vermilion bg-vermilion/10 px-2 py-0.5 font-semibold text-vermilion">
                        OUTLIER {activeTrend.viralMetrics.maxOutlierRatio ?? 2.5}x ĐỐI THỦ
                      </span>
                    )}
                    <span className="border border-hairline px-2 py-0.5 text-ink-secondary">
                      Gợi ý hướng đi:{" "}
                      {getStoryDirectionMeta(activeTrend.recommendedVisualMode).name}
                    </span>
                    <span
                      className={`border px-2 py-0.5 ${
                        isNew
                          ? "border-vermilion text-vermilion"
                          : isArchived
                            ? "border-hairline text-ink-muted"
                            : "border-[var(--status-ok)] text-[var(--status-ok)]"
                      }`}
                    >
                      {isNew
                        ? "MỚI"
                        : isArchived
                          ? "LƯU TRỮ"
                          : `ĐÃ VIẾT (${activeTrend.generatedCount})`}
                    </span>
                  </div>
                  <span className="text-ink-muted">
                    {activeTrend.apifyRunId
                      ? `Run #${activeTrend.apifyRunId.slice(0, 8)} · `
                      : ""}
                    {formatShortDate(activeTrend.createdAt)}
                  </span>
                </div>

                {/* Main Content */}
                <div className="grid gap-5 p-5">
                  {/* Inset 3-Column Metrics Box */}
                  <div className="grid grid-cols-3 border border-hairline bg-canvas text-center">
                    <div className="px-4 py-3">
                      <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        TB VIEWS
                      </span>
                      <strong className="font-mono text-xl font-semibold tabular-nums text-ink">
                        {formatCompact(activeTrend.viralMetrics?.avgViews)}
                      </strong>
                    </div>
                    <div className="border-l border-hairline px-4 py-3">
                      <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        TOP SHARES
                      </span>
                      <strong className="font-mono text-xl font-semibold tabular-nums text-vermilion">
                        {formatCompact(activeTrend.viralMetrics?.topShareCount)}
                      </strong>
                    </div>
                    <div className="border-l border-hairline px-4 py-3">
                      <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        MẪU QUÉT
                      </span>
                      <strong className="font-mono text-xl font-semibold tabular-nums text-ink">
                        {activeTrend.viralMetrics?.sampleCount ??
                          samplePosts.length}{" "}
                        bài
                      </strong>
                    </div>
                  </div>

                  {/* Apify v2 Intelligence Signals (Velocity / ERI / Outlier Tier / Cross-Platform) */}
                  {(activeTrend.viralMetrics?.velocityScore !== undefined ||
                    activeTrend.viralMetrics?.resonanceIndex !== undefined ||
                    activeTrend.viralMetrics?.outlierTier ||
                    activeTrend.viralMetrics?.hookArchetype) && (
                    <div className="flex flex-wrap items-center gap-2 border border-hairline bg-elevated/40 px-3.5 py-2 font-mono text-[11px]">
                      {activeTrend.viralMetrics?.compositeViralScore !== undefined && (
                        <span className="border border-vermilion/40 bg-vermilion-soft px-2 py-0.5 font-semibold text-vermilion">
                          VIRAL SCORE: {activeTrend.viralMetrics.compositeViralScore}/100
                        </span>
                      )}
                      {activeTrend.viralMetrics?.velocityScore !== undefined && (
                        <span className="border border-hairline bg-surface px-2 py-0.5 text-ink">
                          VELOCITY: {activeTrend.viralMetrics.velocityScore} (
                          {activeTrend.viralMetrics.velocityTier ?? "RISING"})
                        </span>
                      )}
                      {activeTrend.viralMetrics?.resonanceIndex !== undefined && (
                        <span className="border border-hairline bg-surface px-2 py-0.5 text-ink">
                          CẢM XÚC (ERI): {activeTrend.viralMetrics.resonanceIndex}
                        </span>
                      )}
                      {activeTrend.viralMetrics?.outlierTier && (
                        <span className="border border-[var(--status-ok)]/50 bg-[var(--status-ok)]/10 px-2 py-0.5 font-semibold text-[var(--status-ok)]">
                          OUTLIER TIER {activeTrend.viralMetrics.outlierTier}
                        </span>
                      )}
                      {Array.isArray(activeTrend.viralMetrics?.crossPlatforms) &&
                        activeTrend.viralMetrics.crossPlatforms.length >= 2 && (
                          <span className="border border-vermilion/40 bg-surface px-2 py-0.5 font-semibold text-vermilion">
                            ĐA NỀN TẢNG:{" "}
                            {activeTrend.viralMetrics.crossPlatforms.join(" + ")}
                          </span>
                        )}
                      {activeTrend.viralMetrics?.hookArchetype && (
                        <span className="border border-hairline bg-surface px-2 py-0.5 text-ink-secondary">
                          HOOK: {activeTrend.viralMetrics.hookArchetype}
                        </span>
                      )}
                    </div>
                  )}

                  <div>
                    <h3 className="text-xl font-bold leading-snug tracking-[-0.03em] text-ink">
                      {activeTrend.topicTitle}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                      {activeTrend.emotionalCore}
                    </p>
                  </div>

                  {hooks.length > 0 && (
                    <div className="border border-hairline bg-canvas p-4">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        MẪU HOOK MỞ ĐẦU SLIDE 1
                      </span>
                      <ol className="mt-2.5 space-y-2 text-sm text-ink">
                        {hooks.map((hook, i) => (
                          <li
                            key={i}
                            className="flex items-start justify-between gap-3"
                          >
                            <span className="flex items-start gap-2.5">
                              <span className="font-mono text-xs font-semibold text-vermilion">
                                0{i + 1}
                              </span>
                              <span>{hook}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(hook);
                                toast.success("Đã copy câu Hook.");
                              }}
                              className="shrink-0 border border-hairline px-2 py-0.5 font-mono text-[10px] uppercase text-ink-secondary hover:border-vermilion hover:text-vermilion"
                            >
                              Copy
                            </button>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {(motifs.length > 0 || hashtags.length > 0) && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {motifs.length > 0 && (
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                            CHI TIẾT THỊ GIÁC / VẬT KỶ NIỆM
                          </span>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {motifs.map((m, i) => (
                              <span
                                key={i}
                                className="border border-hairline bg-canvas px-2.5 py-1 text-xs text-ink"
                              >
                                {m}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {hashtags.length > 0 && (
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                            HASHTAGS ĐANG HOT
                          </span>
                          <div className="mt-2 flex flex-wrap gap-2 font-mono text-xs text-ink-secondary">
                            {hashtags.map((h, i) => (
                              <span key={i}>#{h.replace(/^#/, "")}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {samplePosts.length > 0 && (
                    <div className="border-t border-hairline pt-4">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        BÀI GỐC ĐANG VIRAL ĐỂ ĐỐI CHIẾU ({samplePosts.length})
                      </span>
                      <ul className="mt-2.5 divide-y divide-hairline border border-hairline bg-canvas">
                        {samplePosts.map((sp, idx) => (
                          <li key={idx} className="p-3 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-muted">
                              <span>
                                {sp.author ? `@${sp.author}` : `Bài #${idx + 1}`}
                                {sp.outlierRatio
                                  ? ` · OUTLIER ${sp.outlierRatio}x`
                                  : ""}
                              </span>
                              <span>
                                {formatCompact(sp.views)} views ·{" "}
                                {formatCompact(sp.likes)} likes ·{" "}
                                {formatCompact(sp.shares)} shares
                              </span>
                            </div>
                            {sp.url ? (
                              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                                <a
                                  href={sp.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="min-w-0 flex-1 break-words text-sm text-ink underline decoration-hairline hover:text-vermilion"
                                >
                                  {sp.snippet || sp.url}
                                </a>
                                <button
                                  type="button"
                                  disabled={enrichingUrl === sp.url}
                                  onClick={() =>
                                    void handleEnrichComments(
                                      activeTrend.id,
                                      sp.url!,
                                    )
                                  }
                                  className="shrink-0 border border-hairline bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-secondary hover:border-vermilion hover:text-vermilion"
                                >
                                  {enrichingUrl === sp.url
                                    ? "Đang đào..."
                                    : "Đào bình luận (Stage 2)"}
                                </button>
                              </div>
                            ) : (
                              <p className="mt-1 break-words text-sm text-ink">
                                {sp.snippet}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="grid gap-3 border-t border-hairline bg-canvas/40 p-5">
                  <label className="grid gap-1.5 text-xs text-ink-secondary">
                    <span>Ghi chú riêng khi remix thành truyện (tùy chọn)</span>
                    <input
                      type="text"
                      value={customNotes[activeTrend.id] ?? ""}
                      onChange={(e) =>
                        setCustomNotes((prev) => ({
                          ...prev,
                          [activeTrend.id]: e.target.value,
                        }))
                      }
                      placeholder="VD: Bối cảnh đêm mưa Đà Lạt, dùng hình ảnh chiếc khăn đỏ, kết buồn day dứt..."
                      className="w-full"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <StudioButton
                      disabled={isBusy}
                      onClick={() => void handleGenerateStory(activeTrend)}
                    >
                      {isBusy ? "AI đang sáng tác..." : "Viết Story từ Trend"}
                    </StudioButton>
                    <StudioButton
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() => void handleCopyPrompt(activeTrend)}
                    >
                      Copy Prompt Remix
                    </StudioButton>
                    <StudioButton
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() =>
                        void handleUpdateStatus(
                          activeTrend,
                          isArchived ? "NEW" : "ARCHIVED",
                        )
                      }
                    >
                      {isArchived ? "Khôi phục" : "Lưu trữ"}
                    </StudioButton>
                  </div>
                </div>
              </article>
            );
          })()}
        </div>
      )}
    </section>
  );
}
