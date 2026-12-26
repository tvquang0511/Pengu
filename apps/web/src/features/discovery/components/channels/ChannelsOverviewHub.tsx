"use client";

import { useMemo, useState } from "react";
import type {
  ApifyStatusDto,
  DiscoveryIntegrationsStatusDto,
  DiscoverySourceResponseDto,
} from "@/features/discovery/types";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
import { ChannelSourceTable } from "./ChannelSourceTable";

export type ChannelSectionId =
  | "overview"
  | "rss"
  | "reddit"
  | "youtube"
  | "apify"
  | "integrations";

interface ChannelsOverviewHubProps {
  sources: DiscoverySourceResponseDto[];
  apifyStatus: ApifyStatusDto | null;
  integrations: DiscoveryIntegrationsStatusDto | null;
  runningId: string | null;
  syncingId: string | null;
  batchRunning: "free" | "youtube" | "apify" | null;
  onSelectChannel: (id: ChannelSectionId) => void;
  onRunBatch: (group: "free" | "youtube" | "apify") => void;
  onRunSource: (source: DiscoverySourceResponseDto) => void;
  onSyncApify: (source: DiscoverySourceResponseDto) => void;
  onToggleSource: (source: DiscoverySourceResponseDto) => void;
  onEditSource: (source: DiscoverySourceResponseDto) => void;
  onDeleteSource: (source: DiscoverySourceResponseDto) => void;
}

export function ChannelsOverviewHub({
  sources,
  apifyStatus,
  integrations,
  runningId,
  syncingId,
  batchRunning,
  onSelectChannel,
  onRunBatch,
  onRunSource,
  onSyncApify,
  onToggleSource,
  onEditSource,
  onDeleteSource,
}: ChannelsOverviewHubProps) {
  const [search, setSearch] = useState("");
  const [onlyEnabled, setOnlyEnabled] = useState(false);

  const counts = useMemo(() => {
    const by = {
      rss: 0,
      reddit: 0,
      youtubeMv: 0,
      youtubeRadio: 0,
      apify: 0,
      freeEnabled: 0,
      ytMvEnabled: 0,
      apifyEnabled: 0,
    };
    for (const s of sources) {
      if (s.type === "RSS") {
        by.rss++;
        if (s.isEnabled) by.freeEnabled++;
      } else if (s.type === "REDDIT") {
        by.reddit++;
        if (s.isEnabled) by.freeEnabled++;
      } else if (s.type === "YOUTUBE_TRANSCRIPT") {
        by.youtubeRadio++;
        if (s.isEnabled) by.freeEnabled++;
      } else if (s.type === "YOUTUBE_COMMENTS") {
        by.youtubeMv++;
        if (s.isEnabled) by.ytMvEnabled++;
      } else if (s.type.startsWith("APIFY_")) {
        by.apify++;
        if (s.isEnabled) by.apifyEnabled++;
      }
    }
    return by;
  }, [sources]);

  const filteredSources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sources.filter((s) => {
      if (onlyEnabled && !s.isEnabled) return false;
      if (q && !`${s.name} ${s.type} ${s.category}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [onlyEnabled, search, sources]);

  const channelCards: Array<{
    id: ChannelSectionId;
    title: string;
    desc: string;
    costBadge: string;
    countLabel: string;
    ready: boolean;
    readyHint: string;
  }> = [
    {
      id: "rss",
      title: "RSS & Báo mạng",
      desc: "Tự bóc bài báo, tâm sự qua Readability / Jina.",
      costBadge: "MIỄN PHÍ",
      countLabel: `${counts.rss} nguồn`,
      ready: true,
      readyHint: "Sẵn sàng",
    },
    {
      id: "reddit",
      title: "Reddit",
      desc: "Quét bài top từ subreddit, tự dự phòng Arctic Shift.",
      costBadge: "MIỄN PHÍ",
      countLabel: `${counts.reddit} nguồn`,
      ready: true,
      readyHint: "Sẵn sàng",
    },
    {
      id: "youtube",
      title: "YouTube (MV & Radio)",
      desc: "Bình luận MV nhạc buồn & phụ đề CC Radio/Podcast.",
      costBadge: "FREE QUOTA",
      countLabel: `${counts.youtubeMv + counts.youtubeRadio} nguồn`,
      ready: Boolean(integrations?.youtube.configured),
      readyHint: integrations?.youtube.configured
        ? "Đã có YOUTUBE_API_KEY"
        : "Thiếu YOUTUBE_API_KEY (Radio vẫn chạy free)",
    },
    {
      id: "apify",
      title: "Apify Viral & Đối thủ",
      desc: "FB Confession, TikTok/IG Trend Radar & Outlier đối thủ.",
      costBadge: "APIFY $",
      countLabel: `${counts.apify} nguồn`,
      ready: Boolean(apifyStatus?.configured),
      readyHint: apifyStatus?.configured
        ? "Đã có APIFY_API_TOKEN"
        : "Thiếu APIFY_API_TOKEN",
    },
    {
      id: "integrations",
      title: "Telegram & Webhook",
      desc: "Đẩy bài trực tiếp từ điện thoại, n8n hoặc iOS Shortcuts.",
      costBadge: "PUSH API",
      countLabel: integrations?.telegramBot.configured ? "Bot bật" : "Chưa bật",
      ready: Boolean(
        integrations?.telegramBot.configured ||
          integrations?.ingestWebhook.configured,
      ),
      readyHint:
        integrations?.telegramBot.configured ||
        integrations?.ingestWebhook.configured
          ? "Đang hoạt động"
          : "Chưa cấu hình .env",
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. QUICK BATCH RUN STRIP (RISK-SEPARATED) */}
      <section className="border border-hairline bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <EyebrowLabel index="QUICK RUN">ĐIỀU PHỐI NHANH</EyebrowLabel>
            <h3 className="mt-1 text-base font-bold text-ink">
              Chạy quét theo nhóm chi phí
            </h3>
          </div>
          <span className="font-mono text-[11px] text-ink-secondary">
            Tách riêng nguồn miễn phí và Apify để không bao giờ tốn credit ngoài ý muốn
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="flex flex-col justify-between border border-hairline bg-canvas/50 p-3.5">
            <div>
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="font-semibold text-[var(--status-ok)]">
                  0 ĐỒNG · AN TOÀN
                </span>
                <span className="text-ink-secondary">
                  {counts.freeEnabled} nguồn bật
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-ink">
                RSS + Reddit + YouTube Radio
              </p>
            </div>
            <div className="mt-3">
              <StudioButton
                size="sm"
                disabled={batchRunning !== null || counts.freeEnabled === 0}
                onClick={() => onRunBatch("free")}
              >
                {batchRunning === "free"
                  ? "Đang quét nguồn Free..."
                  : `Quét ${counts.freeEnabled} nguồn Miễn phí`}
              </StudioButton>
            </div>
          </div>

          <div className="flex flex-col justify-between border border-hairline bg-canvas/50 p-3.5">
            <div>
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="font-semibold text-ink">
                  YOUTUBE FREE QUOTA
                </span>
                <span className="text-ink-secondary">
                  {counts.ytMvEnabled} nguồn bật
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-ink">
                Bình luận MV nhạc buồn
              </p>
            </div>
            <div className="mt-3">
              <StudioButton
                variant="secondary"
                size="sm"
                disabled={batchRunning !== null || counts.ytMvEnabled === 0}
                onClick={() => onRunBatch("youtube")}
              >
                {batchRunning === "youtube"
                  ? "Đang quét YouTube..."
                  : `Quét ${counts.ytMvEnabled} nguồn YouTube MV`}
              </StudioButton>
            </div>
          </div>

          <div className="flex flex-col justify-between border border-vermilion/30 bg-vermilion-soft/20 p-3.5">
            <div>
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="font-semibold text-vermilion">
                  TỐN APIFY CREDITS
                </span>
                <span className="text-ink-secondary">
                  {counts.apifyEnabled} nguồn bật
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-ink">
                FB Confession, TikTok/IG Radar & Đối thủ
              </p>
            </div>
            <div className="mt-3">
              <StudioButton
                variant="secondary"
                size="sm"
                disabled={batchRunning !== null || counts.apifyEnabled === 0}
                onClick={() => onRunBatch("apify")}
              >
                {batchRunning === "apify"
                  ? "Đang kích hoạt Apify..."
                  : `Chạy ${counts.apifyEnabled} nguồn Apify`}
              </StudioButton>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CHANNEL HEALTH GRID */}
      <section>
        <div className="mb-2.5 flex items-center justify-between">
          <EyebrowLabel index="CHANNELS">
            TÌNH TRẠNG CÁC KÊNH SĂN TRUYỆN
          </EyebrowLabel>
          <span className="font-mono text-[11px] text-ink-secondary">
            Bấm vào thẻ để mở phòng quản lý riêng của kênh
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {channelCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectChannel(card.id)}
              className="group flex flex-col justify-between border border-hairline bg-surface p-4 text-left transition hover:border-line-strong hover:bg-elevated/40"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink group-hover:text-vermilion">
                    {card.title}
                  </span>
                  <span className="border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
                    {card.costBadge}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {card.desc}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-hairline pt-2.5 font-mono text-[11px]">
                <span className="text-ink">{card.countLabel}</span>
                <span
                  className={
                    card.ready
                      ? "text-[var(--status-ok)]"
                      : "text-[var(--status-warn)]"
                  }
                >
                  {card.readyHint}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. QUICK CONTROL TABLE (ALL SOURCES) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <EyebrowLabel index="ALL">QUẢN LÝ NHANH TẤT CẢ NGUỒN</EyebrowLabel>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên nguồn..."
              className="h-8 w-48 border border-hairline bg-surface px-2.5 text-xs text-ink"
            />
            <label className="inline-flex h-8 items-center gap-2 border border-hairline bg-surface px-2.5 font-mono text-[11px] text-ink-secondary">
              <input
                type="checkbox"
                checked={onlyEnabled}
                onChange={(e) => setOnlyEnabled(e.target.checked)}
                className="accent-vermilion"
              />
              Chỉ nguồn đang bật
            </label>
          </div>
        </div>

        <ChannelSourceTable
          sources={filteredSources}
          runningId={runningId}
          syncingId={syncingId}
          showTypeColumn
          emptyMessage="Chưa có nguồn nào. Chọn 1 kênh ở cột bên trái để thêm nguồn đầu tiên."
          onRun={onRunSource}
          onSyncApify={onSyncApify}
          onToggle={onToggleSource}
          onEdit={onEditSource}
          onDelete={onDeleteSource}
        />
      </section>
    </div>
  );
}
