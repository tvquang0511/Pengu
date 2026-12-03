"use client";

import { useRef, useState } from "react";
import type { ComicPanelDetail } from "@/lib/api";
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
        className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
          isDragging
            ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40"
            : "border-indigo-200 bg-white/80 hover:border-indigo-400 dark:border-zinc-700 dark:bg-zinc-950/60"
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
        <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
          📂 Kéo-thả nhiều ảnh đã vẽ vào đây (hoặc bấm để chọn cả bộ)
        </span>
        <span className="mt-1 text-[11px] text-zinc-500">
          Tự động sắp xếp theo tên file (1, 2, ..., 12) và gán lần lượt vào từng khung tranh.
        </span>
      </div>

      {queuedFiles.length > 0 && (
        <div className="mt-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold">
                Đã chọn {queuedFiles.length} ảnh
              </span>
              <label className="flex items-center gap-1 text-[11px] text-zinc-500">
                Bắt đầu gán từ:
                <select
                  value={startPanelIndex}
                  onChange={(e) => setStartPanelIndex(Number(e.target.value))}
                  className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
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
              <button
                type="button"
                disabled={uploading}
                onClick={clearFiles}
                className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700"
              >
                Xóa danh sách
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => void uploadAll()}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {uploading
                  ? `Đang tải lên ${uploadProgress.done}/${uploadProgress.total}...`
                  : `⬆ Tải lên ${Math.min(queuedFiles.length, sortedPanels.length - startPanelIndex)} ảnh`}
              </button>
            </div>
          </div>

          <div className="grid max-h-48 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {queuedFiles.map((file, idx) => {
              const targetPanel = sortedPanels[startPanelIndex + idx];
              return (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-100 bg-zinc-50 px-2.5 py-1.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-mono font-bold text-indigo-600">
                      {targetPanel
                        ? `Khung #${targetPanel.panelNumber}`
                        : "Dư (bỏ qua)"}
                    </span>
                    <span className="mx-1 text-zinc-400">←</span>
                    <span className="truncate text-zinc-700 dark:text-zinc-300">
                      {file.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0 || uploading}
                      onClick={() => moveFile(idx, -1)}
                      className="rounded px-1 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30"
                      title="Lên trước"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === queuedFiles.length - 1 || uploading}
                      onClick={() => moveFile(idx, 1)}
                      className="rounded px-1 text-zinc-500 hover:bg-zinc-200 disabled:opacity-30"
                      title="Xuống sau"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => removeFile(idx)}
                      className="rounded px-1 text-red-500 hover:bg-red-100"
                      title="Bỏ file này"
                    >
                      ✕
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
