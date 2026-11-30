"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";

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

  const handleCopyCaption = async () => {
    setCopying(true);
    try {
      const pkg = await apiClient.getPublishPackage(comicId);
      await navigator.clipboard.writeText(pkg.caption);
      toast.success(
        "Đã copy Caption & Hashtags TikTok",
        `${pkg.totalPages} slide đã sẵn sàng đăng TikTok Photo Mode`,
      );
    } catch (err) {
      toast.fromError(err, "Không thể lấy caption đăng bài");
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs dark:border-emerald-900 dark:bg-emerald-950/30">
      <span className="font-medium text-emerald-900 dark:text-emerald-200">
        Sẵn sàng đăng TikTok Photo Mode ({totalPages} slide 1080×1350)
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={copying}
          onClick={() => void handleCopyCaption()}
          className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-zinc-900 dark:text-emerald-300"
        >
          {copying ? "Đang lấy..." : "📋 Copy Caption TikTok"}
        </button>
        <a
          href={apiClient.getVersionExportZipUrl(comicId, versionId)}
          download
          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
        >
          📦 Tải trọn bộ ({totalPages} ảnh + caption.txt).zip
        </a>
      </div>
    </div>
  );
}
