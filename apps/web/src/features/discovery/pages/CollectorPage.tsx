"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CollectorInbox } from "@/features/discovery/components/CollectorInbox";
import { CollectorSettingsPanel } from "@/features/discovery/components/CollectorSettingsPanel";
import { QuickCollectBar } from "@/features/discovery/components/QuickCollectBar";
import { SeedStudioPanel } from "@/features/discovery/components/SeedStudioPanel";
import { SourcesManager } from "@/features/discovery/components/SourcesManager";
import { ViralTrendRadarPanel } from "@/features/discovery/components/ViralTrendRadarPanel";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
import { EditorialHeader } from "@/shared/ui/primitives";
import type { StoryResponseDto } from "@/shared/types/story";

export default function CollectorPage() {
  const toast = useToast();
  const [candidates, setCandidates] = useState<StoryResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [trendsRefreshSignal, setTrendsRefreshSignal] = useState(0);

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

  useEffect(() => {
    void loadCandidates();
  }, [loadCandidates]);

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
    let fullTextCount = 0;
    for (const c of candidates) {
      const disc = (c.metadata as Record<string, any> | undefined)?.discovery;
      if (disc?.decision === "APPROVED") approved++;
      else if (!disc?.decision || disc.decision === "PENDING") pending++;
      if ((c.originalText?.length ?? 0) >= 400) fullTextCount++;
    }
    return {
      total: candidates.length,
      pending,
      approved,
      fullTextCount,
    };
  }, [candidates]);

  const handleCollected = async () => {
    await loadCandidates();
  };

  return (
    <div className="space-y-7">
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
            label: "FULL BÀI",
            value: stats.fullTextCount,
            color: "text-ink",
          },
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

      <SourcesManager
        onCollected={handleCollected}
        onTrendsUpdated={() => setTrendsRefreshSignal((v) => v + 1)}
      />

      <ViralTrendRadarPanel
        refreshSignal={trendsRefreshSignal}
        onStoryGenerated={handleCollected}
      />

      <SeedStudioPanel onGenerated={handleCollected} />

      <QuickCollectBar onCollected={handleCollected} />

      <CollectorInbox
        candidates={candidates}
        loading={loading}
        onRefresh={loadCandidates}
        onActionDone={handleCollected}
      />
    </div>
  );
}
