"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import { StudioButton } from "@/shared/ui/primitives";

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
    <section className="sc-panel p-4">
      <h2>Thu thập nhanh</h2>
      <div className="mt-2 flex flex-wrap gap-5 border-b border-hairline">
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
              aria-pressed={active}
              onClick={() => setMode(tab.key as typeof mode)}
              className={`-mb-px min-h-11 border-b-2 px-1 transition ${
                active
                  ? "border-vermilion text-ink"
                  : "border-transparent text-ink-secondary hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="mt-3 flex flex-wrap items-start gap-2"
      >
        {mode === "rss" && (
          <>
            <input
              type="url"
              value={rssUrl}
              onChange={(e) => setRssUrl(e.target.value)}
              placeholder="https://vnexpress.net/rss/tam-su.rss"
              className="min-w-0 grow basis-56 font-mono"
            />
            <StudioButton
              type="submit"
              variant="secondary"
              disabled={submitting}
            >
              {submitting ? "Đang đọc RSS..." : "Thử đọc RSS"}
            </StudioButton>
          </>
        )}

        {mode === "url" && (
          <>
            <input
              type="text"
              value={singleUrl}
              onChange={(e) => setSingleUrl(e.target.value)}
              placeholder="Dán 1 hoặc nhiều link bài báo (cách nhau bằng dấu phẩy)"
              className="min-w-0 grow basis-56 font-mono"
            />
            <StudioButton
              type="submit"
              variant="secondary"
              disabled={submitting}
            >
              {submitting ? "Đang bóc bài..." : "Đọc bài viết"}
            </StudioButton>
          </>
        )}

        {mode === "manual" && (
          <div className="grid w-full gap-3">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Tiêu đề câu chuyện..."
                className="min-w-[240px] flex-1"
              />
              <input
                type="text"
                value={manualSource}
                onChange={(e) => setManualSource(e.target.value)}
                placeholder="Nguồn (VD: Facebook Confession...)"
                className="w-64"
              />
            </div>
            <textarea
              rows={4}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Dán toàn văn câu chuyện (tối thiểu 20 ký tự)..."
              className="w-full"
            />
            <StudioButton
              type="submit"
              className="justify-self-start"
              disabled={submitting || !manualTitle.trim() || !manualText.trim()}
            >
              {submitting ? "Đang lưu..." : "Thêm vào hộp duyệt"}
            </StudioButton>
          </div>
        )}
      </form>
    </section>
  );
}
