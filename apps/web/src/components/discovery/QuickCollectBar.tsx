"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface QuickCollectBarProps {
  onCollected: () => void | Promise<void>;
}

export function QuickCollectBar({ onCollected }: QuickCollectBarProps) {
  const toast = useToast();
  const [mode, setMode] = useState<"rss" | "url" | "manual">("rss");
  const [rssUrl, setRssUrl] = useState("https://vnexpress.net/rss/tam-su.rss");
  const [singleUrl, setSingleUrl] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualText, setManualText] = useState("");
  const [manualSource, setManualSource] = useState("Nhập thủ công");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === "rss") {
        if (!rssUrl.trim()) return;
        const res = await apiClient.collectFromRss({
          feedUrl: rssUrl.trim(),
          limit: 5,
          autoScore: true,
        });
        if (res.collectedCount > 0) {
          toast.success(
            `Thu thập RSS thành công: +${res.collectedCount} bài mới`,
            `Bỏ qua ${res.skippedDuplicates} bài trùng`,
          );
        } else {
          toast.info(
            "Không có bài mới từ RSS này",
            `Bỏ qua ${res.skippedDuplicates} bài đã tồn tại`,
          );
        }
        await onCollected();
      } else if (mode === "url") {
        const urls = singleUrl
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter(Boolean);
        if (urls.length === 0) return;
        const res = await apiClient.collectFromUrls({
          urls,
          sourceName: "Test URL thủ công",
          autoScore: true,
        });
        setSingleUrl("");
        if (res.collectedCount > 0) {
          toast.success(
            `Đã bóc bài thành công: +${res.collectedCount} bài mới`,
            `Bỏ qua ${res.skippedDuplicates} bài trùng`,
          );
        } else {
          toast.warning(
            "Không thêm được bài mới",
            `Bỏ qua ${res.skippedDuplicates} bài trùng`,
          );
        }
        await onCollected();
      } else {
        if (!manualTitle.trim() || !manualText.trim()) return;
        await apiClient.createManualCandidate({
          title: manualTitle.trim(),
          originalText: manualText.trim(),
          sourceName: manualSource.trim() || "Nhập thủ công",
          category: "tinh-yeu",
          autoScore: true,
        });
        setManualTitle("");
        setManualText("");
        toast.success(
          "Đã lưu câu chuyện nhập tay",
          "Bài viết đã được đẩy sang hàng đợi AI chấm điểm",
        );
        await onCollected();
      }
    } catch (err) {
      toast.fromError(err, "Thu thập thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="sc-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
        <div>
          <EyebrowLabel index="QUICK">
            THU THẬP NHANH &amp; NHẬP TRUYỆN TAY
          </EyebrowLabel>
          <p className="mt-1 text-xs text-ink-secondary">
            Test 1 link RSS, dán link bài báo lẻ hoặc dán trực tiếp câu chuyện
            từ Facebook/Threads để AI chấm điểm chung.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          {[
            { key: "rss", label: "Test RSS" },
            { key: "url", label: "Link bài viết" },
            { key: "manual", label: "+ Nhập tay" },
          ].map((tab) => {
            const active = mode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setMode(tab.key as typeof mode)}
                className={`border-b-2 pb-1 font-medium transition ${
                  active
                    ? "border-vermilion text-ink"
                    : "border-transparent text-ink-muted hover:text-ink-secondary"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
        {mode === "rss" && (
          <div className="flex flex-wrap gap-2">
            <input
              type="url"
              value={rssUrl}
              onChange={(e) => setRssUrl(e.target.value)}
              placeholder="https://vnexpress.net/rss/tam-su.rss"
              className="min-w-[260px] flex-1 rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs text-ink outline-none focus:border-vermilion"
            />
            <StudioButton type="submit" size="sm" disabled={submitting}>
              {submitting ? "Đang lấy bài..." : "Chạy thử"}
            </StudioButton>
          </div>
        )}

        {mode === "url" && (
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={singleUrl}
              onChange={(e) => setSingleUrl(e.target.value)}
              placeholder="Dán 1 hoặc nhiều link bài báo (cách nhau bằng dấu phẩy)"
              className="min-w-[260px] flex-1 rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs text-ink outline-none focus:border-vermilion"
            />
            <StudioButton type="submit" size="sm" disabled={submitting}>
              {submitting ? "Đang bóc bài..." : "Chạy thử"}
            </StudioButton>
          </div>
        )}

        {mode === "manual" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Tiêu đề câu chuyện..."
                className="min-w-[240px] flex-1 rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs text-ink outline-none focus:border-vermilion"
              />
              <input
                type="text"
                value={manualSource}
                onChange={(e) => setManualSource(e.target.value)}
                placeholder="Nguồn (VD: Facebook Confession, Threads...)"
                className="w-56 rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs text-ink outline-none focus:border-vermilion"
              />
            </div>
            <textarea
              rows={4}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Dán hoặc gõ nội dung câu chuyện ngắn tại đây (tối thiểu 20 ký tự)..."
              className="w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs leading-relaxed text-ink outline-none focus:border-vermilion"
            />
            <div className="flex justify-end">
              <StudioButton
                type="submit"
                size="sm"
                disabled={
                  submitting || !manualTitle.trim() || !manualText.trim()
                }
              >
                {submitting ? "Đang lưu..." : "Lưu & Chấm điểm AI"}
              </StudioButton>
            </div>
          </div>
        )}
      </form>
    </section>
  );
}
