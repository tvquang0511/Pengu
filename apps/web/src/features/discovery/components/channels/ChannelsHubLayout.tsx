"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import type {
  ApifyStatusDto,
  DiscoveryIntegrationsStatusDto,
  DiscoverySourceResponseDto,
} from "@/features/discovery/types";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import type { DiscoveryRunLogEntry } from "../header/RunActivityDrawer";
import { ApifyChannelWorkspace } from "./ApifyChannelWorkspace";
import {
  ChannelsOverviewHub,
  type ChannelSectionId,
} from "./ChannelsOverviewHub";
import { ExternalIntegrationsWorkspace } from "./ExternalIntegrationsWorkspace";
import { RedditChannelWorkspace } from "./RedditChannelWorkspace";
import { RssChannelWorkspace } from "./RssChannelWorkspace";
import { SourceEditDrawer } from "./SourceEditDrawer";
import { YoutubeChannelWorkspace } from "./YoutubeChannelWorkspace";

interface ChannelsHubLayoutProps {
  onCollected: () => void | Promise<void>;
  onTrendsUpdated: () => void;
  onOpenTrendRadar: () => void;
  onOpenQuickCapture: () => void;
  onLogRun: (entry: Omit<DiscoveryRunLogEntry, "id" | "timestamp">) => void;
}

export function ChannelsHubLayout({
  onCollected,
  onTrendsUpdated,
  onOpenTrendRadar,
  onOpenQuickCapture,
  onLogRun,
}: ChannelsHubLayoutProps) {
  const toast = useToast();
  const [activeSection, setActiveSection] =
    useState<ChannelSectionId>("overview");
  const [sources, setSources] = useState<DiscoverySourceResponseDto[]>([]);
  const [apifyStatus, setApifyStatus] = useState<ApifyStatusDto | null>(null);
  const [integrations, setIntegrations] =
    useState<DiscoveryIntegrationsStatusDto | null>(null);
  const [loading, setLoading] = useState(true);

  const [runningId, setRunningId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncingAllPending, setSyncingAllPending] = useState(false);
  const [batchRunning, setBatchRunning] = useState<
    "free" | "youtube" | "apify" | null
  >(null);
  const [editingSource, setEditingSource] =
    useState<DiscoverySourceResponseDto | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [srcList, apify, integ] = await Promise.all([
        apiClient.getDiscoverySources(),
        apiClient.getApifyStatus().catch(() => null),
        apiClient.getDiscoveryIntegrationsStatus().catch(() => null),
      ]);
      setSources(srcList);
      setApifyStatus(apify);
      setIntegrations(integ);
    } catch (err) {
      toast.fromError(err, "Không thể tải danh sách kênh săn truyện");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRunSource = async (source: DiscoverySourceResponseDto) => {
    setRunningId(source.id);
    try {
      const res = await apiClient.runDiscoverySource(source.id);
      if (res.async) {
        onLogRun({
          channel: source.type,
          sourceName: source.name,
          status: "ASYNC",
          collectedCount: 0,
          skippedDuplicates: 0,
          message: res.message || `Đã kích hoạt Run #${res.runId ?? ""}`,
        });
        toast.info(
          `Đã khởi chạy Apify: ${source.name}`,
          res.message || "Kết quả sẽ tự đồng bộ qua Webhook hoặc bấm Sync sau 1–2 phút.",
        );
        onTrendsUpdated();
      } else {
        onLogRun({
          channel: source.type,
          sourceName: source.name,
          status: "OK",
          collectedCount: res.collectedCount,
          skippedDuplicates: res.skippedDuplicates,
        });
        toast.success(
          `Quét "${source.name}": +${res.collectedCount} bài mới`,
          `Bỏ qua ${res.skippedDuplicates} bài trùng`,
        );
        if (res.collectedCount > 0) {
          penguReact("COLLECT_DONE", { count: res.collectedCount });
        }
      }
      await Promise.all([loadAll(), onCollected()]);
    } catch (err) {
      onLogRun({
        channel: source.type,
        sourceName: source.name,
        status: "ERROR",
        collectedCount: 0,
        skippedDuplicates: 0,
        message: err instanceof Error ? err.message : "Lỗi quét nguồn",
      });
      toast.fromError(err, `Quét "${source.name}" thất bại`);
    } finally {
      setRunningId(null);
    }
  };

  const handleSyncApify = async (source: DiscoverySourceResponseDto) => {
    setSyncingId(source.id);
    try {
      const res = await apiClient.syncApifySource(source.id);
      onLogRun({
        channel: source.type,
        sourceName: `${source.name} (Sync)`,
        status: "OK",
        collectedCount: res.collectedCount + res.trendsCreated,
        skippedDuplicates: res.skippedDuplicates ?? 0,
        message:
          res.trendsCreated > 0
            ? `+${res.trendsCreated} Trend mới`
            : res.message,
      });
      toast.success(
        `Đồng bộ Apify xong: ${source.name}`,
        res.trendsCreated > 0
          ? `+${res.trendsCreated} Trend mới trong Trend Radar`
          : `+${res.collectedCount} bài mới vào Hộp duyệt`,
      );
      onTrendsUpdated();
      await Promise.all([loadAll(), onCollected()]);
    } catch (err) {
      onLogRun({
        channel: source.type,
        sourceName: `${source.name} (Sync)`,
        status: "ERROR",
        collectedCount: 0,
        skippedDuplicates: 0,
        message: err instanceof Error ? err.message : "Đồng bộ Apify thất bại",
      });
      toast.fromError(err, `Đồng bộ Apify thất bại`);
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncAllPending = async () => {
    setSyncingAllPending(true);
    try {
      const res = await apiClient.syncAllPendingApifyRuns();
      onLogRun({
        channel: "APIFY SYNC",
        sourceName: `Đồng bộ ${res.checkedCount} Run chờ`,
        status: res.failedCount > 0 && res.syncedCount === 0 ? "ERROR" : "OK",
        collectedCount: res.totalCollected + res.totalTrendsCreated,
        skippedDuplicates: 0,
        message: `Xong: ${res.syncedCount} · Đang chạy: ${res.stillRunningCount}${res.failedCount > 0 ? ` · Lỗi: ${res.failedCount}` : ""}`,
      });
      toast.success(
        `Đã kiểm tra ${res.checkedCount} Run Apify`,
        `Đồng bộ xong: ${res.syncedCount} · Vẫn đang chạy: ${res.stillRunningCount} · +${res.totalTrendsCreated} Trend / +${res.totalCollected} bài`,
      );
      onTrendsUpdated();
      await Promise.all([loadAll(), onCollected()]);
    } catch (err) {
      toast.fromError(err, "Đồng bộ tất cả Run Apify thất bại");
    } finally {
      setSyncingAllPending(false);
    }
  };

  const handleRunBatch = async (group: "free" | "youtube" | "apify") => {
    const targets = sources.filter((s) => {
      if (!s.isEnabled) return false;
      if (group === "free") {
        return (
          s.type === "RSS" ||
          s.type === "REDDIT" ||
          s.type === "YOUTUBE_TRANSCRIPT"
        );
      }
      if (group === "youtube") return s.type === "YOUTUBE_COMMENTS";
      return s.type.startsWith("APIFY_");
    });

    if (targets.length === 0) return;

    setBatchRunning(group);
    let totalCollected = 0;
    let totalSkipped = 0;
    let failedCount = 0;

    for (const src of targets) {
      try {
        const res = await apiClient.runDiscoverySource(src.id);
        totalCollected += res.collectedCount ?? 0;
        totalSkipped += res.skippedDuplicates ?? 0;
        onLogRun({
          channel: src.type,
          sourceName: src.name,
          status: res.async ? "ASYNC" : "OK",
          collectedCount: res.collectedCount ?? 0,
          skippedDuplicates: res.skippedDuplicates ?? 0,
          message: res.async ? res.message : undefined,
        });
      } catch (err) {
        failedCount++;
        onLogRun({
          channel: src.type,
          sourceName: src.name,
          status: "ERROR",
          collectedCount: 0,
          skippedDuplicates: 0,
          message: err instanceof Error ? err.message : "Lỗi quét nguồn",
        });
      }
    }

    if (group === "apify") {
      toast.info(
        `Đã kích hoạt ${targets.length - failedCount}/${targets.length} nguồn Apify`,
        "Mở Nhật ký quét hoặc 03 Trend Radar để theo dõi kết quả.",
      );
      onTrendsUpdated();
    } else {
      toast.success(
        `Hoàn tất quét ${targets.length} nguồn: +${totalCollected} bài mới`,
        `Trùng: ${totalSkipped}${failedCount > 0 ? ` · Lỗi: ${failedCount}` : ""}`,
      );
      if (totalCollected > 0) {
        penguReact("COLLECT_DONE", { count: totalCollected });
      }
    }

    await Promise.all([loadAll(), onCollected()]);
    setBatchRunning(null);
  };

  const handleToggleSource = async (source: DiscoverySourceResponseDto) => {
    try {
      await apiClient.updateDiscoverySource(source.id, {
        isEnabled: !source.isEnabled,
      });
      await loadAll();
    } catch (err) {
      toast.fromError(err, "Không thể đổi trạng thái nguồn");
    }
  };

  const handleDeleteSource = async (source: DiscoverySourceResponseDto) => {
    try {
      await apiClient.deleteDiscoverySource(source.id);
      toast.success(`Đã xóa nguồn "${source.name}"`);
      await Promise.all([loadAll(), onCollected()]);
    } catch (err) {
      toast.fromError(err, "Xóa nguồn thất bại");
    }
  };

  const grouped = useMemo(
    () => ({
      rss: sources.filter((s) => s.type === "RSS"),
      reddit: sources.filter((s) => s.type === "REDDIT"),
      youtube: sources.filter(
        (s) => s.type === "YOUTUBE_COMMENTS" || s.type === "YOUTUBE_TRANSCRIPT",
      ),
      apify: sources.filter((s) => s.type.startsWith("APIFY_")),
    }),
    [sources],
  );

  const railPullItems: Array<{
    id: ChannelSectionId;
    label: string;
    count: number;
    dot: "ok" | "warn";
  }> = [
    { id: "rss", label: "RSS & Báo mạng", count: grouped.rss.length, dot: "ok" },
    { id: "reddit", label: "Reddit", count: grouped.reddit.length, dot: "ok" },
    {
      id: "youtube",
      label: "YouTube (MV/Radio)",
      count: grouped.youtube.length,
      dot: integrations?.youtube.configured ? "ok" : "warn",
    },
    {
      id: "apify",
      label: "Apify Viral",
      count: grouped.apify.length,
      dot: apifyStatus?.configured ? "ok" : "warn",
    },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
      {/* LEFT CHANNEL RAIL */}
      <aside className="self-start border border-hairline bg-surface">
        <div className="border-b border-hairline p-2">
          <button
            type="button"
            onClick={() => setActiveSection("overview")}
            className={`flex w-full items-center justify-between border-l-2 px-3 py-2.5 text-left text-xs font-semibold transition ${
              activeSection === "overview"
                ? "border-l-vermilion bg-elevated text-ink"
                : "border-l-transparent text-ink-secondary hover:bg-elevated/50 hover:text-ink"
            }`}
          >
            <span>Tổng quan & Chạy nhanh</span>
            <span className="font-mono text-[10px] text-ink-muted">
              {sources.length}
            </span>
          </button>
        </div>

        <div className="border-b border-hairline p-2">
          <span className="block px-3 pb-1.5 pt-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
            KÊNH QUÉT TỰ ĐỘNG (PULL)
          </span>
          <div className="space-y-0.5">
            {railPullItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`flex w-full items-center justify-between border-l-2 px-3 py-2 text-left text-xs transition ${
                    active
                      ? "border-l-vermilion bg-elevated font-semibold text-ink"
                      : "border-l-transparent text-ink-secondary hover:bg-elevated/50 hover:text-ink"
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 ${
                        item.dot === "ok"
                          ? "bg-[var(--status-ok)]"
                          : "bg-[var(--status-warn)]"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-2">
          <span className="block px-3 pb-1.5 pt-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
            KÊNH ĐẨY VÀO (PUSH)
          </span>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => setActiveSection("integrations")}
              className={`flex w-full items-center justify-between border-l-2 px-3 py-2 text-left text-xs transition ${
                activeSection === "integrations"
                  ? "border-l-vermilion bg-elevated font-semibold text-ink"
                  : "border-l-transparent text-ink-secondary hover:bg-elevated/50 hover:text-ink"
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <span
                  className={`h-1.5 w-1.5 shrink-0 ${
                    integrations?.telegramBot.configured ||
                    integrations?.ingestWebhook.configured
                      ? "bg-[var(--status-ok)]"
                      : "bg-[var(--status-warn)]"
                  }`}
                />
                <span>Telegram & Webhook</span>
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenQuickCapture}
              className="flex w-full items-center justify-between border-l-2 border-l-transparent px-3 py-2 text-left text-xs text-vermilion transition hover:bg-vermilion-soft/40"
            >
              <span>Nhập nhanh (1 lần)</span>
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT DEDICATED WORKSPACE */}
      <main className="min-w-0">
        {loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-28 border border-hairline bg-surface" />
            <div className="h-64 border border-hairline bg-surface" />
          </div>
        ) : activeSection === "overview" ? (
          <ChannelsOverviewHub
            sources={sources}
            apifyStatus={apifyStatus}
            integrations={integrations}
            runningId={runningId}
            syncingId={syncingId}
            batchRunning={batchRunning}
            onSelectChannel={setActiveSection}
            onRunBatch={(group) => void handleRunBatch(group)}
            onRunSource={(s) => void handleRunSource(s)}
            onSyncApify={(s) => void handleSyncApify(s)}
            onToggleSource={(s) => void handleToggleSource(s)}
            onEditSource={setEditingSource}
            onDeleteSource={(s) => void handleDeleteSource(s)}
          />
        ) : activeSection === "rss" ? (
          <RssChannelWorkspace
            sources={grouped.rss}
            runningId={runningId}
            onRefresh={loadAll}
            onRunSource={(s) => void handleRunSource(s)}
            onToggleSource={(s) => void handleToggleSource(s)}
            onEditSource={setEditingSource}
            onDeleteSource={(s) => void handleDeleteSource(s)}
          />
        ) : activeSection === "reddit" ? (
          <RedditChannelWorkspace
            sources={grouped.reddit}
            runningId={runningId}
            onRefresh={loadAll}
            onRunSource={(s) => void handleRunSource(s)}
            onToggleSource={(s) => void handleToggleSource(s)}
            onEditSource={setEditingSource}
            onDeleteSource={(s) => void handleDeleteSource(s)}
          />
        ) : activeSection === "youtube" ? (
          <YoutubeChannelWorkspace
            sources={grouped.youtube}
            integrations={integrations}
            runningId={runningId}
            onRefresh={loadAll}
            onCollected={onCollected}
            onLogRun={onLogRun}
            onRunSource={(s) => void handleRunSource(s)}
            onToggleSource={(s) => void handleToggleSource(s)}
            onEditSource={setEditingSource}
            onDeleteSource={(s) => void handleDeleteSource(s)}
          />
        ) : activeSection === "apify" ? (
          <ApifyChannelWorkspace
            sources={grouped.apify}
            apifyStatus={apifyStatus}
            runningId={runningId}
            syncingId={syncingId}
            syncingAllPending={syncingAllPending}
            onRefresh={loadAll}
            onOpenTrendRadar={onOpenTrendRadar}
            onRunSource={(s) => void handleRunSource(s)}
            onSyncApify={(s) => void handleSyncApify(s)}
            onSyncAllPending={() => void handleSyncAllPending()}
            onToggleSource={(s) => void handleToggleSource(s)}
            onEditSource={setEditingSource}
            onDeleteSource={(s) => void handleDeleteSource(s)}
          />
        ) : (
          <ExternalIntegrationsWorkspace integrations={integrations} />
        )}
      </main>

      {/* SHARED EDIT SOURCE DRAWER */}
      <SourceEditDrawer
        source={editingSource}
        onClose={() => setEditingSource(null)}
        onSaved={loadAll}
      />
    </div>
  );
}
