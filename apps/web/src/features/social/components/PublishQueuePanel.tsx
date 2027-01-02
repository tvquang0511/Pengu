"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import {
  apiClient,
  type SocialPlatformDto,
  type SocialPublishJobDto,
} from "@/lib/api";
import {
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";

const STATUS_OPTIONS = [
  { value: "ALL", label: "Tất cả" },
  { value: "SCHEDULED", label: "Đang hẹn giờ" },
  { value: "QUEUED", label: "Chờ xử lý" },
  { value: "PUBLISHING", label: "Đang đăng" },
  { value: "PUBLISHED", label: "Đã đăng" },
  { value: "FAILED", label: "Lỗi" },
  { value: "CANCELLED", label: "Đã hủy" },
] as const;

const PLATFORM_OPTIONS: Array<{ value: "" | SocialPlatformDto; label: string }> = [
  { value: "", label: "Mọi nền tảng" },
  { value: "FACEBOOK", label: "FACEBOOK" },
  { value: "INSTAGRAM", label: "INSTAGRAM" },
  { value: "TELEGRAM", label: "TELEGRAM" },
  { value: "WEBHOOK", label: "WEBHOOK" },
  { value: "TIKTOK", label: "TIKTOK" },
];

export function PublishQueuePanel() {
  const toast = useToast();
  const [jobs, setJobs] = useState<SocialPublishJobDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [platformFilter, setPlatformFilter] = useState<"" | SocialPlatformDto>("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [editScheduledLocal, setEditScheduledLocal] = useState("");

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiClient.getAllSocialPublishJobs({
        status: statusFilter === "ALL" ? undefined : statusFilter,
        platform: platformFilter || undefined,
        limit: 60,
      });
      setJobs(list);
    } catch (error) {
      toast.fromError(error, "Không tải được bảng lịch xuất bản");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, platformFilter, toast]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  async function handleCancel(job: SocialPublishJobDto) {
    if (!window.confirm("Hủy lịch đăng bài này?")) return;
    setBusyId(job.id);
    try {
      await apiClient.updateSocialPublishJob(job.id, { status: "CANCELLED" });
      toast.success("Đã hủy lịch đăng.");
      await loadJobs();
    } catch (error) {
      toast.fromError(error, "Không thể hủy lịch đăng");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveReschedule(jobId: string) {
    if (!editScheduledLocal) return;
    const d = new Date(editScheduledLocal);
    if (Number.isNaN(d.getTime())) {
      toast.warning("Thời gian không hợp lệ.");
      return;
    }
    setBusyId(jobId);
    try {
      await apiClient.updateSocialPublishJob(jobId, {
        scheduledAt: d.toISOString(),
      });
      toast.success("Đã cập nhật giờ hẹn đăng.");
      setEditingJobId(null);
      await loadJobs();
    } catch (error) {
      toast.fromError(error, "Không thể đổi giờ hẹn đăng");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRetry(jobId: string) {
    setBusyId(jobId);
    try {
      await apiClient.retrySocialPublishJob(jobId);
      toast.info("Đã xếp hàng chạy lại.");
      await loadJobs();
    } catch (error) {
      toast.fromError(error, "Không thể chạy lại lệnh đăng");
    } finally {
      setBusyId(null);
    }
  }

  function toLocalInputValue(iso: string | null | undefined): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  return (
    <section className="sc-panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <EyebrowLabel index="PUBLISH QUEUE">
            BẢNG LỊCH &amp; NHẬT KÝ XUẤT BẢN TẬP TRUNG
          </EyebrowLabel>
          <h2 className="mt-1 text-[20px] font-bold tracking-[-0.04em] text-ink">
            Lịch đăng đa kênh ({jobs.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-9 border border-hairline bg-canvas px-3 font-mono text-xs text-ink"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={platformFilter}
            onChange={(e) =>
              setPlatformFilter(e.target.value as "" | SocialPlatformDto)
            }
            className="min-h-9 border border-hairline bg-canvas px-3 font-mono text-xs text-ink"
          >
            {PLATFORM_OPTIONS.map((opt) => (
              <option key={opt.value || "ALL"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <StudioButton
            variant="secondary"
            size="sm"
            onClick={() => void loadJobs()}
          >
            Làm mới
          </StudioButton>
        </div>
      </div>

      {loading ? (
        <div className="mt-4 border border-hairline bg-canvas p-6 text-center font-mono text-xs text-ink-secondary">
          Đang tải lịch xuất bản...
        </div>
      ) : jobs.length === 0 ? (
        <div className="mt-4 border border-hairline bg-canvas p-6 text-center text-xs text-ink-secondary">
          Chưa có lệnh xuất bản nào khớp bộ lọc.
        </div>
      ) : (
        <div className="mt-4 divide-y divide-hairline border border-hairline bg-canvas">
          {jobs.map((job) => {
            const tone =
              job.status === "PUBLISHED"
                ? "ok"
                : job.status === "FAILED"
                  ? "danger"
                  : job.status === "PUBLISHING" || job.status === "QUEUED"
                    ? "vermilion"
                    : "neutral";
            const isEditable =
              job.status === "SCHEDULED" || job.status === "QUEUED";

            return (
              <div
                key={job.id}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={tone}>{job.status}</StatusPill>
                    <span className="border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                      {job.platform}
                    </span>
                    <strong className="text-ink">
                      {job.socialAccount?.label ||
                        job.socialAccount?.displayName ||
                        job.socialAccountId}
                    </strong>
                    {job.comic && (
                      <Link
                        href={`/comics/${job.comic.id}/publish`}
                        className="truncate text-ink-secondary underline-offset-2 hover:text-vermilion hover:underline"
                      >
                        {job.comic.title}
                      </Link>
                    )}
                  </div>

                  <p className="line-clamp-1 text-ink-secondary">
                    {job.caption}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-ink-muted">
                    <span>
                      {job.scheduledAt
                        ? `Hẹn: ${new Date(job.scheduledAt).toLocaleString("vi-VN")}`
                        : `Tạo: ${new Date(job.createdAt).toLocaleString("vi-VN")}`}
                    </span>
                    {job.publishedAt && (
                      <span>
                        Đăng lúc:{" "}
                        {new Date(job.publishedAt).toLocaleString("vi-VN")}
                      </span>
                    )}
                    {typeof job.retryCount === "number" && job.retryCount > 0 && (
                      <span>Thử lại: {job.retryCount}</span>
                    )}
                  </div>

                  {job.error && (
                    <p className="font-mono text-[11px] text-[var(--status-danger)]">
                      {job.error}
                    </p>
                  )}

                  {editingJobId === job.id && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        type="datetime-local"
                        value={editScheduledLocal}
                        onChange={(e) => setEditScheduledLocal(e.target.value)}
                        className="min-h-9 border border-hairline bg-surface px-2.5 font-mono text-xs text-ink"
                      />
                      <StudioButton
                        size="sm"
                        disabled={busyId === job.id}
                        onClick={() => void handleSaveReschedule(job.id)}
                      >
                        Lưu giờ mới
                      </StudioButton>
                      <StudioButton
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditingJobId(null)}
                      >
                        Đóng
                      </StudioButton>
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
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
                  {isEditable && (
                    <>
                      <StudioButton
                        variant="secondary"
                        size="sm"
                        disabled={busyId === job.id}
                        onClick={() => {
                          setEditingJobId(job.id);
                          setEditScheduledLocal(
                            toLocalInputValue(job.scheduledAt),
                          );
                        }}
                      >
                        Đổi giờ
                      </StudioButton>
                      <StudioButton
                        variant="secondary"
                        size="sm"
                        disabled={busyId === job.id}
                        onClick={() => void handleCancel(job)}
                      >
                        Hủy lịch
                      </StudioButton>
                    </>
                  )}
                  {job.status === "FAILED" && (
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      disabled={busyId === job.id}
                      onClick={() => void handleRetry(job.id)}
                    >
                      {busyId === job.id ? "..." : "Thử lại"}
                    </StudioButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
