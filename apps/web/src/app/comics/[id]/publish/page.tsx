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
import {
  EyebrowLabel,
  PrintMatFrame,
  StudioButton,
} from "@/shared/ui/primitives";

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
    toast.success("Đã copy Caption & Hashtags TikTok.");
  }

  async function handleApproveComic() {
    setApproving(true);
    try {
      await apiClient.approveComic(comicId);
      toast.success("Đã đánh dấu hoàn tất & duyệt bộ Comic.");
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Không thể duyệt Comic");
    } finally {
      setApproving(false);
    }
  }

  if (loading) {
    return (
      <div className="sc-panel p-12 text-center font-mono text-xs uppercase tracking-[0.12em] text-ink-muted">
        Đang chuẩn bị gói xuất bản...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="sc-panel border-l-2 border-l-[var(--status-danger)] p-8 text-center">
        <p className="text-sm font-medium text-ink">
          Không tải được gói xuất bản: {loadError}
        </p>
        <div className="mt-4">
          <StudioButton size="sm" onClick={() => void loadPackage()}>
            Thử tải lại
          </StudioButton>
        </div>
      </div>
    );
  }

  if (!pkg || !pkg.publishable) {
    return (
      <div className="sc-panel p-12 text-center">
        <p className="text-sm text-ink-secondary">
          Chưa có trang PNG thành phẩm nào để xuất bản.
        </p>
        <Link
          href={`/comics/${comicId}/render`}
          className="mt-4 inline-flex items-center rounded-md bg-vermilion px-4 py-2 text-xs font-medium text-vermilion-fg hover:bg-vermilion-hover"
        >
          ← Quay lại Bước 03 để Render Comic PNG
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Export Bar + Approve */}
      <section className="sc-panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <EyebrowLabel index="EXPORT">
              GÓI XUẤT BẢN TIKTOK PHOTO MODE ({pkg.totalPages} SLIDES)
            </EyebrowLabel>
            <p className="mt-1.5 text-xs text-ink-secondary">
              Tải 1 file .zip chứa toàn bộ ảnh đánh số sẵn (slide-01.png...) kèm
              file caption-tiktok.txt.
            </p>
          </div>
          <StudioButton
            variant={comic?.status === "APPROVED" ? "secondary" : "primary"}
            size="sm"
            disabled={approving || comic?.status === "APPROVED"}
            onClick={() => void handleApproveComic()}
          >
            {comic?.status === "APPROVED"
              ? "Đã duyệt hoàn tất"
              : approving
                ? "Đang duyệt..."
                : "Đánh dấu Hoàn tất"}
          </StudioButton>
        </div>

        <TikTokExportBar
          comicId={comicId}
          versionId={activeVersion?.id ?? pkg.comicVersionId}
          totalPages={pkg.totalPages}
        />

        {/* Caption & Hashtags */}
        <div className="mt-5 border-t border-hairline pt-4">
          <div className="flex items-center justify-between">
            <span className="sc-eyebrow">CAPTION &amp; HASHTAGS GỢI Ý</span>
            <StudioButton
              variant="ghost"
              size="sm"
              onClick={() => void handleCopyCaption()}
            >
              Copy nhanh
            </StudioButton>
          </div>
          <pre className="mt-2 whitespace-pre-wrap rounded-md border border-hairline bg-canvas p-4 font-sans text-xs leading-relaxed text-ink">
            {pkg.caption}
          </pre>
        </div>
      </section>

      {/* All rendered slides grid */}
      <section className="sc-panel p-6">
        <EyebrowLabel index="ARCHIVE">
          TOÀN BỘ {pkg.pages.length} SLIDE THÀNH PHẨM (1080×1350 PNG)
        </EyebrowLabel>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {pkg.pages.map((page) => (
            <div key={page.id} className="space-y-2">
              <PrintMatFrame
                frameCode={`SLIDE #${String(page.pageNumber).padStart(2, "0")}`}
              >
                <img
                  src={apiClient.getAssetContentUrl(page.id)}
                  alt={`Slide ${page.pageNumber}`}
                  className="aspect-[4/5] w-full object-contain"
                />
              </PrintMatFrame>
              <div className="flex items-center justify-between px-0.5">
                <span className="font-mono text-[11px] text-ink-muted">
                  slide-{String(page.pageNumber).padStart(2, "0")}.png
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void downloadFileFromApi(
                      apiClient.getAssetDownloadUrl(page.id),
                      `slide-${String(page.pageNumber).padStart(2, "0")}.png`,
                    ).catch((err) => toast.fromError(err, "Không thể tải PNG"))
                  }
                  className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-secondary hover:text-vermilion"
                >
                  Tải PNG
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
