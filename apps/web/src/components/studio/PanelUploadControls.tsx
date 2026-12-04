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
        `Đã copy prompt Panel #${panelNumber}.`,
        "Dán trực tiếp sang Gemini Pro / ImageFX để vẽ ảnh không chữ.",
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
        `Đã upload ảnh cho Panel #${panelNumber}.`,
        "Ảnh đã được đặt làm ảnh chính để Render Comic PNG.",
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
      className={`flex flex-wrap items-center gap-1.5 rounded border border-dashed p-1.5 transition ${
        isDragOver
          ? "border-vermilion bg-vermilion-soft"
          : "border-hairline bg-canvas"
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
        className="rounded border border-hairline bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-secondary transition hover:border-line-strong hover:text-ink disabled:opacity-50"
      >
        {copying ? "Đang lấy..." : "Copy Prompt"}
      </button>
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="rounded border border-line-strong bg-surface px-2 py-0.5 font-mono text-[10px] text-ink transition hover:border-vermilion hover:text-vermilion disabled:opacity-50"
      >
        {uploading ? "Đang tải..." : "Upload Ảnh"}
      </button>
      <span className="text-[10px] text-ink-muted">hoặc kéo-thả</span>
    </div>
  );
}
