"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api";
import type {
  HealthDetailsResponseDto,
  MaintenanceQueuesResponseDto,
} from "@/types/api";

interface QueueHealthBarProps {
  onRetried?: () => void | Promise<void>;
}

export function QueueHealthBar({ onRetried }: QueueHealthBarProps) {
  const [health, setHealth] = useState<HealthDetailsResponseDto | null>(null);
  const [queues, setQueues] = useState<MaintenanceQueuesResponseDto | null>(
    null,
  );
  const [retrying, setRetrying] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const [h, q] = await Promise.all([
        apiClient.getHealthDetails(),
        apiClient.getMaintenanceQueues(),
      ]);
      setHealth(h);
      setQueues(q);
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    const timer = setInterval(() => void loadStatus(), 8000);
    return () => clearInterval(timer);
  }, [loadStatus]);

  const scoringQueue = queues?.queues.find((q) => q.name === "story-scoring");
  const waiting = scoringQueue?.counts.waiting ?? 0;
  const active = scoringQueue?.counts.active ?? 0;
  const failed = scoringQueue?.counts.failed ?? 0;

  const handleRetryFailed = async () => {
    setRetrying(true);
    try {
      await apiClient.retryFailedQueueJobs("story-scoring");
      await loadStatus();
      await onRetried?.();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-semibold text-zinc-600 dark:text-zinc-300">
          Hệ thống:
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className={`h-2 w-2 rounded-full ${
              health?.checks.database.status === "up"
                ? "bg-emerald-500"
                : "bg-red-500"
            }`}
          />
          DB ({health?.checks.database.latencyMs ?? "-"}ms)
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className={`h-2 w-2 rounded-full ${
              health?.checks.redis.status === "up"
                ? "bg-emerald-500"
                : "bg-red-500"
            }`}
          />
          Redis
        </span>
        <span className="text-zinc-300 dark:text-zinc-700">|</span>
        <span className="text-zinc-600 dark:text-zinc-400">
          Queue chấm điểm AI:{" "}
          <strong className="text-zinc-900 dark:text-zinc-100">
            {waiting} chờ
          </strong>
          {" • "}
          <strong className="text-indigo-600 dark:text-indigo-400">
            {active} đang chạy
          </strong>
          {" • "}
          <strong
            className={
              failed > 0
                ? "text-red-600 dark:text-red-400"
                : "text-emerald-600 dark:text-emerald-400"
            }
          >
            {failed} lỗi
          </strong>
        </span>
      </div>

      <div className="flex items-center gap-2">
        {failed > 0 && (
          <button
            type="button"
            disabled={retrying}
            onClick={() => void handleRetryFailed()}
            className="rounded-md bg-amber-100 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-200 disabled:opacity-50 dark:bg-amber-900/40 dark:text-amber-300"
          >
            {retrying ? "Đang retry..." : `Retry ${failed} job lỗi`}
          </button>
        )}
        <button
          type="button"
          onClick={() => void loadStatus()}
          className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
        >
          Kiểm tra lại
        </button>
      </div>
    </div>
  );
}
