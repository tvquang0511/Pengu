"use client";

import { useMemo, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, type ComicPanelDetail } from "@/lib/api";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(new Error(`Không đọc được file ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function useBatchUpload(
  panels: ComicPanelDetail[],
  onUploaded: () => Promise<void>,
) {
  const toast = useToast();
  const [startPanelIndex, setStartPanelIndex] = useState(0);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 });

  const sortedPanels = useMemo(
    () => [...panels].sort((a, b) => a.panelNumber - b.panelNumber),
    [panels],
  );

  function addFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const valid = Array.from(fileList).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (valid.length === 0) {
      toast.warning("Vui lòng chọn các file ảnh (PNG, JPG, WebP).");
      return;
    }
    valid.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
    );
    setQueuedFiles((prev) => [...prev, ...valid]);
  }

  function removeFile(idx: number) {
    setQueuedFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  function moveFile(idx: number, dir: -1 | 1) {
    setQueuedFiles((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }

  function clearFiles() {
    setQueuedFiles([]);
  }

  async function uploadAll() {
    if (queuedFiles.length === 0) return;

    const pairs = queuedFiles
      .map((file, idx) => ({
        file,
        panel: sortedPanels[startPanelIndex + idx],
      }))
      .filter((item): item is { file: File; panel: ComicPanelDetail } =>
        Boolean(item.panel),
      );

    if (pairs.length === 0) {
      toast.warning("Không có khung tranh đích nào tương ứng để tải lên.");
      return;
    }

    setUploading(true);
    setUploadProgress({ done: 0, total: pairs.length });

    let successCount = 0;
    try {
      for (let i = 0; i < pairs.length; i++) {
        const { file, panel } = pairs[i];
        const dataUrl = await readFileAsDataUrl(file);
        await apiClient.uploadPanelAsset(panel.id, {
          imageBase64: dataUrl,
          mimeType: file.type || "image/png",
          fileName: file.name,
        });
        successCount += 1;
        setUploadProgress({ done: i + 1, total: pairs.length });
      }

      toast.success(
        `Đã tải lên thành công ${successCount}/${pairs.length} ảnh!`,
        "Chuyển sang Bước 3 (Render & Soi slide) để Sharp lọc nền trắng và ghép chữ tiếng Việt.",
      );
      setQueuedFiles([]);
      await onUploaded();
    } catch (error) {
      toast.fromError(
        error,
        `Dừng ở ảnh ${successCount + 1}/${pairs.length} do lỗi upload`,
      );
      if (successCount > 0) {
        await onUploaded();
      }
    } finally {
      setUploading(false);
    }
  }

  return {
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
  };
}
