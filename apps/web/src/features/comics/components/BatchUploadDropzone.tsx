"use client";

import { useRef, useState } from "react";
import type { ComicPanelDetail } from "@/lib/api";
import { StudioButton } from "@/shared/ui/primitives";
import { useBatchUpload } from "../hooks/useBatchUpload";

interface BatchUploadDropzoneProps {
  panels: ComicPanelDetail[];
  onUploaded: () => Promise<void>;
}

export function BatchUploadDropzone({
  panels,
  onUploaded,
}: BatchUploadDropzoneProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const {
    sortedPanels,
    startPanelIndex,
    setStartPanelIndex,
    queuedFiles,
    uploading,
    uploadProgress,
    addFiles,
    removeFile,
    moveFile,
    clearFiles,
    uploadAll,
  } = useBatchUpload(panels, onUploaded);

  return (
    <>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-5 text-center transition ${
          isDragging
            ? "border-vermilion bg-vermilion-soft"
            : "border-line-strong bg-canvas hover:border-vermilion"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink">
          Kéo-thả nhiều ảnh đã vẽ vào đây hoặc bấm để chọn cả bộ
        </span>
        <span className="mt-1 text-[11px] text-ink-muted">
          Tự động sắp xếp theo tên file (1, 2, ..., 12) và gán lần lượt vào từng
          khung tranh.
        </span>
      </div>

      {queuedFiles.length > 0 && (
        <div className="border border-hairline bg-canvas p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono text-[11px] uppercase text-ink">
                Đã chọn {queuedFiles.length} ảnh
              </span>
              <label className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
                Gán từ:
                <select
                  value={startPanelIndex}
                  onChange={(e) => setStartPanelIndex(Number(e.target.value))}
                  className="rounded border border-line-strong bg-surface px-2 py-0.5 font-mono text-[11px] text-ink outline-none"
                >
                  {sortedPanels.map((p, idx) => (
                    <option key={p.id} value={idx}>
                      Khung #{p.panelNumber}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <StudioButton
                variant="ghost"
                size="sm"
                disabled={uploading}
                onClick={clearFiles}
              >
                Xóa danh sách
              </StudioButton>
              <StudioButton
                size="sm"
                disabled={uploading}
                onClick={() => void uploadAll()}
              >
                {uploading
                  ? `Đang tải lên ${uploadProgress.done}/${uploadProgress.total}...`
                  : `Tải lên ${Math.min(queuedFiles.length, sortedPanels.length - startPanelIndex)} ảnh`}
              </StudioButton>
            </div>
          </div>

          <div className="mt-3 grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {queuedFiles.map((file, idx) => {
              const targetPanel = sortedPanels[startPanelIndex + idx];
              return (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between gap-2 border border-hairline bg-surface px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-mono font-medium text-vermilion">
                      {targetPanel
                        ? `#${String(targetPanel.panelNumber).padStart(2, "0")}`
                        : "DƯ"}
                    </span>
                    <span className="mx-1.5 text-ink-muted">←</span>
                    <span className="truncate text-ink-secondary">
                      {file.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 font-mono text-xs">
                    <button
                      type="button"
                      disabled={idx === 0 || uploading}
                      onClick={() => moveFile(idx, -1)}
                      className="px-1 text-ink-muted hover:text-ink disabled:opacity-30"
                      title="Lên trước"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === queuedFiles.length - 1 || uploading}
                      onClick={() => moveFile(idx, 1)}
                      className="px-1 text-ink-muted hover:text-ink disabled:opacity-30"
                      title="Xuống sau"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => removeFile(idx)}
                      className="px-1 text-ink-muted hover:text-[var(--status-danger)]"
                      title="Bỏ file này"
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
