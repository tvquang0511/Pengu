"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CollectorInbox } from "@/features/discovery/components/CollectorInbox";
import { SeedStudioPanel } from "@/features/discovery/components/SeedStudioPanel";
import { ViralTrendRadarPanel } from "@/features/discovery/components/ViralTrendRadarPanel";
import { UniversalQuickCaptureDrawer } from "@/features/discovery/components/capture/UniversalQuickCaptureDrawer";
import { ChannelsHubLayout } from "@/features/discovery/components/channels/ChannelsHubLayout";
import {
  RunActivityDrawer,
  type DiscoveryRunLogEntry,
} from "@/features/discovery/components/header/RunActivityDrawer";
import { NoiseFilterDrawer } from "@/features/discovery/components/settings/NoiseFilterDrawer";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import type { StoryResponseDto } from "@/shared/types/story";
import { EditorialHeader, StudioButton } from "@/shared/ui/primitives";

type CollectorTab = "inbox" | "channels" | "trends" | "studio";

const VALID_TABS: CollectorTab[] = ["inbox", "channels", "trends", "studio"];

export default function CollectorPage() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<CollectorTab>("inbox");
  const [candidates, setCandidates] = useState<StoryResponseDto[]>([]);
  const [sourcesCount, setSourcesCount] = useState<number>(0);
  const [newTrendsCount, setNewTrendsCount] = useState<number>(0);
  const [readyChannels, setReadyChannels] = useState<{ ready: number; total: number }>({
    ready: 2,
    total: 5,
  });
  const [loading, setLoading] = useState(true);
  const [trendsRefreshSignal, setTrendsRefreshSignal] = useState(0);

  // Global Slide-over Drawers
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [noiseFilterOpen, setNoiseFilterOpen] = useState(false);
  const [activityLogOpen, setActivityLogOpen] = useState(false);
  const [runLogs, setRunLogs] = useState<DiscoveryRunLogEntry[]>([]);

  const appendRunLog = useCallback(
    (entry: Omit<DiscoveryRunLogEntry, "id" | "timestamp">) => {
      setRunLogs((prev) =>
        [
          {
            ...entry,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: new Date().toISOString(),
          },
          ...prev,
        ].slice(0, 30),
      );
    },
    [],
  );

  // Sync tab from URL query on first mount (also support legacy ?tab=sources)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = new URLSearchParams(window.location.search).get("tab");
    if (raw === "sources") {
      setActiveTab("channels");
    } else if (raw && VALID_TABS.includes(raw as CollectorTab)) {
      setActiveTab(raw as CollectorTab);
    }
  }, []);

  const switchTab = useCallback((tab: CollectorTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "inbox") url.searchParams.delete("tab");
      else url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }, []);

  const loadCandidates = useCallback(async () => {
    try {
      const data = await apiClient.getDiscoveryCandidates({
        decision: "ALL",
        minScore: 0,
      });
      setCandidates(data);
    } catch (err) {
      toast.fromError(err, "Không thể tải danh sách bài đã thu thập");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadTabBadges = useCallback(async () => {
    const [sources, trends, apify, integ] = await Promise.all([
      apiClient.getDiscoverySources().catch(() => []),
      apiClient.getViralTrends({ platform: "ALL" }).catch(() => []),
      apiClient.getApifyStatus().catch(() => null),
      apiClient.getDiscoveryIntegrationsStatus().catch(() => null),
    ]);
    setSourcesCount(sources.length);
    setNewTrendsCount(trends.filter((t) => t.status === "NEW").length);

    let ready = 2; // RSS & Reddit are always ready
    if (integ?.youtube.configured) ready++;
    if (apify?.configured) ready++;
    if (integ?.telegramBot.configured || integ?.ingestWebhook.configured) ready++;
    setReadyChannels({ ready, total: 5 });
  }, []);

  useEffect(() => {
    void loadCandidates();
    void loadTabBadges();
  }, [loadCandidates, loadTabBadges]);

  const hasScoringInProgress = useMemo(
    () =>
      candidates.some((c) => {
        const status = (c.metadata as Record<string, any> | undefined)
          ?.discovery?.scoringStatus;
        return status === "QUEUED" || status === "RUNNING";
      }),
    [candidates],
  );

  useEffect(() => {
    if (!hasScoringInProgress) return;
    const timer = setInterval(() => {
      void loadCandidates();
    }, 4000);
    return () => clearInterval(timer);
  }, [hasScoringInProgress, loadCandidates]);

  const stats = useMemo(() => {
    let pending = 0;
    let approved = 0;
    for (const c of candidates) {
      const disc = (c.metadata as Record<string, any> | undefined)?.discovery;
      if (disc?.decision === "APPROVED") approved++;
      else if (!disc?.decision || disc.decision === "PENDING") pending++;
    }
    return { pending, approved };
  }, [candidates]);

  const handleCollected = async () => {
    await Promise.all([loadCandidates(), loadTabBadges()]);
  };

  const handleTrendsUpdated = () => {
    setTrendsRefreshSignal((v) => v + 1);
    void loadTabBadges();
  };

  const tabs: Array<{
    id: CollectorTab;
    code: string;
    label: string;
    badge?: number;
  }> = [
    { id: "inbox", code: "01", label: "Hộp duyệt", badge: stats.pending },
    { id: "channels", code: "02", label: "Kênh săn truyện", badge: sourcesCount },
    {
      id: "trends",
      code: "03",
      label: "Trend Radar",
      badge: newTrendsCount > 0 ? newTrendsCount : undefined,
    },
    { id: "studio", code: "04", label: "Seed Studio" },
  ];

  const errorLogCount = runLogs.filter((l) => l.status === "ERROR").length;

  return (
    <div className="space-y-5">
      <EditorialHeader
        eyebrow="CONTENT COLLECTOR"
        eyebrowIndex="02"
        title="Săn truyện"
        serifSubtitle="Tách rõ từng kênh thu thập — hội tụ về một bàn duyệt duy nhất."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StudioButton
              size="sm"
              onClick={() => setQuickCaptureOpen(true)}
            >
              Nhập nhanh
            </StudioButton>
            <StudioButton
              variant="secondary"
              size="sm"
              onClick={() => setNoiseFilterOpen(true)}
            >
              Bộ lọc rác
            </StudioButton>
            <StudioButton
              variant="secondary"
              size="sm"
              onClick={() => setActivityLogOpen(true)}
            >
              <span>Nhật ký</span>
              {runLogs.length > 0 && (
                <span
                  className={`ml-1 font-mono text-[11px] ${
                    errorLogCount > 0 ? "text-[var(--status-danger)]" : "text-vermilion"
                  }`}
                >
                  ({runLogs.length})
                </span>
              )}
            </StudioButton>
          </div>
        }
      />

      {/* COMPACT ARCHITECTURAL STAT BAR */}
      <section className="grid grid-cols-2 border border-hairline bg-surface sm:grid-cols-4">
        <button
          type="button"
          onClick={() => switchTab("inbox")}
          className="flex items-baseline justify-between px-4 py-3 text-left transition hover:bg-elevated/40"
        >
          <span className="font-mono text-[11px] text-ink-secondary">
            CHỜ DUYỆT
          </span>
          <strong className="font-mono text-2xl font-semibold tabular-nums text-[var(--status-warn)]">
            {stats.pending}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => switchTab("inbox")}
          className="flex items-baseline justify-between border-l border-hairline px-4 py-3 text-left transition hover:bg-elevated/40"
        >
          <span className="font-mono text-[11px] text-ink-secondary">
            ĐÃ DUYỆT
          </span>
          <strong className="font-mono text-2xl font-semibold tabular-nums text-[var(--status-ok)]">
            {stats.approved}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => switchTab("trends")}
          className="flex items-baseline justify-between border-t border-hairline px-4 py-3 text-left transition hover:bg-elevated/40 sm:border-l sm:border-t-0"
        >
          <span className="font-mono text-[11px] text-ink-secondary">
            TREND MỚI
          </span>
          <strong
            className={`font-mono text-2xl font-semibold tabular-nums ${
              newTrendsCount > 0 ? "text-vermilion" : "text-ink"
            }`}
          >
            {newTrendsCount}
          </strong>
        </button>

        <button
          type="button"
          onClick={() => switchTab("channels")}
          className="flex items-baseline justify-between border-l border-t border-hairline px-4 py-3 text-left transition hover:bg-elevated/40 sm:border-t-0"
        >
          <span className="font-mono text-[11px] text-ink-secondary">
            KÊNH SẴN SÀNG
          </span>
          <strong className="font-mono text-2xl font-semibold tabular-nums text-ink">
            {readyChannels.ready}
            <span className="text-sm text-ink-muted">/{readyChannels.total}</span>
          </strong>
        </button>
      </section>

      {/* 4-TAB EDITORIAL UNDERLINE NAVIGATION */}
      <nav
        aria-label="Phân khu Săn truyện"
        className="flex flex-wrap gap-x-6 border-b border-hairline"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => switchTab(tab.id)}
              className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 text-sm transition ${
                isActive
                  ? "border-vermilion font-semibold text-ink"
                  : "border-transparent text-ink-secondary hover:text-ink"
              }`}
            >
              <span
                className={`font-mono text-xs ${
                  isActive ? "text-vermilion" : "text-ink-secondary"
                }`}
              >
                {tab.code}
              </span>
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? "text-vermilion" : "text-ink-muted"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 01: EDITORIAL TRIAGE DESK */}
      {activeTab === "inbox" && (
        <CollectorInbox
          candidates={candidates}
          loading={loading}
          onRefresh={loadCandidates}
          onActionDone={handleCollected}
          onOpenQuickCapture={() => setQuickCaptureOpen(true)}
          onSwitchToChannels={() => switchTab("channels")}
        />
      )}

      {/* TAB 02: HUB-AND-SPOKE CHANNELS */}
      {activeTab === "channels" && (
        <ChannelsHubLayout
          onCollected={handleCollected}
          onTrendsUpdated={handleTrendsUpdated}
          onOpenTrendRadar={() => switchTab("trends")}
          onOpenQuickCapture={() => setQuickCaptureOpen(true)}
          onLogRun={appendRunLog}
        />
      )}

      {/* TAB 03: TREND RADAR */}
      {activeTab === "trends" && (
        <ViralTrendRadarPanel
          refreshSignal={trendsRefreshSignal}
          onStoryGenerated={handleCollected}
        />
      )}

      {/* TAB 04: SEED STUDIO */}
      {activeTab === "studio" && (
        <SeedStudioPanel defaultOpen onGenerated={handleCollected} />
      )}

      {/* GLOBAL SLIDE-OVER DRAWERS */}
      <UniversalQuickCaptureDrawer
        open={quickCaptureOpen}
        onClose={() => setQuickCaptureOpen(false)}
        onCollected={handleCollected}
        onLogRun={appendRunLog}
      />

      <NoiseFilterDrawer
        open={noiseFilterOpen}
        onClose={() => setNoiseFilterOpen(false)}
      />

      <RunActivityDrawer
        open={activityLogOpen}
        onClose={() => setActivityLogOpen(false)}
        logs={runLogs}
        onClear={() => setRunLogs([])}
      />
    </div>
  );
}
