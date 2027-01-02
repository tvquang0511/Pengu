"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { useToast } from "@/providers/ToastProvider";
import {
  apiClient,
  type SocialAccountDto,
  type SocialChannelGroupDto,
  type SocialPlatformDto,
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
  const [groups, setGroups] = useState<SocialChannelGroupDto[]>([]);
  const [jobs, setJobs] = useState<SocialPublishJobDto[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);

  const [caption, setCaption] = useState(defaultCaption);
  const [captionsByPlatform, setCaptionsByPlatform] = useState<
    Partial<Record<SocialPlatformDto, string>>
  >({});
  const [activeCaptionTab, setActiveCaptionTab] = useState<
    "DEFAULT" | SocialPlatformDto
  >("DEFAULT");

  const [scheduleMode, setScheduleMode] = useState<
    "NOW" | "SCHEDULED" | "PREFERRED_SLOT"
  >("NOW");
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [staggerMinutes, setStaggerMinutes] = useState(0);
  const [overflowStrategy, setOverflowStrategy] = useState<
    "SPLIT_PARTS" | "TRUNCATE"
  >("SPLIT_PARTS");

  const [submitting, setSubmitting] = useState(false);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);

  useEffect(() => {
    setCaption(defaultCaption);
  }, [defaultCaption]);

  const loadSocialState = useCallback(async () => {
    const [accList, groupList, jobList] = await Promise.all([
      apiClient.getSocialAccounts().catch(() => []),
      apiClient.getSocialGroups().catch(() => []),
      apiClient.getComicSocialPublishJobs(comicId).catch(() => []),
    ]);
    setAccounts(accList);
    setGroups(groupList);
    setJobs(jobList);
  }, [comicId]);

  useEffect(() => {
    void loadSocialState();
  }, [loadSocialState]);

  const hasActiveJobs = useMemo(
    () =>
      jobs.some((j) => j.status === "PUBLISHING" || j.status === "QUEUED"),
    [jobs],
  );

  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = setInterval(() => {
      void loadSocialState();
    }, 3500);
    return () => clearInterval(timer);
  }, [hasActiveJobs, loadSocialState]);

  const selectedPlatforms = useMemo(() => {
    const set = new Set<SocialPlatformDto>();
    for (const acc of accounts) {
      if (selectedIds.has(acc.id)) set.add(acc.platform);
    }
    return Array.from(set);
  }, [accounts, selectedIds]);

  const hasInstagramOverflow =
    totalPages > 10 && selectedPlatforms.includes("INSTAGRAM");

  function toggleAccount(id: string) {
    setActiveGroupId(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleSelectGroup(group: SocialChannelGroupDto) {
    if (activeGroupId === group.id) {
      setActiveGroupId(null);
      setSelectedIds(new Set());
      setStaggerMinutes(0);
      return;
    }
    const memberIds = (group.accounts ?? []).map((a) => a.id);
    setActiveGroupId(group.id);
    setSelectedIds(new Set(memberIds));
    setStaggerMinutes(group.staggerMinutes ?? 0);
  }

  async function handlePublish() {
    if (selectedIds.size === 0) {
      toast.warning("Hãy chọn ít nhất 1 kênh hoặc 1 Nhóm kênh.");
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

    const cleanedPlatformCaptions: Partial<Record<SocialPlatformDto, string>> =
      {};
    for (const [k, v] of Object.entries(captionsByPlatform)) {
      if (v && v.trim()) {
        cleanedPlatformCaptions[k as SocialPlatformDto] = v.trim();
      }
    }

    setSubmitting(true);
    try {
      const res = await apiClient.createComicSocialPublishJobs(comicId, {
        versionId,
        accountIds: Array.from(selectedIds),
        caption: caption.trim() || defaultCaption,
        ...(Object.keys(cleanedPlatformCaptions).length > 0
          ? { captionsByPlatform: cleanedPlatformCaptions }
          : {}),
        scheduledAt: scheduledIso,
        staggerMinutes: staggerMinutes > 0 ? staggerMinutes : undefined,
        useNextPreferredSlot: scheduleMode === "PREFERRED_SLOT",
        overflowStrategy,
      });
      toast.success(
        `Đã tạo ${res.queuedCount} lệnh xuất bản đa kênh.`,
        scheduleMode === "PREFERRED_SLOT"
          ? "Đã tự động phân bổ vào khung giờ vàng tiếp theo của từng kênh."
          : scheduleMode === "SCHEDULED"
            ? "Đã lưu lịch bền vững trong Database — có thể đổi giờ hoặc hủy bất cứ lúc nào."
            : "Đang xuất bản slide lên các kênh đã chọn...",
      );
      penguReact("SOCIAL_PUBLISHED");
      await loadSocialState();
    } catch (error) {
      toast.fromError(error, "Tạo lệnh đăng tự động thất bại");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelJob(jobId: string) {
    setBusyJobId(jobId);
    try {
      await apiClient.updateSocialPublishJob(jobId, { status: "CANCELLED" });
      toast.success("Đã hủy lịch đăng.");
      await loadSocialState();
    } catch (error) {
      toast.fromError(error, "Không thể hủy lịch đăng");
    } finally {
      setBusyJobId(null);
    }
  }

  async function handleRetry(jobId: string) {
    setBusyJobId(jobId);
    try {
      await apiClient.retrySocialPublishJob(jobId);
      toast.info("Đã xếp hàng chạy lại lệnh đăng.");
      await loadSocialState();
    } catch (error) {
      toast.fromError(error, "Không thể chạy lại lệnh đăng");
    } finally {
      setBusyJobId(null);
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
            Facebook · Instagram · Telegram · Webhook · TikTok
          </h2>
        </div>
        <Link href="/settings?tab=social">
          <StudioButton variant="secondary" size="sm">
            Quản lý kênh &amp; Lịch đăng →
          </StudioButton>
        </Link>
      </div>

      {accounts.length === 0 ? (
        <div className="border border-hairline bg-canvas p-4 text-xs text-ink-secondary">
          Chưa có kênh xuất bản nào được kết nối. Vào{" "}
          <Link
            href="/settings?tab=social"
            className="font-semibold text-vermilion underline"
          >
            06 Hệ thống → Kênh Xuất bản
          </Link>{" "}
          để thêm Telegram Channel, Webhook, Facebook Page hoặc Instagram.
        </div>
      ) : (
        <>
          {/* Quick Group Selector */}
          {groups.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                Chọn nhanh theo Nhóm kênh
              </div>
              <div className="flex flex-wrap gap-2">
                {groups.map((g) => {
                  const active = activeGroupId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => handleSelectGroup(g)}
                      className={`border px-3 py-1.5 text-xs transition ${
                        active
                          ? "border-vermilion bg-ink text-canvas"
                          : "border-hairline bg-canvas text-ink hover:border-ink"
                      }`}
                    >
                      {g.name} ({g.accounts?.length ?? 0})
                      {g.staggerMinutes > 0 ? ` · +${g.staggerMinutes}p` : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Individual Channels */}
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
                      {acc.label || acc.displayName}
                    </div>
                    <div className="font-mono text-[11px] text-ink-secondary">
                      {acc.platform} · {acc.postsToday ?? 0}/
                      {acc.maxPostsPerDay ?? 5} hôm nay
                      {(acc.preferredSlots?.length ?? 0) > 0
                        ? ` · ${acc.preferredSlots![0]}`
                        : ""}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>

          {/* Instagram >10 slides warning */}
          {hasInstagramOverflow && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-vermilion bg-canvas p-3 text-xs">
              <div className="text-ink">
                <strong>Lưu ý Instagram ({totalPages} slide):</strong> Instagram
                giới hạn tối đa 10 ảnh/carousel.
              </div>
              <div className="flex border border-hairline">
                <button
                  type="button"
                  onClick={() => setOverflowStrategy("SPLIT_PARTS")}
                  className={`px-3 py-1.5 text-xs ${
                    overflowStrategy === "SPLIT_PARTS"
                      ? "bg-ink text-canvas"
                      : "bg-surface text-ink-secondary"
                  }`}
                >
                  Tự tách Phần 1 &amp; 2
                </button>
                <button
                  type="button"
                  onClick={() => setOverflowStrategy("TRUNCATE")}
                  className={`border-l border-hairline px-3 py-1.5 text-xs ${
                    overflowStrategy === "TRUNCATE"
                      ? "bg-ink text-canvas"
                      : "bg-surface text-ink-secondary"
                  }`}
                >
                  Chỉ lấy 10 slide đầu
                </button>
              </div>
            </div>
          )}

          {/* Per-Platform Caption Tabs */}
          <div className="grid gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-ink-secondary">
                Caption xuất bản (chữ ký &amp; hashtag riêng từng kênh sẽ tự nối thêm)
              </span>
              {selectedPlatforms.length > 1 && (
                <div className="flex border border-hairline">
                  <button
                    type="button"
                    onClick={() => setActiveCaptionTab("DEFAULT")}
                    className={`px-2.5 py-1 font-mono text-[10px] ${
                      activeCaptionTab === "DEFAULT"
                        ? "bg-ink text-canvas"
                        : "bg-canvas text-ink-secondary"
                    }`}
                  >
                    CHUNG
                  </button>
                  {selectedPlatforms.map((plat) => (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => setActiveCaptionTab(plat)}
                      className={`border-l border-hairline px-2.5 py-1 font-mono text-[10px] ${
                        activeCaptionTab === plat
                          ? "bg-ink text-canvas"
                          : "bg-canvas text-ink-secondary"
                      }`}
                    >
                      {plat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activeCaptionTab === "DEFAULT" ? (
              <textarea
                rows={4}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full border border-hairline bg-canvas p-3 text-sm text-ink outline-none focus:border-vermilion"
              />
            ) : (
              <textarea
                rows={4}
                value={captionsByPlatform[activeCaptionTab] ?? ""}
                onChange={(e) =>
                  setCaptionsByPlatform((prev) => ({
                    ...prev,
                    [activeCaptionTab]: e.target.value,
                  }))
                }
                placeholder={`Để trống để dùng caption CHUNG cho ${activeCaptionTab}...`}
                className="w-full border border-hairline bg-canvas p-3 text-sm text-ink outline-none focus:border-vermilion"
              />
            )}
          </div>

          {/* Scheduling Controls */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex border border-hairline">
              <button
                type="button"
                onClick={() => setScheduleMode("NOW")}
                className={`min-h-10 px-3.5 text-xs font-semibold transition ${
                  scheduleMode === "NOW"
                    ? "bg-ink text-canvas"
                    : "bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                Đăng ngay
              </button>
              <button
                type="button"
                onClick={() => setScheduleMode("PREFERRED_SLOT")}
                className={`min-h-10 border-l border-hairline px-3.5 text-xs font-semibold transition ${
                  scheduleMode === "PREFERRED_SLOT"
                    ? "bg-ink text-canvas"
                    : "bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                Khung giờ vàng
              </button>
              <button
                type="button"
                onClick={() => setScheduleMode("SCHEDULED")}
                className={`min-h-10 border-l border-hairline px-3.5 text-xs font-semibold transition ${
                  scheduleMode === "SCHEDULED"
                    ? "bg-ink text-canvas"
                    : "bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                Chọn giờ cụ thể
              </button>
            </div>

            {scheduleMode === "SCHEDULED" && (
              <label className="grid gap-1 text-xs text-ink-secondary">
                <span>Thời gian đăng</span>
                <input
                  type="datetime-local"
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                  className="min-h-10 border border-hairline bg-canvas px-3 font-mono text-xs text-ink"
                />
              </label>
            )}

            {selectedIds.size > 1 && scheduleMode !== "PREFERRED_SLOT" && (
              <label className="grid gap-1 text-xs text-ink-secondary">
                <span>Đăng lệch giờ</span>
                <select
                  value={staggerMinutes}
                  onChange={(e) => setStaggerMinutes(Number(e.target.value))}
                  className="min-h-10 border border-hairline bg-canvas px-3 font-mono text-xs text-ink"
                >
                  <option value={0}>Cùng lúc (0p)</option>
                  <option value={15}>Lệch +15 phút</option>
                  <option value={30}>Lệch +30 phút</option>
                  <option value={60}>Lệch +60 phút</option>
                </select>
              </label>
            )}

            <StudioButton
              disabled={
                submitting || selectedIds.size === 0 || totalPages === 0
              }
              onClick={() => void handlePublish()}
            >
              {submitting
                ? "Đang gửi lệnh..."
                : scheduleMode === "PREFERRED_SLOT"
                  ? `Xếp khung giờ vàng (${selectedIds.size} kênh)`
                  : scheduleMode === "SCHEDULED"
                    ? `Hẹn giờ đăng (${selectedIds.size} kênh)`
                    : `Đăng ngay (${selectedIds.size} kênh)`}
            </StudioButton>
          </div>
        </>
      )}

      {/* Job History */}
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
                    : job.status === "PUBLISHING" || job.status === "QUEUED"
                      ? "vermilion"
                      : "neutral";

              return (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-2 border border-hairline bg-canvas px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={tone}>{job.status}</StatusPill>
                      <span className="border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                        {job.platform}
                      </span>
                      <strong className="text-ink">
                        {job.socialAccount?.label ||
                          job.socialAccount?.displayName ||
                          job.platform}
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
                    {job.status === "SCHEDULED" && (
                      <StudioButton
                        variant="secondary"
                        size="sm"
                        disabled={busyJobId === job.id}
                        onClick={() => void handleCancelJob(job.id)}
                      >
                        Hủy lịch
                      </StudioButton>
                    )}
                    {job.status === "FAILED" && (
                      <StudioButton
                        variant="secondary"
                        size="sm"
                        disabled={busyJobId === job.id}
                        onClick={() => void handleRetry(job.id)}
                      >
                        {busyJobId === job.id ? "..." : "Thử lại"}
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
