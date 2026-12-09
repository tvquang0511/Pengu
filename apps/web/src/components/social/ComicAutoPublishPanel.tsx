"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { penguReact } from "@/components/brand/pengu-bus";
import { useToast } from "@/components/ui/ToastProvider";
import {
  apiClient,
  type SocialAccountDto,
  type SocialPublishJobDto,
} from "@/lib/api";
import {
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";

interface ComicAutoPublishPanelProps {
  comicId: string;
  versionId: string;
  defaultCaption: string;
  totalPages: number;
}

export function ComicAutoPublishPanel({
  comicId,
  versionId,
  defaultCaption,
  totalPages,
}: ComicAutoPublishPanelProps) {
  const toast = useToast();
  const [accounts, setAccounts] = useState<SocialAccountDto[]>([]);
  const [jobs, setJobs] = useState<SocialPublishJobDto[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [caption, setCaption] = useState(defaultCaption);
  const [scheduleMode, setScheduleMode] = useState<"NOW" | "SCHEDULED">("NOW");
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  useEffect(() => {
    setCaption(defaultCaption);
  }, [defaultCaption]);

  const loadSocialState = useCallback(async () => {
    const [accList, jobList] = await Promise.all([
      apiClient.getSocialAccounts().catch(() => []),
      apiClient.getComicSocialPublishJobs(comicId).catch(() => []),
    ]);
    setAccounts(accList);
    setJobs(jobList);
  }, [comicId]);

  useEffect(() => {
    void loadSocialState();
  }, [loadSocialState]);

  const hasActiveJobs = useMemo(
    () =>
      jobs.some(
        (j) =>
          j.status === "PUBLISHING" ||
          (j.status === "SCHEDULED" && !j.remotePostId),
      ),
    [jobs],
  );

  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = setInterval(() => {
      void loadSocialState();
    }, 3500);
    return () => clearInterval(timer);
  }, [hasActiveJobs, loadSocialState]);

  function toggleAccount(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handlePublish() {
    if (selectedIds.size === 0) {
      toast.warning("Hãy chọn ít nhất 1 kênh Facebook hoặc Instagram.");
      return;
    }

    let scheduledIso: string | null = null;
    if (scheduleMode === "SCHEDULED") {
      if (!scheduledLocal) {
        toast.warning("Hãy chọn ngày giờ muốn hẹn đăng.");
        return;
      }
      const parsedDate = new Date(scheduledLocal);
      if (Number.isNaN(parsedDate.getTime())) {
        toast.warning("Thời gian hẹn đăng không hợp lệ.");
        return;
      }
      scheduledIso = parsedDate.toISOString();
    }

    setSubmitting(true);
    try {
      const res = await apiClient.createComicSocialPublishJobs(comicId, {
        versionId,
        accountIds: Array.from(selectedIds),
        caption: caption.trim() || defaultCaption,
        scheduledAt: scheduledIso,
      });
      toast.success(
        `Đã đẩy ${res.queuedCount} lệnh đăng tự động.`,
        scheduledIso
          ? "Facebook hỗ trợ hẹn giờ gốc trên Meta; Instagram chạy theo hàng đợi."
          : "Đang tải slide lên mạng xã hội...",
      );
      penguReact("SOCIAL_PUBLISHED");
      await loadSocialState();
    } catch (error) {
      toast.fromError(error, "Tạo lệnh đăng tự động thất bại");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetry(jobId: string) {
    setRetryingId(jobId);
    try {
      await apiClient.retrySocialPublishJob(jobId);
      toast.info("Đã xếp hàng chạy lại lệnh đăng.");
      await loadSocialState();
    } catch (error) {
      toast.fromError(error, "Không thể chạy lại lệnh đăng");
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <section className="sc-panel grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <EyebrowLabel index="AUTO-PUBLISH">
            ĐĂNG TỰ ĐỘNG ĐA KÊNH
          </EyebrowLabel>
          <h2 className="mt-1 text-[20px] font-bold tracking-[-0.04em] text-ink">
            Facebook Page &amp; Instagram Carousel
          </h2>
        </div>
        <Link href="/settings">
          <StudioButton variant="secondary" size="sm">
            Quản lý kênh MXH →
          </StudioButton>
        </Link>
      </div>

      {accounts.length === 0 ? (
        <div className="border border-hairline bg-canvas p-4 text-xs text-ink-secondary">
          Chưa có kênh Facebook/Instagram nào được kết nối. Vào{" "}
          <Link href="/settings" className="font-semibold text-vermilion underline">
            06 Hệ thống → Kênh mạng xã hội
          </Link>{" "}
          để kết nối Meta OAuth hoặc dán Page Access Token.
        </div>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {accounts.map((acc) => {
              const checked = selectedIds.has(acc.id);
              return (
                <label
                  key={acc.id}
                  className={`flex cursor-pointer items-center gap-3 border p-3 transition ${
                    checked
                      ? "border-vermilion bg-canvas"
                      : "border-hairline hover:bg-canvas/60"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAccount(acc.id)}
                    className="accent-[var(--accent)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-ink">
                      {acc.displayName}
                    </div>
                    <div className="font-mono text-[11px] text-ink-secondary">
                      {acc.platform} · ID {acc.externalAccountId}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>

          <label className="grid gap-1.5 text-xs text-ink-secondary">
            <span>Caption đăng lên MXH (có thể sửa trước khi đăng)</span>
            <textarea
              rows={4}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full border border-hairline bg-canvas p-3 text-sm text-ink outline-none focus:border-vermilion"
            />
          </label>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex border border-hairline">
              <button
                type="button"
                onClick={() => setScheduleMode("NOW")}
                className={`min-h-11 px-4 text-xs font-semibold transition ${
                  scheduleMode === "NOW"
                    ? "bg-ink text-canvas"
                    : "bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                Đăng ngay
              </button>
              <button
                type="button"
                onClick={() => setScheduleMode("SCHEDULED")}
                className={`min-h-11 border-l border-hairline px-4 text-xs font-semibold transition ${
                  scheduleMode === "SCHEDULED"
                    ? "bg-ink text-canvas"
                    : "bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                Hẹn giờ đăng
              </button>
            </div>

            {scheduleMode === "SCHEDULED" && (
              <label className="grid gap-1 text-xs text-ink-secondary">
                <span>Thời gian đăng (FB hẹn giờ gốc ≥ 10 phút)</span>
                <input
                  type="datetime-local"
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                  className="min-h-11 border border-hairline bg-canvas px-3 font-mono text-xs text-ink"
                />
              </label>
            )}

            <StudioButton
              disabled={submitting || selectedIds.size === 0 || totalPages === 0}
              onClick={() => void handlePublish()}
            >
              {submitting
                ? "Đang gửi lệnh..."
                : scheduleMode === "SCHEDULED"
                  ? `Hẹn giờ đăng (${selectedIds.size} kênh)`
                  : `Đăng ngay (${selectedIds.size} kênh)`}
            </StudioButton>
          </div>
        </>
      )}

      {jobs.length > 0 && (
        <div className="border-t border-hairline pt-4">
          <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-secondary">
            Lịch sử đăng bài ({jobs.length})
          </div>
          <div className="grid gap-2">
            {jobs.map((job) => {
              const tone =
                job.status === "PUBLISHED"
                  ? "ok"
                  : job.status === "FAILED"
                    ? "danger"
                    : job.status === "PUBLISHING"
                      ? "vermilion"
                      : "neutral";
              const isNativeFbSchedule = Boolean(
                job.metadata?.nativeScheduled && job.remotePostId,
              );

              return (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-2 border border-hairline bg-canvas px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={tone}>
                        {isNativeFbSchedule ? "FB SCHEDULED" : job.status}
                      </StatusPill>
                      <strong className="text-ink">
                        {job.socialAccount?.displayName ?? job.platform}
                      </strong>
                      <span className="font-mono text-ink-muted">
                        {job.scheduledAt
                          ? `Hẹn: ${new Date(job.scheduledAt).toLocaleString("vi-VN")}`
                          : new Date(job.createdAt).toLocaleString("vi-VN")}
                      </span>
                    </div>
                    {job.error && (
                      <p className="mt-1 text-[var(--status-danger)]">
                        {job.error}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {job.remoteUrl && (
                      <a
                        href={job.remoteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-xs text-vermilion hover:underline"
                      >
                        Xem bài ↗
                      </a>
                    )}
                    {job.status === "FAILED" && (
                      <StudioButton
                        variant="secondary"
                        size="sm"
                        disabled={retryingId === job.id}
                        onClick={() => void handleRetry(job.id)}
                      >
                        {retryingId === job.id ? "..." : "Thử lại"}
                      </StudioButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
