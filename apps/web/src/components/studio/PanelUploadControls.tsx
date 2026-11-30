"use client";

import { useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";

interface PanelUploadControlsProps {
  panelId: string;
  panelNumber: number;
  onUploaded: () => void | Promise<void>;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Không thể đọc file ảnh"));
    reader.readAsDataURL(file);
  });
}

export function PanelUploadControls({
  panelId,
  panelNumber,
  onUploaded,
}: PanelUploadControlsProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [copying, setCopying] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleCopyPrompt = async () => {
    setCopying(true);
    try {
      const res = await apiClient.getPanelPrompt(panelId);
      await navigator.clipboard.writeText(res.prompt);
      toast.success(
        `Đã copy prompt Panel #${panelNumber}`,
        "Dán trực tiếp sang Gemini Pro / ImageFX để vẽ ảnh không chữ",
      );
    } catch (err) {
      toast.fromError(err, `Không thể lấy prompt Panel #${panelNumber}`);
    } finally {
      setCopying(false);
    }
  };

  const uploadFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.warning("Vui lòng chọn file ảnh (PNG, JPG, WebP)");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.warning("Ảnh vượt quá giới hạn 10MB");
      return;
    }

    setUploading(true);
    try {
      const imageBase64 = await fileToDataUrl(file);
      await apiClient.uploadPanelAsset(panelId, {
        imageBase64,
        mimeType: file.type,
        fileName: file.name,
      });
      toast.success(
        `Đã upload ảnh cho Panel #${panelNumber}`,
        "Ảnh đã được đặt làm ảnh chính để Render Comic PNG",
      );
      await onUploaded();
    } catch (err) {
      toast.fromError(err, `Upload ảnh Panel #${panelNumber} thất bại`);
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`mt-1.5 flex flex-wrap items-center gap-1.5 rounded-md border border-dashed p-1.5 transition ${
        isDragOver
          ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
          : "border-zinc-200 bg-zinc-50/60 dark:border-zinc-700 dark:bg-zinc-950/40"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        disabled={copying}
        onClick={() => void handleCopyPrompt()}
        className="rounded border border-zinc-300 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
      >
        {copying ? "Đang lấy..." : "📋 Copy Prompt"}
      </button>
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
      >
        {uploading ? "Đang tải lên..." : "⬆️ Upload Ảnh"}
      </button>
      <span className="text-[10px] text-zinc-400">hoặc kéo-thả ảnh vào đây</span>
    </div>
  );
}
