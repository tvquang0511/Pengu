"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useComicWorkspace } from "@/components/comics/ComicWorkspaceContext";
import { TikTokExportBar } from "@/components/studio/TikTokExportBar";
import { useToast } from "@/components/ui/ToastProvider";
import {
  apiClient,
  downloadFileFromApi,
  type PublishPackageResponse,
} from "@/lib/api";

export default function ComicPublishPage() {
  const { comicId, comic, activeVersion, refreshComic } = useComicWorkspace();
  const toast = useToast();

  const [pkg, setPkg] = useState<PublishPackageResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [approving, setApproving] = useState(false);

  const loadPackage = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiClient.getPublishPackage(
        comicId,
        activeVersion?.id,
      );
      setPkg(data);
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "Không tải được gói xuất bản";
      setLoadError(msg);
      toast.fromError(error, "Không tải được gói xuất bản");
    } finally {
      setLoading(false);
    }
  }, [comicId, activeVersion?.id, toast]);

  useEffect(() => {
    void loadPackage();
  }, [loadPackage]);

  async function handleCopyCaption() {
    if (!pkg) return;
    await navigator.clipboard.writeText(pkg.caption);
    toast.success("Đã copy Caption & Hashtags TikTok!");
  }

  async function handleApproveComic() {
    setApproving(true);
    try {
      await apiClient.approveComic(comicId);
      toast.success("Đã đánh dấu hoàn tất & duyệt bộ Comic!");
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Không thể duyệt Comic");
    } finally {
      setApproving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
        Đang chuẩn bị gói xuất bản...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50/60 p-8 text-center dark:border-red-900 dark:bg-red-950/30">
        <p className="text-sm font-semibold text-red-700 dark:text-red-300">
          Không tải được gói xuất bản: {loadError}
        </p>
        <button
          type="button"
          onClick={() => void loadPackage()}
          className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
        >
          Thử tải lại
        </button>
      </div>
    );
  }

  if (!pkg || !pkg.publishable) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center dark:border-zinc-700 dark:bg-zinc-900">
        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Chưa có trang PNG thành phẩm nào để xuất bản.
        </p>
        <Link
          href={`/comics/${comicId}/render`}
          className="mt-3 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          ← Quay lại Bước 3 để bấm Render Comic PNG
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Export Bar + Approve */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold">
              Gói xuất bản TikTok Photo Mode ({pkg.totalPages} slides)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Tải 1 file .zip chứa đủ toàn bộ ảnh đánh số sẵn (slide-01.png...) và file caption-tiktok.txt.
            </p>
          </div>
          <button
            type="button"
            disabled={approving || comic?.status === "APPROVED"}
            onClick={() => void handleApproveComic()}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {comic?.status === "APPROVED"
              ? "✓ Đã duyệt hoàn tất"
              : approving
                ? "Đang duyệt..."
                : "Đánh dấu Hoàn tất (Approve)"}
          </button>
        </div>

        <TikTokExportBar
          comicId={comicId}
          versionId={activeVersion?.id ?? pkg.comicVersionId}
          totalPages={pkg.totalPages}
        />

        {/* Caption & Hashtags */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Caption &amp; Hashtags gợi ý
            </label>
            <button
              type="button"
              onClick={() => void handleCopyCaption()}
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              Copy nhanh
            </button>
          </div>
          <pre className="mt-1.5 whitespace-pre-wrap rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 font-sans text-xs leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
            {pkg.caption}
          </pre>
        </div>
      </div>

      {/* All rendered slides grid */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h3 className="text-sm font-bold">
          Toàn bộ {pkg.pages.length} slide thành phẩm (1080×1350 PNG)
        </h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {pkg.pages.map((page) => (
            <div
              key={page.id}
              className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <img
                src={apiClient.getAssetContentUrl(page.id)}
                alt={`Slide ${page.pageNumber}`}
                className="aspect-[4/5] w-full object-contain bg-white"
              />
              <div className="flex items-center justify-between px-3 py-2 text-xs">
                <span className="font-mono font-semibold">
                  Slide #{String(page.pageNumber).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void downloadFileFromApi(
                      apiClient.getAssetDownloadUrl(page.id),
                      `slide-${String(page.pageNumber).padStart(2, "0")}.png`,
                    ).catch((err) => toast.fromError(err, "Không thể tải PNG"))
                  }
                  className="font-medium text-indigo-600 hover:underline"
                >
                  ⬇ Tải PNG
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
