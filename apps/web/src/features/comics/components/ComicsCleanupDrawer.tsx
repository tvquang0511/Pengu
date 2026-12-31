"use client";

import { useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import { request } from "@/shared/api/client";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface ComicsBulkDeleteResponse {
  dryRun: boolean;
  matchedCount: number;
  protectedCount: number;
  deletedCount: number;
  freedAssetsCount: number;
  freedBytes: number;
  sampleTitles: string[];
}

interface ComicsCleanupDrawerProps {
  open: boolean;
  onClose: () => void;
  onCleaned: () => void | Promise<void>;
}

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ComicsCleanupDrawer({
  open,
  onClose,
  onCleaned,
}: ComicsCleanupDrawerProps) {
  const toast = useToast();
  const [includeFailed, setIncludeFailed] = useState(true);
  const [enableNoImages, setEnableNoImages] = useState(true);
  const [noImgDays, setNoImgDays] = useState(0);
  const [enableOldDraft, setEnableOldDraft] = useState(false);
  const [oldDraftDays, setOldDraftDays] = useState(14);
  const [preview, setPreview] = useState<ComicsBulkDeleteResponse | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const buildPayload = (dryRun: boolean) => ({
    dryRun,
    includeFailed,
    ...(enableNoImages ? { draftNoImagesOlderThanDays: noImgDays } : {}),
    ...(enableOldDraft ? { draftOlderThanDays: oldDraftDays } : {}),
  });

  const handleDryRun = async () => {
    setBusy(true);
    try {
      const res = await request<ComicsBulkDeleteResponse>(
        "/comics/bulk-delete",
        {
          method: "POST",
          body: JSON.stringify(buildPayload(true)),
        },
      );
      setPreview(res);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể xem trước danh sách dọn.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExecute = async () => {
    setBusy(true);
    try {
      const res = await request<ComicsBulkDeleteResponse>(
        "/comics/bulk-delete",
        {
          method: "POST",
          body: JSON.stringify(buildPayload(false)),
        },
      );
      toast.success(
        `Đã xóa ${res.deletedCount} bộ truyện · Giải phóng ${res.freedAssetsCount} ảnh (${formatMb(res.freedBytes)}).`,
      );
      setPreview(null);
      await onCleaned();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Dọn dẹp Xưởng Truyện thất bại.",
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
            <EyebrowLabel index="STORAGE CLEANUP">
              DỌN DẸP XƯỞNG TRUYỆN &amp; ẢNH STORAGE
            </EyebrowLabel>
            <h2 className="mt-1 text-xl font-bold text-ink">
              Dọn nhanh bản nháp &amp; bộ truyện lỗi
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Xóa đồng bộ bản ghi DB và toàn bộ ảnh PNG trên Storage. Tự động
              bảo vệ các bộ đang có lịch hẹn đăng MXH (SCHEDULED).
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
                checked={includeFailed}
                onChange={(e) => {
                  setIncludeFailed(e.target.checked);
                  setPreview(null);
                }}
                className="mt-1 accent-[var(--accent)]"
              />
              <div>
                <strong className="text-ink">Các bộ bị lỗi (FAILED)</strong>
                <p className="text-xs text-ink-secondary">
                  Dọn các bộ sinh kịch bản hoặc vẽ tranh thất bại.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={enableNoImages}
                onChange={(e) => {
                  setEnableNoImages(e.target.checked);
                  setPreview(null);
                }}
                className="mt-1 accent-[var(--accent)]"
              />
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-ink">
                    Bản nháp (DRAFT) chưa có ảnh nào · cũ ≥
                  </strong>
                  <select
                    value={noImgDays}
                    onChange={(e) => {
                      setNoImgDays(Number(e.target.value));
                      setPreview(null);
                    }}
                    className="sc-input py-0.5 font-mono text-xs"
                  >
                    <option value={0}>0 ngày (tất cả)</option>
                    <option value={3}>3 ngày</option>
                    <option value={7}>7 ngày</option>
                  </select>
                </div>
                <p className="text-xs text-ink-secondary">
                  Các bộ tạo thử kịch bản rồi bỏ dở chưa vẽ ảnh.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={enableOldDraft}
                onChange={(e) => {
                  setEnableOldDraft(e.target.checked);
                  setPreview(null);
                }}
                className="mt-1 accent-[var(--accent)]"
              />
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-ink">
                    Mọi bản nháp (DRAFT) cũ ≥
                  </strong>
                  <select
                    value={oldDraftDays}
                    onChange={(e) => {
                      setOldDraftDays(Number(e.target.value));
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
          </div>

          {preview && (
            <div className="border border-vermilion bg-vermilion/5 p-4 text-sm">
              <div className="font-mono text-xs font-semibold uppercase text-vermilion">
                KẾT QUẢ XEM TRƯỚC (DRY-RUN)
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 font-mono">
                <div className="border border-hairline bg-canvas p-2.5">
                  <span className="block text-[10px] text-ink-muted">SẼ XÓA</span>
                  <strong className="text-lg text-vermilion">
                    {preview.matchedCount} bộ
                  </strong>
                </div>
                <div className="border border-hairline bg-canvas p-2.5">
                  <span className="block text-[10px] text-ink-muted">BẢO VỆ</span>
                  <strong className="text-lg text-ink">
                    {preview.protectedCount} bộ
                  </strong>
                </div>
                <div className="border border-hairline bg-canvas p-2.5">
                  <span className="block text-[10px] text-ink-muted">STORAGE</span>
                  <strong className="text-lg text-[var(--status-ok)]">
                    {formatMb(preview.freedBytes)}
                  </strong>
                  <span className="block text-[10px] text-ink-muted">
                    {preview.freedAssetsCount} ảnh
                  </span>
                </div>
              </div>
              {preview.sampleTitles.length > 0 && (
                <ul className="mt-3 list-disc space-y-0.5 pl-4 text-xs text-ink-secondary">
                  {preview.sampleTitles.map((t, i) => (
                    <li key={i} className="line-clamp-1">
                      {t}
                    </li>
                  ))}
                </ul>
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
              onClick={() => void handleExecute()}
            >
              Xóa {preview.matchedCount} bộ &amp; dọn ảnh
            </StudioButton>
          )}
        </div>
      </div>
    </div>
  );
}
