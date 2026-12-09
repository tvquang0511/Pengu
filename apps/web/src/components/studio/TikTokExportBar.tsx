"use client";

import { useState } from "react";
import { penguReact } from "@/components/brand/pengu-bus";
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
        `pengu-tiktok-slides.zip`,
      );
      toast.success("Đang tải file .zip về máy.");
      penguReact("ZIP_EXPORTED");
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
    <div className="flex flex-wrap items-center gap-3 border border-hairline p-3">
      <span className="flex grow items-center gap-2 text-ink">
        <span
          aria-hidden="true"
          className="inline-block h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--status-ok)]"
        />
        Sẵn sàng đăng TikTok Photo Mode ({totalPages} slide 1080×1350)
      </span>
      <StudioButton
        variant="secondary"
        disabled={copying}
        onClick={() => void handleCopyCaption()}
      >
        {copying ? "Đang lấy..." : "Copy Caption TikTok"}
      </StudioButton>
      <StudioButton
        disabled={downloadingZip}
        onClick={() => void handleDownloadZip()}
      >
        {downloadingZip
          ? "Đang nén & tải .zip..."
          : `Tải trọn bộ (${totalPages} ảnh + caption.txt).zip`}
      </StudioButton>
    </div>
  );
}
