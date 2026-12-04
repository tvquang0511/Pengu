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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="sc-panel max-h-[90dvh] w-[min(92vw,28rem)] overflow-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <EyebrowLabel index="ANCHOR 01">STYLE REFERENCE</EyebrowLabel>
        <h2 className="mt-2">Ảnh mẫu phong cách — {artStyle.name}</h2>

        <p className="my-4 border-l-2 border-vermilion pl-3 text-ink-secondary">
          <strong className="text-ink">IMAGE 1 (Style)</strong> giữ nét mực và
          tương phản. <strong className="text-ink">IMAGE 2 (Panel #1)</strong>{" "}
          giữ nhân vật và bố cục từ khung đầu tiên.
        </p>

        <PrintMatFrame className="p-3 text-center">
          {hasRef ? (
            <img
              src={apiClient.getArtStyleReferenceUrl(artStyle.id, cacheKey)}
              alt={`Style reference for ${artStyle.name}`}
              className="mx-auto max-h-[42dvh] w-full object-contain bg-white"
            />
          ) : (
            <p className="py-10 text-[#171412]">Chưa có ảnh mẫu.</p>
          )}
        </PrintMatFrame>

        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => void handleFileChange(e)}
        />

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <StudioButton
            variant="secondary"
            disabled={!hasRef || removing}
            onClick={() => void handleRemove()}
          >
            {removing ? "Đang gỡ..." : "Gỡ ảnh mẫu"}
          </StudioButton>
          <StudioButton variant="secondary" onClick={onClose}>
            Đóng
          </StudioButton>
          <StudioButton
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading
              ? "Đang tải lên..."
              : hasRef
                ? "Đổi ảnh mẫu"
                : "Tải ảnh mẫu"}
          </StudioButton>
        </div>
      </div>
    </div>
  );
}
