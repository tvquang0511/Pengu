"use client";

import { useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import {
  EyebrowLabel,
  PrintMatFrame,
  StudioButton,
} from "@/shared/ui/primitives";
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
        `Đã lưu ảnh mẫu cho "${artStyle.name}"`,
        "Hệ thống sẽ đính kèm ảnh này làm IMAGE 1 (Style Reference) khi vẽ.",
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
      toast.info(`Đã gỡ ảnh mẫu của "${artStyle.name}".`);
      await onUpdated();
    } catch (error) {
      toast.fromError(error, "Gỡ ảnh mẫu thất bại");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <div className="sc-panel w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div>
            <EyebrowLabel index="ANCHOR 01">STYLE REFERENCE</EyebrowLabel>
            <h3 className="sc-display mt-2 text-lg">
              {artStyle.name}
              <span className="text-vermilion">.</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted hover:text-ink"
          >
            Đóng
          </button>
        </div>

        <p className="mt-4 border-l-2 border-vermilion pl-3 text-xs leading-relaxed text-ink-secondary">
          Khi vẽ bằng <strong className="text-ink">Gemini Image API</strong> hoặc
          Chrome Extension, ảnh mẫu này được gửi ở vị trí{" "}
          <span className="font-mono text-ink">IMAGE 1</span> cho mọi khung, kết
          hợp với <span className="font-mono text-ink">IMAGE 2 (Khung #1)</span>{" "}
          từ Khung #2 trở đi để khóa chặt nét vẽ và nhân vật.
        </p>

        <div className="mt-5">
          {hasRef ? (
            <PrintMatFrame frameCode={`STYLE · ${artStyle.slug}`}>
              <img
                src={apiClient.getArtStyleReferenceUrl(artStyle.id, cacheKey)}
                alt={`Style reference for ${artStyle.name}`}
                className="mx-auto max-h-64 w-full object-contain"
              />
            </PrintMatFrame>
          ) : (
            <div className="flex h-44 flex-col items-center justify-center border border-dashed border-line-strong bg-canvas text-center">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                NO REFERENCE PLATE
              </span>
              <span className="mt-1.5 text-xs text-ink-secondary">
                Chưa có ảnh mẫu cho phong cách này
              </span>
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

        <div className="mt-5 flex items-center justify-between gap-2 border-t border-hairline pt-4">
          {hasRef ? (
            <StudioButton
              variant="danger"
              size="sm"
              disabled={removing}
              onClick={() => void handleRemove()}
            >
              {removing ? "Đang gỡ..." : "Gỡ ảnh mẫu"}
            </StudioButton>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <StudioButton variant="secondary" size="sm" onClick={onClose}>
              Đóng
            </StudioButton>
            <StudioButton
              size="sm"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading
                ? "Đang tải lên..."
                : hasRef
                  ? "Đổi ảnh mẫu"
                  : "Tải ảnh mẫu lên"}
            </StudioButton>
          </div>
        </div>
      </div>
    </div>
  );
}
