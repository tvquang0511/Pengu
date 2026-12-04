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
        className={`grid cursor-pointer gap-2 border border-dashed p-5 text-center transition ${
          isDragging
            ? "border-vermilion bg-vermilion-soft"
            : "border-ink-secondary bg-canvas hover:border-vermilion"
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
        <span className="font-semibold text-ink">
          Thả nhiều ảnh đã vẽ vào đây hoặc bấm để chọn tệp
        </span>
        <span className="text-ink-secondary">
          Ảnh được tự động sắp xếp theo tên file và gán lần lượt từ khung #01.
        </span>
      </div>

      {queuedFiles.length > 0 && (
        <div className="border border-hairline bg-canvas p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <strong className="font-mono">
                Đã chọn {queuedFiles.length} ảnh
              </strong>
              <label className="flex items-center gap-2 text-ink-secondary">
                <span>Gán từ:</span>
                <select
                  value={startPanelIndex}
                  onChange={(e) => setStartPanelIndex(Number(e.target.value))}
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
                variant="secondary"
                disabled={uploading}
                onClick={clearFiles}
              >
                Xóa danh sách
              </StudioButton>
              <StudioButton
                disabled={uploading}
                onClick={() => void uploadAll()}
              >
                {uploading
                  ? `Đang tải lên ${uploadProgress.done}/${uploadProgress.total}...`
                  : `Tải lên ${Math.min(queuedFiles.length, sortedPanels.length - startPanelIndex)} ảnh`}
              </StudioButton>
            </div>
          </div>

          <div className="mt-3 grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {queuedFiles.map((file, idx) => {
              const targetPanel = sortedPanels[startPanelIndex + idx];
              return (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between gap-2 border border-hairline bg-surface px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-mono font-semibold text-vermilion">
                      {targetPanel
                        ? `#${String(targetPanel.panelNumber).padStart(2, "0")}`
                        : "DƯ"}
                    </span>
                    <span className="mx-1.5 text-ink-secondary">←</span>
                    <span className="truncate text-ink">{file.name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 font-mono">
                    <button
                      type="button"
                      disabled={idx === 0 || uploading}
                      onClick={() => moveFile(idx, -1)}
                      className="px-1.5 py-1 text-ink-secondary hover:text-ink disabled:opacity-30"
                      title="Lên trước"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === queuedFiles.length - 1 || uploading}
                      onClick={() => moveFile(idx, 1)}
                      className="px-1.5 py-1 text-ink-secondary hover:text-ink disabled:opacity-30"
                      title="Xuống sau"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => removeFile(idx)}
                      className="px-1.5 py-1 text-ink-secondary hover:text-[var(--status-danger)]"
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
