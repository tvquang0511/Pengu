"use client";

import type { DiscoverySourceResponseDto } from "@/features/discovery/types";
import { StudioButton } from "@/shared/ui/primitives";

interface ChannelSourceTableProps {
  sources: DiscoverySourceResponseDto[];
  runningId: string | null;
  syncingId?: string | null;
  showTypeColumn?: boolean;
  emptyMessage?: string;
  onRun: (source: DiscoverySourceResponseDto) => void;
  onSyncApify?: (source: DiscoverySourceResponseDto) => void;
  onToggle: (source: DiscoverySourceResponseDto) => void;
  onEdit: (source: DiscoverySourceResponseDto) => void;
  onDelete: (source: DiscoverySourceResponseDto) => void;
}

export function getSourceTypeLabel(type: string): string {
  switch (type) {
    case "RSS":
      return "RSS";
    case "REDDIT":
      return "REDDIT";
    case "YOUTUBE_COMMENTS":
      return "YT MV";
    case "YOUTUBE_TRANSCRIPT":
      return "YT RADIO";
    case "APIFY_FB_CONFESSION":
      return "APIFY FB";
    case "APIFY_TREND_RADAR":
      return "APIFY RADAR";
    case "APIFY_COMPETITOR":
      return "APIFY OUTLIER";
    default:
      return type;
  }
}

export function summarizeSourceTarget(source: DiscoverySourceResponseDto): string {
  const cfg = source.config ?? {};
  if (source.type === "RSS") return String(cfg.feedUrl ?? "—");
  if (source.type === "REDDIT") {
    const sub = String(cfg.subreddit ?? "").replace(/^r\//i, "");
    const min = Number(cfg.minUpvotes ?? 0);
    return `r/${sub}${min > 0 ? ` · ≥${min} upvotes` : ""}`;
  }
  if (
    source.type === "YOUTUBE_COMMENTS" ||
    source.type === "YOUTUBE_TRANSCRIPT"
  ) {
    const list = Array.isArray(cfg.videoUrls)
      ? (cfg.videoUrls as string[])
      : cfg.videoUrlOrId
        ? [String(cfg.videoUrlOrId)]
        : [];
    const extra =
      source.type === "YOUTUBE_COMMENTS"
        ? ` · ≥${Number(cfg.minLikes ?? 20)} likes`
        : " · CC miễn phí";
    if (list.length === 0) return "Chưa có link video";
    return list.length === 1
      ? `${list[0]}${extra}`
      : `${list.length} video YouTube${extra}`;
  }
  if (source.type === "APIFY_FB_CONFESSION") {
    const pages = Array.isArray(cfg.pageUrls) ? (cfg.pageUrls as string[]) : [];
    return pages.length > 0 ? `${pages.length} FB Page` : "Chưa có Page";
  }
  if (source.type === "APIFY_TREND_RADAR") {
    const tags = Array.isArray(cfg.hashtags) ? (cfg.hashtags as string[]) : [];
    const plat = String(cfg.platform ?? "TIKTOK");
    return `${plat}: ${tags.slice(0, 4).join(", ") || "—"}`;
  }
  if (source.type === "APIFY_COMPETITOR") {
    const comps = Array.isArray(cfg.competitors)
      ? (cfg.competitors as string[])
      : [];
    return `${comps.length} đối thủ · ≥${Number(cfg.minOutlierRatio ?? 2.5)}× median`;
  }
  return "—";
}

function isApifyType(type: string): boolean {
  return type.startsWith("APIFY_");
}

function isApifyPendingSync(source: DiscoverySourceResponseDto): boolean {
  if (!isApifyType(source.type)) return false;
  const cfg = source.config ?? {};
  return (
    Boolean(cfg.lastApifyRunId) &&
    (cfg.apifyRunStatus === "RUNNING" || cfg.apifyRunStatus === "READY")
  );
}

export function ChannelSourceTable({
  sources,
  runningId,
  syncingId,
  showTypeColumn = false,
  emptyMessage = "Chưa có nguồn nào được lưu trong kênh này.",
  onRun,
  onSyncApify,
  onToggle,
  onEdit,
  onDelete,
}: ChannelSourceTableProps) {
  if (sources.length === 0) {
    return (
      <div className="border border-hairline bg-elevated/30 px-5 py-8 text-center text-xs text-ink-secondary">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto border border-hairline bg-surface">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-hairline bg-elevated/50 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-secondary">
            <th className="w-14 px-3 py-2.5">Bật</th>
            <th className="px-3 py-2.5">Tên nguồn & Mục tiêu</th>
            {showTypeColumn && <th className="w-28 px-3 py-2.5">Kênh</th>}
            <th className="w-36 px-3 py-2.5">Lần quét cuối</th>
            <th className="w-48 px-3 py-2.5 text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {sources.map((src) => {
            const isBusy = runningId === src.id;
            const isSyncing = syncingId === src.id;
            const apify = isApifyType(src.type);
            const pendingSync = isApifyPendingSync(src);
            const actorTier = String(src.config?.actorTier ?? "");

            return (
              <tr
                key={src.id}
                className={`transition hover:bg-elevated/40 ${
                  !src.isEnabled ? "opacity-60" : ""
                }`}
              >
                <td className="px-3 py-2.5 align-middle">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={src.isEnabled}
                    onClick={() => onToggle(src)}
                    title={src.isEnabled ? "Đang bật — bấm để tắt" : "Đang tắt — bấm để bật"}
                    className="inline-flex items-center"
                  >
                    <span
                      className="sc-switch"
                      data-checked={src.isEnabled ? "true" : "false"}
                    />
                  </button>
                </td>

                <td className="max-w-[340px] px-3 py-2.5 align-middle">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-ink">
                      {src.name}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                      {src.totalCollected} bài
                    </span>
                    {actorTier === "EXPENSIVE" && (
                      <span className="border border-[var(--status-danger)]/50 bg-[var(--status-danger)]/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-[var(--status-danger)]">
                        EXPENSIVE
                      </span>
                    )}
                    {pendingSync && (
                      <span className="border border-vermilion/50 bg-vermilion-soft px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-vermilion">
                        Đang chờ đồng bộ
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-ink-secondary">
                    {summarizeSourceTarget(src)}
                  </p>
                  {src.lastError && (
                    <p className="mt-1 truncate font-mono text-[11px] text-[var(--status-danger)]">
                      Lỗi: {src.lastError}
                    </p>
                  )}
                </td>

                {showTypeColumn && (
                  <td className="px-3 py-2.5 align-middle">
                    <span
                      className={`inline-block border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        apify
                          ? "border-vermilion/40 bg-vermilion-soft text-vermilion"
                          : "border-hairline bg-canvas text-ink-secondary"
                      }`}
                    >
                      {getSourceTypeLabel(src.type)}
                    </span>
                  </td>
                )}

                <td className="px-3 py-2.5 align-middle font-mono text-[11px] tabular-nums text-ink-secondary">
                  {src.lastFetchedAt
                    ? new Date(src.lastFetchedAt).toLocaleString("vi-VN", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "Chưa quét"}
                </td>

                <td className="px-3 py-2.5 text-right align-middle">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    {pendingSync && onSyncApify ? (
                      <StudioButton
                        size="sm"
                        variant="primary"
                        disabled={isSyncing}
                        onClick={() => onSyncApify(src)}
                      >
                        {isSyncing ? "Đang đồng bộ..." : "Đồng bộ"}
                      </StudioButton>
                    ) : (
                      <StudioButton
                        size="sm"
                        variant={apify ? "secondary" : "primary"}
                        disabled={isBusy}
                        onClick={() => onRun(src)}
                      >
                        {isBusy ? "Đang quét..." : "Quét"}
                      </StudioButton>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(src)}
                      className="inline-flex h-8 items-center border border-hairline px-2 font-mono text-[11px] text-ink-secondary hover:border-line-strong hover:text-ink"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(src)}
                      title="Xóa nguồn"
                      className="inline-flex h-8 items-center border border-hairline px-2 font-mono text-[11px] text-ink-secondary hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                    >
                      Xóa
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
