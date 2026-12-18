"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CollectorInbox } from "@/features/discovery/components/CollectorInbox";
import { CollectorSettingsPanel } from "@/features/discovery/components/CollectorSettingsPanel";
import { QuickCollectBar } from "@/features/discovery/components/QuickCollectBar";
import { SeedStudioPanel } from "@/features/discovery/components/SeedStudioPanel";
import { SourcesManager } from "@/features/discovery/components/SourcesManager";
import { ViralTrendRadarPanel } from "@/features/discovery/components/ViralTrendRadarPanel";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import type { StoryResponseDto } from "@/shared/types/story";
import { EditorialHeader } from "@/shared/ui/primitives";

type CollectorTab = "inbox" | "sources" | "trends" | "studio";

const VALID_TABS: CollectorTab[] = ["inbox", "sources", "trends", "studio"];

export default function CollectorPage() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<CollectorTab>("inbox");
  const [candidates, setCandidates] = useState<StoryResponseDto[]>([]);
  const [sourcesCount, setSourcesCount] = useState<number>(0);
  const [newTrendsCount, setNewTrendsCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [trendsRefreshSignal, setTrendsRefreshSignal] = useState(0);

  // Sync tab from URL query on first mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get(
      "tab",
    ) as CollectorTab | null;
    if (param && VALID_TABS.includes(param)) {
      setActiveTab(param);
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
    const [sources, trends] = await Promise.all([
      apiClient.getDiscoverySources().catch(() => []),
      apiClient.getViralTrends({ platform: "ALL" }).catch(() => []),
    ]);
    setSourcesCount(sources.length);
    setNewTrendsCount(trends.filter((t) => t.status === "NEW").length);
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
    return {
      total: candidates.length,
      pending,
      approved,
    };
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
    { id: "sources", code: "02", label: "Kho nguồn", badge: sourcesCount },
    {
      id: "trends",
      code: "03",
      label: "Trend Radar",
      badge: newTrendsCount > 0 ? newTrendsCount : undefined,
    },
    { id: "studio", code: "04", label: "Sáng tạo & Nhập nhanh" },
  ];

  return (
    <div className="space-y-6">
      <EditorialHeader
        eyebrow="CONTENT COLLECTOR"
        eyebrowIndex="02"
        title="Săn truyện"
        serifSubtitle="Đãi cát tìm câu chuyện đáng vẽ thành tranh."
        actions={
          <button
            type="button"
            role="switch"
            aria-checked={showFilters}
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex min-h-11 items-center gap-2.5 border border-hairline px-3.5 text-sm font-semibold text-ink transition hover:bg-surface"
          >
            <span
              className="sc-switch"
              data-checked={showFilters ? "true" : "false"}
            />
            <span>Bộ lọc rác</span>
          </button>
        }
      />

      {/* 4-column Architectural Stat Strip */}
      <section className="grid grid-cols-2 border border-hairline bg-surface sm:grid-cols-4">
        {[
          { label: "TỔNG BÀI", value: stats.total, color: "text-ink" },
          {
            label: "CHỜ DUYỆT",
            value: stats.pending,
            color: "text-[var(--status-warn)]",
          },
          {
            label: "ĐÃ DUYỆT",
            value: stats.approved,
            color: "text-[var(--status-ok)]",
          },
          {
            label: "TREND MỚI",
            value: newTrendsCount,
            color: newTrendsCount > 0 ? "text-vermilion" : "text-ink",
          },
        ].map((item, i) => (
          <div
            key={item.label}
            className={`px-5 py-4 ${
              i > 0 ? "sm:border-l sm:border-hairline" : ""
            } ${i >= 2 ? "border-t border-hairline sm:border-t-0" : ""} ${
              i % 2 === 1 ? "border-l border-hairline sm:border-l" : ""
            }`}
          >
            <span className="font-mono text-xs text-ink-secondary">
              {item.label}
            </span>
            <strong
              className={`mt-1 block font-mono text-[38px] leading-tight font-medium tracking-[-0.06em] tabular-nums ${item.color}`}
            >
              {item.value}
            </strong>
          </div>
        ))}
      </section>

      {showFilters && <CollectorSettingsPanel defaultOpen />}

      {/* 4-Tab Editorial Underline Navigation */}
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
                  className={`font-mono text-xs ${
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

      {/* TAB 01: INBOX */}
      {activeTab === "inbox" && (
        <CollectorInbox
          candidates={candidates}
          loading={loading}
          onRefresh={loadCandidates}
          onActionDone={handleCollected}
        />
      )}

      {/* TAB 02: SOURCES */}
      {activeTab === "sources" && (
        <SourcesManager
          onCollected={handleCollected}
          onTrendsUpdated={handleTrendsUpdated}
        />
      )}

      {/* TAB 03: TREND RADAR */}
      {activeTab === "trends" && (
        <ViralTrendRadarPanel
          refreshSignal={trendsRefreshSignal}
          onStoryGenerated={handleCollected}
        />
      )}

      {/* TAB 04: STUDIO & QUICK COLLECT */}
      {activeTab === "studio" && (
        <div className="space-y-6">
          <SeedStudioPanel defaultOpen onGenerated={handleCollected} />
          <QuickCollectBar onCollected={handleCollected} />
        </div>
      )}
    </div>
  );
}
