"use client";

import { useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import { request } from "@/shared/api/client";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface PurgeResponse {
  dryRun: boolean;
  matchedCount: number;
  protectedCount: number;
  deletedCount: number;
  sampleTitles: string[];
}

interface CollectorPurgeDrawerProps {
  open: boolean;
  availableSources: string[];
  onClose: () => void;
  onPurged: () => void | Promise<void>;
}

export function CollectorPurgeDrawer({
  open,
  availableSources,
  onClose,
  onPurged,
}: CollectorPurgeDrawerProps) {
  const toast = useToast();
  const [includeRejected, setIncludeRejected] = useState(true);
  const [enableLowScore, setEnableLowScore] = useState(true);
  const [maxScore, setMaxScore] = useState(50);
  const [enableOlder, setEnableOlder] = useState(false);
  const [olderThanDays, setOlderThanDays] = useState(14);
  const [enableShort, setEnableShort] = useState(false);
  const [sourceName, setSourceName] = useState("ALL");
  const [protectBookmarked, setProtectBookmarked] = useState(true);

  const [preview, setPreview] = useState<PurgeResponse | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const buildPayload = (dryRun: boolean) => ({
    dryRun,
    includeRejected,
    ...(enableLowScore ? { maxScore } : {}),
    ...(enableOlder ? { olderThanDays } : {}),
    ...(enableShort ? { maxChars: 300 } : {}),
    ...(sourceName !== "ALL" ? { sourceName } : {}),
    protectBookmarked,
  });

  const handleDryRun = async () => {
    setBusy(true);
    try {
      const res = await request<PurgeResponse>("/discovery/candidates/purge", {
        method: "POST",
        body: JSON.stringify(buildPayload(true)),
      });
      setPreview(res);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không xem trước được danh sách xóa.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExecutePurge = async () => {
    setBusy(true);
    try {
      const res = await request<PurgeResponse>("/discovery/candidates/purge", {
        method: "POST",
        body: JSON.stringify(buildPayload(false)),
      });
      toast.success(
        `Đã dọn sạch ${res.deletedCount} bài rác (giữ lại an toàn ${res.protectedCount} bài được bảo vệ).`,
      );
      setPreview(null);
      await onPurged();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Dọn dẹp hàng loạt thất bại.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-line-strong bg-canvas p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-hairline pb-4">
          <div>
            <EyebrowLabel index="CLEANUP">DỌN RÁC HỘP DUYỆT HÀNG LOẠT</EyebrowLabel>
            <h2 className="mt-1 text-xl font-bold text-ink">
              Dọn nhanh bài rác theo bộ lọc
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Hệ thống luôn xem trước số lượng (Dry-Run) trước khi xóa và tự
              động giữ lại các bài đã tạo trong Xưởng Truyện.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-hairline px-2.5 py-1 font-mono text-xs text-ink-secondary hover:text-ink"
          >
            Đóng
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
          <div className="space-y-3 border border-hairline bg-surface p-4 text-sm">
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={includeRejected}
                onChange={(e) => {
                  setIncludeRejected(e.target.checked);
                  setPreview(null);
                }}
                className="mt-1 accent-[var(--accent)]"
              />
              <div>
                <strong className="text-ink">Toàn bộ bài Đã loại (REJECTED)</strong>
                <p className="text-xs text-ink-secondary">
                  Xóa vĩnh viễn các bài bạn đã bấm Loại (X).
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={enableLowScore}
                onChange={(e) => {
                  setEnableLowScore(e.target.checked);
                  setPreview(null);
                }}
                className="mt-1 accent-[var(--accent)]"
              />
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-ink">Bài Chờ duyệt điểm thấp ≤</strong>
                  <select
                    value={maxScore}
                    onChange={(e) => {
                      setMaxScore(Number(e.target.value));
                      setPreview(null);
                    }}
                    className="sc-input py-0.5 font-mono text-xs"
                  >
                    <option value={35}>35 điểm</option>
                    <option value={50}>50 điểm</option>
                    <option value={65}>65 điểm</option>
                  </select>
                </div>
                <p className="text-xs text-ink-secondary">
                  Lọc bỏ các bài tin tức, quảng cáo không phù hợp làm truyện.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={enableOlder}
                onChange={(e) => {
                  setEnableOlder(e.target.checked);
                  setPreview(null);
                }}
                className="mt-1 accent-[var(--accent)]"
              />
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-ink">Bài Chờ duyệt cũ hơn</strong>
                  <select
                    value={olderThanDays}
                    onChange={(e) => {
                      setOlderThanDays(Number(e.target.value));
                      setPreview(null);
                    }}
                    className="sc-input py-0.5 font-mono text-xs"
                  >
                    <option value={7}>7 ngày</option>
                    <option value={14}>14 ngày</option>
                    <option value={30}>30 ngày</option>
                  </select>
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={enableShort}
                onChange={(e) => {
                  setEnableShort(e.target.checked);
                  setPreview(null);
                }}
                className="mt-1 accent-[var(--accent)]"
              />
              <div>
                <strong className="text-ink">Bài quá ngắn (&lt; 300 ký tự)</strong>
                <p className="text-xs text-ink-secondary">
                  Các bài RSS bị cụt nội dung chỉ có tiêu đề hoặc sapo ngắn.
                </p>
              </div>
            </label>

            <div className="border-t border-hairline pt-3">
              <label className="block font-mono text-[11px] uppercase text-ink-secondary">
                Giới hạn theo nguồn (tùy chọn)
              </label>
              <select
                value={sourceName}
                onChange={(e) => {
                  setSourceName(e.target.value);
                  setPreview(null);
                }}
                className="sc-input mt-1 w-full text-xs"
              >
                <option value="ALL">Áp dụng cho mọi nguồn</option>
                {availableSources.map((src) => (
                  <option key={src} value={src}>
                    Chỉ nguồn: {src}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 border-t border-hairline pt-3 text-xs text-ink">
              <input
                type="checkbox"
                checked={protectBookmarked}
                onChange={(e) => {
                  setProtectBookmarked(e.target.checked);
                  setPreview(null);
                }}
                className="accent-[var(--accent)]"
              />
              <span>Tự động bảo vệ không xóa bài đã Lưu (Bookmark)</span>
            </label>
          </div>

          {preview && (
            <div className="border border-vermilion bg-vermilion/5 p-4 text-sm">
              <div className="font-mono text-xs font-semibold uppercase text-vermilion">
                KẾT QUẢ XEM TRƯỚC (DRY-RUN)
              </div>
              <div className="mt-2 grid grid-cols-2 gap-3 font-mono">
                <div className="border border-hairline bg-canvas p-2.5">
                  <span className="block text-[10px] text-ink-muted">
                    SẼ XÓA VĨNH VIỄN
                  </span>
                  <strong className="text-xl text-vermilion">
                    {preview.matchedCount} bài
                  </strong>
                </div>
                <div className="border border-hairline bg-canvas p-2.5">
                  <span className="block text-[10px] text-ink-muted">
                    ĐƯỢC BẢO VỆ GIỮ LẠI
                  </span>
                  <strong className="text-xl text-ink">
                    {preview.protectedCount} bài
                  </strong>
                </div>
              </div>
              {preview.sampleTitles.length > 0 && (
                <div className="mt-3">
                  <span className="block font-mono text-[10px] uppercase text-ink-muted">
                    Ví dụ các bài sẽ bị xóa:
                  </span>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ink-secondary">
                    {preview.sampleTitles.map((t, i) => (
                      <li key={i} className="line-clamp-1">
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-4">
          <StudioButton variant="secondary" disabled={busy} onClick={onClose}>
            Hủy
          </StudioButton>
          <StudioButton
            variant="secondary"
            disabled={busy}
            onClick={() => void handleDryRun()}
          >
            {busy ? "Đang quét..." : "Xem trước (Dry-Run)"}
          </StudioButton>
          {preview && preview.matchedCount > 0 && (
            <StudioButton
              variant="primary"
              disabled={busy}
              onClick={() => void handleExecutePurge()}
            >
              Xác nhận xóa {preview.matchedCount} bài
            </StudioButton>
          )}
        </div>
      </div>
    </div>
  );
}
