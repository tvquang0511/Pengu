"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useComicWorkspace } from "@/features/comics/context/ComicWorkspaceContext";
import type { BrandKitDto } from "@/features/settings/api/settings.api";
import { ComicAutoPublishPanel, TikTokExportBar } from "@/features/social";
import { useToast } from "@/providers/ToastProvider";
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
  const [captionDraft, setCaptionDraft] = useState("");
  const [captionPlatform, setCaptionPlatform] = useState<
    "FACEBOOK" | "INSTAGRAM" | "TIKTOK"
  >("FACEBOOK");
  const [brandKits, setBrandKits] = useState<BrandKitDto[]>([]);
  const [selectedBrandKitId, setSelectedBrandKitId] = useState<string>("");
  const [generatingCaption, setGeneratingCaption] = useState(false);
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
      setCaptionDraft(data.caption ?? "");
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
    void apiClient
      .getBrandKits()
      .then((list) => {
        setBrandKits(list);
        const def = list.find((k) => k.isDefault) ?? list[0];
        if (def) setSelectedBrandKitId(def.id);
      })
      .catch(() => {});
  }, [loadPackage]);

  async function handleGenerateSmartCaption() {
    setGeneratingCaption(true);
    try {
      const res = await apiClient.generateComicCaption(comicId, {
        platform: captionPlatform,
        versionId: activeVersion?.id ?? pkg?.comicVersionId,
        brandKitId: selectedBrandKitId || undefined,
      });
      setCaptionDraft(res.fullCaption);
      toast.success(
        `Đã sinh Smart Caption cho ${res.platform}`,
        `Brand Kit: ${res.brandKitName} · Provider: ${res.provider}`,
      );
    } catch (err) {
      toast.fromError(err, "Sinh Caption AI thất bại");
    } finally {
      setGeneratingCaption(false);
    }
  }

  async function handleCopyCaptionPrompt() {
    try {
      const res = await apiClient.getComicCaptionPrompt(comicId, {
        platform: captionPlatform,
        versionId: activeVersion?.id ?? pkg?.comicVersionId,
        brandKitId: selectedBrandKitId || undefined,
      });
      await navigator.clipboard.writeText(res.prompt);
      toast.success(
        `Đã copy Prompt Caption (${res.platform})`,
        "Dán vào ChatGPT / Gemini Web để tạo caption miễn phí.",
      );
    } catch (err) {
      toast.fromError(err, "Không lấy được Prompt Caption");
    }
  }

  async function handleCopyCaption() {
    if (!pkg) return;
    await navigator.clipboard.writeText(captionDraft || pkg.caption);
    toast.success("Đã sao chép Caption & Hashtags.");
  }

  async function handleCopyHashtagsOnly() {
    const source = captionDraft || pkg?.caption || "";
    const tags = source.match(/#[\p{L}\p{N}_]+/gu) ?? [];
    if (tags.length === 0) {
      toast.warning("Không tìm thấy hashtag nào trong caption hiện tại.");
      return;
    }
    await navigator.clipboard.writeText(tags.join(" "));
    toast.success(`Đã sao chép riêng ${tags.length} hashtags.`);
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
      <div className="sc-panel p-12 text-center font-mono text-ink-secondary">
        Đang chuẩn bị gói xuất bản...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="sc-panel p-8 text-center">
        <p className="text-ink">Không tải được gói xuất bản: {loadError}</p>
        <div className="mt-4">
          <StudioButton onClick={() => void loadPackage()}>
            Thử tải lại
          </StudioButton>
        </div>
      </div>
    );
  }

  if (!pkg || !pkg.publishable) {
    return (
      <div className="sc-panel p-12 text-center">
        <p className="text-ink-secondary">
          Chưa có bộ PNG. Hãy render slide trước khi xuất.
        </p>
        <Link href={`/comics/${comicId}/render`} className="mt-4 inline-block">
          <StudioButton>Về bước Render →</StudioButton>
        </Link>
      </div>
    );
  }

  return (
    <section className="grid gap-6">
      {/* Export Panel matching prototype ComicFinish.tsx line 138 */}
      <div className="sc-panel grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <EyebrowLabel index="EXPORT">
            GÓI XUẤT BẢN TIKTOK ({pkg.totalPages} SLIDES)
          </EyebrowLabel>
          <StudioButton
            variant="secondary"
            disabled={approving || comic?.status === "APPROVED"}
            onClick={() => void handleApproveComic()}
          >
            {comic?.status === "APPROVED"
              ? "Đã hoàn tất"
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

        <div className="grid gap-3">
          {/* Smart Platform Caption Generator Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border border-hairline bg-canvas p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["FACEBOOK", "INSTAGRAM", "TIKTOK"] as const).map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setCaptionPlatform(plat)}
                  className={`border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                    captionPlatform === plat
                      ? "border-vermilion bg-vermilion-soft text-vermilion"
                      : "border-hairline bg-surface text-ink-secondary hover:text-ink"
                  }`}
                >
                  {plat}
                </button>
              ))}
              {brandKits.length > 0 && (
                <select
                  value={selectedBrandKitId}
                  onChange={(e) => setSelectedBrandKitId(e.target.value)}
                  className="h-7 border border-hairline bg-surface px-2 font-mono text-[11px] text-ink"
                >
                  {brandKits.map((k) => (
                    <option key={k.id} value={k.id}>
                      Brand: {k.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <StudioButton
                size="sm"
                variant="secondary"
                onClick={() => void handleCopyCaptionPrompt()}
              >
                Copy Prompt Caption
              </StudioButton>
              <StudioButton
                size="sm"
                disabled={generatingCaption}
                onClick={() => void handleGenerateSmartCaption()}
              >
                {generatingCaption
                  ? "Đang viết Caption..."
                  : `Sinh Caption ${captionPlatform}`}
              </StudioButton>
            </div>
          </div>

          <label className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Caption &amp; Hashtags (chỉnh sửa trực tiếp trước khi đăng)</span>
              <span className="font-mono text-xs text-ink-secondary">
                {captionDraft.length.toLocaleString("vi-VN")} KÝ TỰ
              </span>
            </div>
            <textarea
              rows={4}
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              className="w-full"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <StudioButton
              variant="secondary"
              onClick={() => void handleCopyCaption()}
            >
              Copy tất cả
            </StudioButton>
            <StudioButton
              variant="secondary"
              onClick={() => void handleCopyHashtagsOnly()}
            >
              Copy riêng Hashtags
            </StudioButton>
            {captionDraft !== pkg.caption && (
              <StudioButton
                variant="secondary"
                onClick={() => setCaptionDraft(pkg.caption)}
              >
                Khôi phục mặc định
              </StudioButton>
            )}
          </div>
        </div>
      </div>

      <ComicAutoPublishPanel
        comicId={comicId}
        versionId={activeVersion?.id ?? pkg.comicVersionId}
        defaultCaption={captionDraft || pkg.caption}
        totalPages={pkg.pages.length}
      />

      {/* Archive Grid matching prototype ComicFinish.tsx line 144 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Bản lưu xuất bản</h2>
        <span className="font-mono text-xs tracking-[0.09em] text-ink-secondary">
          {pkg.pages.length}/{pkg.totalPages} PNG · 1080×1350
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {pkg.pages.map((page) => (
          <figure key={page.id} className="sc-panel min-w-0 p-2 sm:p-3">
            <PrintMatFrame>
              <img
                src={apiClient.getAssetContentUrl(page.id)}
                alt={`Slide ${page.pageNumber}`}
                className="aspect-[4/5] w-full object-contain bg-white"
              />
            </PrintMatFrame>
            <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono">
                slide-{String(page.pageNumber).padStart(2, "0")}.png
              </span>
              <StudioButton
                variant="secondary"
                onClick={() =>
                  void downloadFileFromApi(
                    apiClient.getAssetDownloadUrl(page.id),
                    `slide-${String(page.pageNumber).padStart(2, "0")}.png`,
                  ).catch((err) => toast.fromError(err, "Không thể tải PNG"))
                }
              >
                Tải PNG
              </StudioButton>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
