"use client";

import { useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import type { ArtStyleResponseDto } from "@/types/api";

interface StyleReferenceModalProps {
  artStyle: ArtStyleResponseDto;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.readAsDataURL(file);
  });
}

export function StyleReferenceModal({
  artStyle,
  onClose,
  onUpdated,
}: StyleReferenceModalProps) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);

  const hasRef = Boolean(artStyle.visualRules?.styleReferenceStorageKey);
  const cacheKey = artStyle.visualRules?.styleReferenceUpdatedAt ?? "1";

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    try {
      const dataUrl = await readAsDataUrl(file);
      await apiClient.uploadArtStyleReference(artStyle.id, {
        imageBase64: dataUrl,
        fileName: file.name,
      });
      toast.success(
        `Đã lưu ảnh mẫu cho phong cách "${artStyle.name}"!`,
        "Khi vẽ bằng Gemini Image API, ảnh này sẽ tự động đính kèm làm Style Reference (Image 1).",
      );
      await onUpdated();
    } catch (error) {
      toast.fromError(error, "Tải ảnh mẫu thất bại");
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    setRemoving(true);
    try {
      await apiClient.deleteArtStyleReference(artStyle.id);
      toast.info(`Đã gỡ ảnh mẫu của phong cách "${artStyle.name}".`);
      await onUpdated();
    } catch (error) {
      toast.fromError(error, "Gỡ ảnh mẫu thất bại");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              🖼 Ảnh mẫu phong cách (Style Reference)
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Phong cách: <strong>{artStyle.name}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-zinc-500 hover:text-zinc-900"
          >
            Đóng ✕
          </button>
        </div>

        <p className="mt-2.5 rounded-lg bg-indigo-50/70 px-3 py-2 text-[11px] leading-relaxed text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
          Khi vẽ bằng <strong>Google Gemini Image API</strong>, hệ thống sẽ tự động gửi ảnh này ở vị trí{" "}
          <strong>IMAGE 1 (Style Reference)</strong> cho mọi khung (kể cả Khung #1), kết hợp với{" "}
          <strong>IMAGE 2 (Khung #1)</strong> từ Khung #2 trở đi để khóa chặt cả nét vẽ lẫn nhân vật.
        </p>

        <div className="mt-4 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
          {hasRef ? (
            <img
              src={apiClient.getArtStyleReferenceUrl(artStyle.id, cacheKey)}
              alt={`Style reference for ${artStyle.name}`}
              className="mx-auto max-h-64 object-contain"
            />
          ) : (
            <div className="flex h-44 flex-col items-center justify-center text-center text-xs text-zinc-400">
              <span className="text-2xl">🎨</span>
              <span className="mt-1">Chưa có ảnh mẫu cho phong cách này</span>
            </div>
          )}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => void handleFileChange(e)}
        />

        <div className="mt-4 flex items-center justify-between gap-2">
          {hasRef ? (
            <button
              type="button"
              disabled={removing}
              onClick={() => void handleRemove()}
              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900"
            >
              {removing ? "Đang gỡ..." : "Gỡ ảnh mẫu"}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {uploading
                ? "Đang tải lên..."
                : hasRef
                  ? "Đổi ảnh mẫu"
                  : "⬆ Tải ảnh mẫu lên"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
