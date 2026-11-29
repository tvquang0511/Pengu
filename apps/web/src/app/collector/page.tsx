"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { StoryResponseDto } from "@/types/api";
import { CollectorInbox } from "@/components/discovery/CollectorInbox";
import { CollectorSettingsPanel } from "@/components/discovery/CollectorSettingsPanel";
import { QueueHealthBar } from "@/components/discovery/QueueHealthBar";
import { QuickCollectBar } from "@/components/discovery/QuickCollectBar";
import { SourcesManager } from "@/components/discovery/SourcesManager";
import { apiClient } from "@/lib/api";

export default function CollectorPage() {
  const [candidates, setCandidates] = useState<StoryResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCandidates = useCallback(async () => {
    try {
      setError(null);
      const data = await apiClient.getDiscoveryCandidates({
        decision: "ALL",
        minScore: 0,
      });
      setCandidates(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách bài đã thu thập",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCandidates();
  }, [loadCandidates]);

  // Auto-poll every 4s while any candidate is still QUEUED or RUNNING AI scoring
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

  const handleCollected = async (message: string) => {
    setBanner(message);
    await loadCandidates();
  };

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      {/* Header & Summary Stats */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            Công đoạn 1 • Content Collector Workbench
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Thu Thập &amp; Kiểm Duyệt Câu Chuyện
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Khu vực chuyên biệt để test thu thập nguồn tin, kiểm tra chất lượng bóc trọn bài viết (Readability) và chấm điểm AI trước khi chuyển sang Xưởng Comic.
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded-xl border border-zinc-200 bg-white px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-[11px] text-zinc-500">Tổng bài</div>
            <div className="text-lg font-bold">{stats.total}</div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-[11px] text-zinc-500">Full bài</div>
            <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
              {stats.fullTextCount}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-[11px] text-zinc-500">Chờ duyệt</div>
            <div className="text-lg font-bold text-amber-600 dark:text-amber-400">
              {stats.pending}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-[11px] text-zinc-500">Đã duyệt</div>
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {stats.approved}
            </div>
          </div>
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-emerald-600 hover:underline"
          >
            Đóng
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* 0. Mini System Health & Queue Status */}
      <QueueHealthBar onRetried={loadCandidates} />

      {/* 1. Saved Sources Manager */}
      <SourcesManager onCollected={handleCollected} />

      {/* 2. Pre-Filter & Keyword Settings */}
      <CollectorSettingsPanel onSaved={(msg) => setBanner(msg)} />

      {/* 3. Quick Ad-hoc Test & Manual Story Bar */}
      <QuickCollectBar onCollected={handleCollected} />

      {/* 3. Master-Detail Inbox & Full Text Reader */}
      <CollectorInbox
        candidates={candidates}
        loading={loading}
        onRefresh={loadCandidates}
        onActionDone={handleCollected}
      />
    </main>
  );
}
