"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";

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
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">
            Thu thập nhanh &amp; Nhập truyện tay
          </h3>
          <p className="text-xs text-zinc-500">
            Test 1 link RSS, dán link bài báo lẻ, hoặc dán trực tiếp câu chuyện từ Facebook/Threads để AI chấm điểm chung.
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-xs dark:bg-zinc-800">
          <button
            type="button"
            onClick={() => setMode("rss")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              mode === "rss"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                : "text-zinc-500"
            }`}
          >
            Test RSS Feed
          </button>
          <button
            type="button"
            onClick={() => setMode("url")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              mode === "url"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                : "text-zinc-500"
            }`}
          >
            Test Link bài viết
          </button>
          <button
            type="button"
            onClick={() => setMode("manual")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              mode === "manual"
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                : "text-zinc-500"
            }`}
          >
            + Nhập truyện tay
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 space-y-2">
        {mode === "rss" && (
          <div className="flex flex-wrap gap-2">
            <input
              type="url"
              value={rssUrl}
              onChange={(e) => setRssUrl(e.target.value)}
              placeholder="https://vnexpress.net/rss/tam-su.rss"
              className="min-w-[260px] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
            />
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {submitting ? "Đang lấy bài..." : "Chạy thử"}
            </button>
          </div>
        )}

        {mode === "url" && (
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={singleUrl}
              onChange={(e) => setSingleUrl(e.target.value)}
              placeholder="Dán 1 hoặc nhiều link bài báo (cách nhau bằng dấu phẩy)"
              className="min-w-[260px] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
            />
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {submitting ? "Đang bóc bài..." : "Chạy thử"}
            </button>
          </div>
        )}

        {mode === "manual" && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Tiêu đề câu chuyện..."
                className="min-w-[240px] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
              <input
                type="text"
                value={manualSource}
                onChange={(e) => setManualSource(e.target.value)}
                placeholder="Nguồn (VD: Facebook Confession, Threads...)"
                className="w-56 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
            <textarea
              rows={4}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Dán hoặc gõ nội dung câu chuyện ngắn tại đây (tối thiểu 20 ký tự)..."
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || !manualTitle.trim() || !manualText.trim()}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? "Đang lưu..." : "Lưu & Chấm điểm AI"}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
