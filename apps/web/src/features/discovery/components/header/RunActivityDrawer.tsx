"use client";

import { StudioButton } from "@/shared/ui/primitives";
import { StudioDrawer } from "../shared/StudioDrawer";

export interface DiscoveryRunLogEntry {
  id: string;
  timestamp: string;
  channel: string;
  sourceName: string;
  status: "OK" | "ASYNC" | "ERROR";
  collectedCount: number;
  skippedDuplicates: number;
  message?: string;
}

interface RunActivityDrawerProps {
  open: boolean;
  onClose: () => void;
  logs: DiscoveryRunLogEntry[];
  onClear: () => void;
}

export function RunActivityDrawer({
  open,
  onClose,
  logs,
  onClear,
}: RunActivityDrawerProps) {
  return (
    <StudioDrawer
      open={open}
      onClose={onClose}
      eyebrow="ACTIVITY LOG"
      eyebrowIndex="LOG"
      title="Nhật ký quét nguồn"
      subtitle="Theo dõi kết quả các lần quét thủ công, quét hàng loạt và Apify async trong phiên làm việc."
      footer={
        <>
          {logs.length > 0 && (
            <StudioButton variant="ghost" size="sm" onClick={onClear}>
              Xóa nhật ký
            </StudioButton>
          )}
          <StudioButton variant="secondary" size="sm" onClick={onClose}>
            Đóng
          </StudioButton>
        </>
      }
    >
      {logs.length === 0 ? (
        <div className="border border-hairline bg-elevated/40 px-5 py-10 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-ink-secondary">
            Chưa có hoạt động nào
          </p>
          <p className="mt-2 text-sm text-ink-secondary">
            Khi bạn bấm Quét nguồn hoặc Nhập nhanh, lịch sử chi tiết (+bài mới,
            trùng lặp, hoặc lỗi kết nối) sẽ hiển thị tại đây.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-hairline border border-hairline bg-surface">
          {logs.map((entry) => {
            const statusColor =
              entry.status === "OK"
                ? "text-[var(--status-ok)] border-[var(--status-ok)]/40"
                : entry.status === "ASYNC"
                  ? "text-[var(--status-warn)] border-[var(--status-warn)]/40"
                  : "text-[var(--status-danger)] border-[var(--status-danger)]/40";
            return (
              <div key={entry.id} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${statusColor}`}
                    >
                      {entry.status}
                    </span>
                    <span className="border border-hairline bg-elevated px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-secondary">
                      {entry.channel}
                    </span>
                    <span className="truncate text-sm font-semibold text-ink">
                      {entry.sourceName}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-secondary">
                    {new Date(entry.timestamp).toLocaleTimeString("vi-VN", {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-ink-secondary">
                  {entry.status !== "ERROR" && (
                    <>
                      <span className="text-[var(--status-ok)]">
                        +{entry.collectedCount} bài mới
                      </span>
                      <span>{entry.skippedDuplicates} trùng lặp</span>
                    </>
                  )}
                  {entry.message && (
                    <span
                      className={
                        entry.status === "ERROR"
                          ? "text-[var(--status-danger)]"
                          : "text-ink-secondary"
                      }
                    >
                      {entry.message}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </StudioDrawer>
  );
}
