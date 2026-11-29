"use client";

import { useState } from "react";
import { apiClient } from "@/lib/api";

interface QuickCollectBarProps {
  onCollected: (message: string) => void | Promise<void>;
}

export function QuickCollectBar({ onCollected }: QuickCollectBarProps) {
  const [mode, setMode] = useState<"rss" | "url">("rss");
  const [rssUrl, setRssUrl] = useState("https://vnexpress.net/rss/tam-su.rss");
  const [singleUrl, setSingleUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === "rss") {
        if (!rssUrl.trim()) return;
        const res = await apiClient.collectFromRss({
          feedUrl: rssUrl.trim(),
          limit: 5,
          autoScore: true,
        });
        await onCollected(
          `Test RSS xong: thêm ${res.collectedCount} bài mới, bỏ qua ${res.skippedDuplicates} bài trùng.`,
        );
      } else {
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
        await onCollected(
          `Test URL xong: thêm ${res.collectedCount} bài mới, bỏ qua ${res.skippedDuplicates} bài trùng.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Thu thập thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Test thu thập nhanh 1 lần</h3>
          <p className="text-xs text-zinc-500">
            Dùng để kiểm tra trực tiếp bộ bóc bài Readability với 1 link RSS hoặc 1 link bài báo bất kỳ mà không cần lưu nguồn.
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
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap gap-2">
        {mode === "rss" ? (
          <input
            type="url"
            value={rssUrl}
            onChange={(e) => setRssUrl(e.target.value)}
            placeholder="https://vnexpress.net/rss/tam-su.rss"
            className="min-w-[260px] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          />
        ) : (
          <input
            type="text"
            value={singleUrl}
            onChange={(e) => setSingleUrl(e.target.value)}
            placeholder="Dán 1 hoặc nhiều link bài báo (cách nhau bằng dấu phẩy)"
            className="min-w-[260px] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          />
        )}
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {submitting ? "Đang lấy bài..." : "Chạy thử"}
        </button>
      </form>

      {error && (
        <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>
      )}
    </div>
  );
}
