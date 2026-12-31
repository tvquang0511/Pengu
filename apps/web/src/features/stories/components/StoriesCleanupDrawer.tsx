"use client";

import { useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import { request } from "@/shared/api/client";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface StoriesPurgeResponse {
  dryRun: boolean;
  matchedCount: number;
  affectedCount: number;
  protectedCount: number;
  freedAssetsCount: number;
  freedBytes: number;
  sampleTitles: string[];
}

interface StoriesCleanupDrawerProps {
  open: boolean;
  onClose: () => void;
  onCleaned: () => void | Promise<void>;
}

export function StoriesCleanupDrawer({
  open,
  onClose,
  onCleaned,
}: StoriesCleanupDrawerProps) {
  const toast = useToast();
  const [includeArchived, setIncludeArchived] = useState(true);
  const [draftNoComics, setDraftNoComics] = useState(true);
  const [enableOlder, setEnableOlder] = useState(false);
  const [olderDays, setOlderDays] = useState(14);
  const [cascadeComics, setCascadeComics] = useState(false);
  const [preview, setPreview] = useState<StoriesPurgeResponse | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const buildPayload = (dryRun: boolean) => ({
    dryRun,
    includeArchived,
    draftNoComics,
    ...(enableOlder ? { olderThanDaysNoComics: olderDays } : {}),
    cascadeComics,
  });

  const handleDryRun = async () => {
    setBusy(true);
    try {
      const res = await request<StoriesPurgeResponse>("/stories/purge", {
        method: "POST",
        body: JSON.stringify(buildPayload(true)),
      });
      setPreview(res);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không xem trước được Kho truyện.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExecute = async () => {
    setBusy(true);
    try {
      const res = await request<StoriesPurgeResponse>("/stories/purge", {
        method: "POST",
        body: JSON.stringify(buildPayload(false)),
      });
      toast.success(
        `Đã xóa ${res.affectedCount} truyện trong Kho.${
          res.protectedCount > 0
            ? ` Giữ lại ${res.protectedCount} truyện đang có Xưởng.`
            : ""
        }${res.freedAssetsCount > 0 ? ` Dọn ${res.freedAssetsCount} ảnh.` : ""}`,
      );
      setPreview(null);
      await onCleaned();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Dọn dẹp Kho truyện thất bại.",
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
            <EyebrowLabel index="STORIES CLEANUP">
              DỌN DẸP KHO TRUYỆN HÀNG LOẠT
            </EyebrowLabel>
            <h2 className="mt-1 text-xl font-bold text-ink">
              Dọn nhanh truyện nháp &amp; lưu trữ
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Mặc định tự động bảo vệ các truyện đã đưa vào 04 Xưởng Truyện.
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
                checked={includeArchived}
                onChange={(e) => {
                  setIncludeArchived(e.target.checked);
                  setPreview(null);
                }}
                className="mt-1 accent-[var(--accent)]"
              />
              <div>
                <strong className="text-ink">
                  Toàn bộ truyện Đã lưu trữ (ARCHIVED)
                </strong>
                <p className="text-xs text-ink-secondary">
                  Xóa vĩnh viễn các truyện bạn đã chuyển sang Lưu trữ.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={draftNoComics}
                onChange={(e) => {
                  setDraftNoComics(e.target.checked);
                  setPreview(null);
                }}
                className="mt-1 accent-[var(--accent)]"
              />
              <div>
                <strong className="text-ink">
                  Bản nháp (DRAFT) chưa đưa vào Xưởng Truyện
                </strong>
                <p className="text-xs text-ink-secondary">
                  Các bản thảo nháp chưa từng tạo bộ truyện nào.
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
                  <strong className="text-ink">
                    Truyện chưa vào Xưởng cũ hơn
                  </strong>
                  <select
                    value={olderDays}
                    onChange={(e) => {
                      setOlderDays(Number(e.target.value));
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

            <label className="flex items-center gap-2 border-t border-hairline pt-3 text-xs text-ink">
              <input
                type="checkbox"
                checked={cascadeComics}
                onChange={(e) => {
                  setCascadeComics(e.target.checked);
                  setPreview(null);
                }}
                className="accent-[var(--accent)]"
              />
              <span>
                Cho phép xóa kèm bộ truyện &amp; ảnh trong Xưởng Truyện (vẫn bảo
                vệ bài đang hẹn đăng)
              </span>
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
                    {preview.matchedCount} truyện
                  </strong>
                </div>
                <div className="border border-hairline bg-canvas p-2.5">
                  <span className="block text-[10px] text-ink-muted">
                    ĐƯỢC BẢO VỆ GIỮ LẠI
                  </span>
                  <strong className="text-xl text-ink">
                    {preview.protectedCount} truyện
                  </strong>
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
              Xác nhận xóa {preview.matchedCount} truyện
            </StudioButton>
          )}
        </div>
      </div>
    </div>
  );
}
