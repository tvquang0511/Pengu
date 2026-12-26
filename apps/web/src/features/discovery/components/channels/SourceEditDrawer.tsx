"use client";

import { useEffect, useState } from "react";
import type { DiscoverySourceResponseDto } from "@/features/discovery/types";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { StudioButton } from "@/shared/ui/primitives";
import { StudioDrawer } from "../shared/StudioDrawer";

interface SourceEditDrawerProps {
  source: DiscoverySourceResponseDto | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}

export function SourceEditDrawer({
  source,
  onClose,
  onSaved,
}: SourceEditDrawerProps) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("tinh-yeu");
  const [fetchFullArticle, setFetchFullArticle] = useState(true);
  const [targetText, setTargetText] = useState("");
  const [minMetric, setMinMetric] = useState(20);
  const [minLength, setMinLength] = useState(120);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!source) return;
    const cfg = source.config ?? {};
    setName(source.name);
    setCategory(source.category || "tinh-yeu");
    setFetchFullArticle(source.fetchFullArticle);

    if (source.type === "RSS") {
      setTargetText(String(cfg.feedUrl ?? ""));
    } else if (source.type === "REDDIT") {
      setTargetText(String(cfg.subreddit ?? ""));
      setMinMetric(Number(cfg.minUpvotes ?? 50));
      setMinLength(Number(cfg.minLength ?? 200));
    } else if (
      source.type === "YOUTUBE_COMMENTS" ||
      source.type === "YOUTUBE_TRANSCRIPT"
    ) {
      const urls = Array.isArray(cfg.videoUrls)
        ? (cfg.videoUrls as string[]).join("\n")
        : String(cfg.videoUrlOrId ?? "");
      setTargetText(urls);
      setMinMetric(Number(cfg.minLikes ?? 20));
      setMinLength(Number(cfg.minLength ?? 120));
    } else if (source.type === "APIFY_FB_CONFESSION") {
      const pages = Array.isArray(cfg.pageUrls)
        ? (cfg.pageUrls as string[]).join("\n")
        : "";
      setTargetText(pages);
      setMinMetric(Number(cfg.minLikes ?? 100));
    } else if (source.type === "APIFY_TREND_RADAR") {
      const tags = Array.isArray(cfg.hashtags)
        ? (cfg.hashtags as string[]).join(", ")
        : "";
      setTargetText(tags);
      setMinMetric(Number(cfg.minViews ?? cfg.minLikes ?? 10000));
    } else if (source.type === "APIFY_COMPETITOR") {
      const list = Array.isArray(cfg.competitors)
        ? (cfg.competitors as string[]).join("\n")
        : "";
      setTargetText(list);
      setMinMetric(Number(cfg.minOutlierRatio ?? 2.5));
    }
  }, [source]);

  const handleSave = async () => {
    if (!source) return;
    setSaving(true);
    try {
      const nextConfig: Record<string, unknown> = { ...(source.config ?? {}) };
      const lines = targetText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (source.type === "RSS") {
        nextConfig.feedUrl = targetText.trim();
      } else if (source.type === "REDDIT") {
        nextConfig.subreddit = targetText.trim().replace(/^r\//i, "");
        nextConfig.minUpvotes = Math.max(0, Number(minMetric) || 0);
        nextConfig.minLength = Math.max(40, Number(minLength) || 200);
      } else if (source.type === "YOUTUBE_COMMENTS") {
        nextConfig.videoUrls = lines;
        nextConfig.minLikes = Math.max(0, Number(minMetric) || 0);
        nextConfig.minLength = Math.max(40, Number(minLength) || 120);
      } else if (source.type === "YOUTUBE_TRANSCRIPT") {
        nextConfig.videoUrls = lines;
      } else if (source.type === "APIFY_FB_CONFESSION") {
        nextConfig.pageUrls = lines;
        nextConfig.minLikes = Math.max(0, Number(minMetric) || 0);
      } else if (source.type === "APIFY_TREND_RADAR") {
        nextConfig.hashtags = lines;
        if (nextConfig.platform === "INSTAGRAM") {
          nextConfig.minLikes = Math.max(0, Number(minMetric) || 0);
        } else {
          nextConfig.minViews = Math.max(0, Number(minMetric) || 0);
        }
      } else if (source.type === "APIFY_COMPETITOR") {
        nextConfig.competitors = lines;
        nextConfig.minOutlierRatio = Math.max(1.5, Number(minMetric) || 2.5);
      }

      await apiClient.updateDiscoverySource(source.id, {
        name: name.trim(),
        category,
        fetchFullArticle,
        config: nextConfig,
      });
      toast.success("Đã cập nhật cấu hình nguồn");
      await onSaved();
      onClose();
    } catch (err) {
      toast.fromError(err, "Cập nhật nguồn thất bại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <StudioDrawer
      open={Boolean(source)}
      onClose={onClose}
      eyebrow="EDIT SOURCE"
      eyebrowIndex={source?.type}
      title={source ? `Sửa nguồn: ${source.name}` : "Sửa nguồn"}
      subtitle="Cập nhật mục tiêu quét, bộ lọc tương tác hoặc chủ đề mà không cần tạo lại nguồn."
      footer={
        <>
          <StudioButton variant="secondary" size="sm" onClick={onClose}>
            Hủy
          </StudioButton>
          <StudioButton
            size="sm"
            disabled={saving || !name.trim()}
            onClick={() => void handleSave()}
          >
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </StudioButton>
        </>
      }
    >
      {source && (
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
              Tên hiển thị
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
              Chủ đề
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            >
              <option value="tinh-yeu">Tình yêu</option>
              <option value="gia-dinh">Gia đình</option>
              <option value="doi-thuong">Đời thường</option>
              <option value="cong-so">Công sở</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
              {source.type === "RSS"
                ? "Địa chỉ RSS Feed"
                : source.type === "REDDIT"
                  ? "Tên Subreddit (không cần r/)"
                  : source.type === "YOUTUBE_COMMENTS" ||
                      source.type === "YOUTUBE_TRANSCRIPT"
                    ? "Danh sách link video YouTube (mỗi dòng 1 link)"
                    : source.type === "APIFY_FB_CONFESSION"
                      ? "Danh sách link Facebook Page (mỗi dòng 1 link)"
                      : source.type === "APIFY_COMPETITOR"
                        ? "Danh sách kênh đối thủ (mỗi dòng 1 @handle hoặc URL)"
                        : "Danh sách hashtag / từ khóa (cách nhau bằng dấu phẩy)"}
            </label>
            {source.type === "RSS" || source.type === "REDDIT" ? (
              <input
                type="text"
                value={targetText}
                onChange={(e) => setTargetText(e.target.value)}
                className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
              />
            ) : (
              <textarea
                rows={5}
                value={targetText}
                onChange={(e) => setTargetText(e.target.value)}
                className="w-full border border-hairline bg-canvas p-3 font-mono text-xs text-ink"
              />
            )}
          </div>

          {(source.type === "REDDIT" ||
            source.type === "YOUTUBE_COMMENTS" ||
            source.type === "APIFY_FB_CONFESSION" ||
            source.type === "APIFY_TREND_RADAR" ||
            source.type === "APIFY_COMPETITOR") && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
                  {source.type === "REDDIT"
                    ? "Min Upvotes"
                    : source.type === "YOUTUBE_COMMENTS"
                      ? "Min Likes"
                      : source.type === "APIFY_COMPETITOR"
                        ? "Hệ số nổ view (× median)"
                        : "Min Views / Likes"}
                </label>
                <input
                  type="number"
                  step={source.type === "APIFY_COMPETITOR" ? "0.1" : "1"}
                  value={minMetric}
                  onChange={(e) => setMinMetric(Number(e.target.value))}
                  className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                />
              </div>

              {(source.type === "REDDIT" ||
                source.type === "YOUTUBE_COMMENTS") && (
                <div>
                  <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
                    Độ dài tối thiểu (ký tự)
                  </label>
                  <input
                    type="number"
                    min={40}
                    value={minLength}
                    onChange={(e) => setMinLength(Number(e.target.value))}
                    className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                  />
                </div>
              )}
            </div>
          )}

          {source.type === "RSS" && (
            <label className="flex items-center gap-2.5 border border-hairline bg-elevated/40 px-3 py-2.5 text-xs text-ink">
              <input
                type="checkbox"
                checked={fetchFullArticle}
                onChange={(e) => setFetchFullArticle(e.target.checked)}
                className="h-4 w-4 accent-vermilion"
              />
              <span>Tự động bóc toàn văn bài viết bằng Readability / Jina</span>
            </label>
          )}
        </div>
      )}
    </StudioDrawer>
  );
}
