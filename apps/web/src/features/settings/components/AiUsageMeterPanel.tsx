"use client";

import { useCallback, useEffect, useState } from "react";
import type { AiUsageSummaryDto } from "@/features/settings/api/settings.api";
import { apiClient } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

export function AiUsageMeterPanel() {
  const [summary, setSummary] = useState<AiUsageSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.getAiUsageSummary();
      setSummary(data);
    } catch {
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="space-y-4 border border-hairline bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <EyebrowLabel index="COST GUARD">
            GIÁM SÁT CHI PHÍ &amp; TRẦN NGÂN SÁCH AI (LLM &amp; IMAGE)
          </EyebrowLabel>
          <h2 className="mt-1 text-lg font-bold text-ink">
            Lưu lượng AI hôm nay (Reset 07:00 sáng GMT+7)
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Tự động ghi nhận mọi lệnh gọi LLM/Image và chặn cứng khi chạm trần
            ngày hoặc vượt giới hạn {summary?.maxCallsPerRun ?? 25} lệnh/phiên
            chạy Agent.
          </p>
        </div>
        <StudioButton
          variant="secondary"
          size="sm"
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? "Đang tải..." : "Làm mới"}
        </StudioButton>
      </div>

      {loading && !summary ? (
        <div className="h-24 animate-pulse border border-hairline bg-canvas" />
      ) : summary ? (
        <>
          <div className="grid grid-cols-2 border border-hairline bg-canvas sm:grid-cols-4">
            <div className="px-4 py-3">
              <span className="block font-mono text-[10px] uppercase text-ink-secondary">
                CHI PHÍ HÔM NAY
              </span>
              <strong
                className={`mt-1 block font-mono text-xl font-semibold tabular-nums ${
                  summary.isBlocked
                    ? "text-[var(--status-danger)]"
                    : summary.isWarning
                      ? "text-[var(--status-warn)]"
                      : "text-ink"
                }`}
              >
                ${summary.todaySpentUsd.toFixed(3)}
                <span className="text-xs font-normal text-ink-muted">
                  {" "}
                  / ${summary.dailyBudgetUsd.toFixed(2)}
                </span>
              </strong>
            </div>

            <div className="border-l border-hairline px-4 py-3">
              <span className="block font-mono text-[10px] uppercase text-ink-secondary">
                ẢNH ĐÃ VẼ HÔM NAY
              </span>
              <strong className="mt-1 block font-mono text-xl font-semibold tabular-nums text-ink">
                {summary.todayImages}
                <span className="text-xs font-normal text-ink-muted">
                  {" "}
                  / {summary.dailyMaxImages}
                </span>
              </strong>
            </div>

            <div className="border-t border-hairline px-4 py-3 sm:border-l sm:border-t-0">
              <span className="block font-mono text-[10px] uppercase text-ink-secondary">
                TOKENS HÔM NAY
              </span>
              <strong className="mt-1 block font-mono text-xl font-semibold tabular-nums text-ink">
                {summary.todayTokens.toLocaleString("vi-VN")}
              </strong>
            </div>

            <div className="border-l border-t border-hairline px-4 py-3 sm:border-t-0">
              <span className="block font-mono text-[10px] uppercase text-ink-secondary">
                ƯỚC TÍNH THÁNG NÀY
              </span>
              <strong className="mt-1 block font-mono text-xl font-semibold tabular-nums text-ink">
                ${summary.monthSpentUsd.toFixed(3)}
              </strong>
            </div>
          </div>

          {summary.recentLogs.length > 0 && (
            <div className="overflow-x-auto border border-hairline bg-canvas/40">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-hairline bg-elevated/50 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-secondary">
                    <th className="px-3 py-2">Thời gian</th>
                    <th className="px-3 py-2">Tác vụ</th>
                    <th className="px-3 py-2">Provider / Model</th>
                    <th className="px-3 py-2 text-right">Tokens / Ảnh</th>
                    <th className="px-3 py-2 text-right">Chi phí</th>
                    <th className="px-3 py-2 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline bg-surface font-mono text-[11px]">
                  {summary.recentLogs.slice(0, 10).map((log) => (
                    <tr key={log.id}>
                      <td className="px-3 py-2 tabular-nums text-ink-secondary">
                        {new Date(log.createdAt).toLocaleTimeString("vi-VN", {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </td>
                      <td className="px-3 py-2 text-ink">{log.operation}</td>
                      <td className="max-w-[200px] truncate px-3 py-2 text-ink-secondary">
                        {log.provider} · {log.model}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-ink">
                        {log.category === "IMAGE"
                          ? `${log.imageCount} ảnh`
                          : `${(log.inputTokens + log.outputTokens).toLocaleString()}`}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-ink-secondary">
                        ${log.estimatedUsd.toFixed(4)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={
                            log.status === "OK"
                              ? "text-[var(--status-ok)]"
                              : "text-[var(--status-danger)]"
                          }
                        >
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
