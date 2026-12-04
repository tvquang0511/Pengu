"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, downloadFileFromApi } from "@/lib/api";
import { StudioButton } from "@/shared/ui/primitives";

interface TikTokExportBarProps {
  comicId: string;
  versionId: string;
  totalPages: number;
}

export function TikTokExportBar({
  comicId,
  versionId,
  totalPages,
}: TikTokExportBarProps) {
  const toast = useToast();
  const [copying, setCopying] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      await downloadFileFromApi(
        apiClient.getVersionExportZipUrl(comicId, versionId),
        `storycanvas-tiktok-slides.zip`,
      );
      toast.success("Đang tải file .zip về máy.");
    } catch (err) {
      toast.fromError(err, "Không thể tải file .zip");
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCopyCaption = async () => {
    setCopying(true);
    try {
      const pkg = await apiClient.getPublishPackage(comicId);
      await navigator.clipboard.writeText(pkg.caption);
      toast.success(
        "Đã copy Caption & Hashtags TikTok.",
        `${pkg.totalPages} slide đã sẵn sàng đăng TikTok Photo Mode.`,
      );
    } catch (err) {
      toast.fromError(err, "Không thể lấy caption đăng bài");
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-hairline bg-canvas px-4 py-3 text-xs">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full bg-[var(--status-ok)]"
        />
        <span className="font-medium text-ink">
          Sẵn sàng đăng TikTok Photo Mode ({totalPages} slide 1080×1350)
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StudioButton
          variant="secondary"
          size="sm"
          disabled={copying}
          onClick={() => void handleCopyCaption()}
        >
          {copying ? "Đang lấy..." : "Copy Caption TikTok"}
        </StudioButton>
        <StudioButton
          size="sm"
          disabled={downloadingZip}
          onClick={() => void handleDownloadZip()}
        >
          {downloadingZip
            ? "Đang nén & tải .zip..."
            : `Tải trọn bộ (${totalPages} ảnh + caption.txt).zip`}
        </StudioButton>
      </div>
    </div>
  );
}
