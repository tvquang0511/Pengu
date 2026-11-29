"use client";

import { useCallback, useEffect, useState } from "react";
import type { DiscoverySourceResponseDto } from "@storycanvas/contracts";
import { apiClient } from "@/lib/api";

interface SourcesManagerProps {
  onCollected?: (summaryMessage: string) => void | Promise<void>;
}

export function SourcesManager({ onCollected }: SourcesManagerProps) {
  const [sources, setSources] = useState<DiscoverySourceResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newFeedUrl, setNewFeedUrl] = useState("");
  const [newCategory, setNewCategory] = useState("tinh-yeu");
  const [creating, setCreating] = useState(false);

  const loadSources = useCallback(async () => {
    try {
      setError(null);
      const data = await apiClient.getDiscoverySources();
      setSources(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải danh sách nguồn");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const handleToggleEnabled = async (source: DiscoverySourceResponseDto) => {
    try {
      setError(null);
      const updated = await apiClient.updateDiscoverySource(source.id, {
        isEnabled: !source.isEnabled,
      });
      setSources((prev) =>
        prev.map((item) => (item.id === source.id ? updated : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi cập nhật nguồn");
    }
  };

  const handleRunSource = async (source: DiscoverySourceResponseDto) => {
    setRunningId(source.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.runDiscoverySource(source.id);
      const msg = `Quét "${source.name}": thêm ${res.collectedCount} bài mới, bỏ qua ${res.skippedDuplicates} trùng, lọc ${res.filteredOutCount} bài rác.`;
      setNotice(msg);
      await loadSources();
      await onCollected?.(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quét nguồn thất bại");
    } finally {
      setRunningId(null);
    }
  };

  const handleRunAll = async () => {
    setRunningAll(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiClient.runAllDiscoverySources();
      const msg = `Đã quét ${res.sourcesRun} nguồn: thêm ${res.totalCollected} bài tâm sự mới (${res.totalSkippedDuplicates} bài trùng).`;
      setNotice(msg);
      await loadSources();
      await onCollected?.(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quét tất cả nguồn thất bại");
    } finally {
      setRunningAll(false);
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newFeedUrl.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiClient.createDiscoverySource({
        name: newName.trim(),
        type: "RSS",
        category: newCategory,
        fetchFullArticle: true,
        autoScore: true,
        config: {
          feedUrl: newFeedUrl.trim(),
          limit: 10,
        },
      });
      setNewName("");
      setNewFeedUrl("");
      setNotice(`Đã thêm nguồn "${newName.trim()}".`);
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể thêm nguồn mới");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteSource = async (source: DiscoverySourceResponseDto) => {
    try {
      setError(null);
      await apiClient.deleteDiscoverySource(source.id);
      setSources((prev) => prev.filter((s) => s.id !== source.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xóa nguồn");
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-indigo-950 dark:text-indigo-200">
            Kho Nguồn Tâm Sự Đã Lưu (Tự động lấy trọn bài dài bằng Readability)
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Quản lý sẵn các chuyên mục báo Tâm sự Việt Nam — bấm 1 nút để quét, khử trùng 3 lớp và chấm điểm AI.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRunAll()}
          disabled={runningAll || sources.length === 0}
          className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {runningAll ? "Đang quét tất cả..." : "Quét tất cả nguồn đang bật"}
        </button>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {loading ? (
        <p className="mt-3 text-xs text-zinc-500">Đang tải danh sách nguồn...</p>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          {sources.map((source) => {
            const feedUrl =
              typeof source.config?.feedUrl === "string"
                ? source.config.feedUrl
                : "";
            return (
              <div
                key={source.id}
                className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {source.name}
                    </span>
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {source.type}
                    </span>
                  </div>
                  {feedUrl && (
                    <p className="mt-1 truncate text-[11px] text-zinc-500" title={feedUrl}>
                      {feedUrl}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-zinc-500">
                    <span>Đã thu: {source.totalCollected} bài</span>
                    <span>•</span>
                    <span>{source.fetchFullArticle ? "Full bài" : "Tóm tắt"}</span>
                  </div>
                  {source.lastError && (
                    <p className="mt-1 truncate text-[11px] text-red-500" title={source.lastError}>
                      Lỗi gần nhất: {source.lastError}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => void handleToggleEnabled(source)}
                    className={`rounded px-2 py-1 text-[11px] font-medium ${
                      source.isEnabled
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                        : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    {source.isEnabled ? "Đang bật" : "Đang tắt"}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleRunSource(source)}
                      disabled={runningId === source.id || runningAll}
                      className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                    >
                      {runningId === source.id ? "Đang quét..." : "Quét ngay"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSource(source)}
                      className="rounded px-1.5 py-1 text-[11px] text-zinc-400 hover:text-red-600"
                      title="Xóa nguồn"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <form
        onSubmit={handleCreateSource}
        className="mt-3 flex flex-wrap items-center gap-2 border-t border-indigo-100 pt-3 dark:border-indigo-900/50"
      >
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Tên nguồn mới (VD: Phụ Nữ Online - Tâm sự)"
          className="min-w-[200px] flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
        />
        <input
          type="url"
          value={newFeedUrl}
          onChange={(e) => setNewFeedUrl(e.target.value)}
          placeholder="https://.../rss/tam-su.rss"
          className="min-w-[240px] flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
        />
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
        >
          <option value="tinh-yeu">Tình yêu / Hoàn cảnh</option>
          <option value="gia-dinh">Gia đình</option>
          <option value="doi-thuong">Đời thường</option>
          <option value="cong-so">Công sở</option>
        </select>
        <button
          type="submit"
          disabled={creating || !newName.trim() || !newFeedUrl.trim()}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
        >
          {creating ? "Đang lưu..." : "+ Thêm nguồn RSS"}
        </button>
      </form>
    </div>
  );
}
