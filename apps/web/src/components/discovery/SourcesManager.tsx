"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import type { DiscoverySourceResponseDto } from "@/types/api";
import { apiClient } from "@/lib/api";

interface SourcesManagerProps {
  onCollected?: () => void | Promise<void>;
}

export function SourcesManager({ onCollected }: SourcesManagerProps) {
  const toast = useToast();
  const [sources, setSources] = useState<DiscoverySourceResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);

  // Add new source form
  const [newName, setNewName] = useState("");
  const [newFeedUrl, setNewFeedUrl] = useState("");
  const [newCategory, setNewCategory] = useState("tinh-yeu");
  const [creating, setCreating] = useState(false);

  // Edit existing source state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editFeedUrl, setEditFeedUrl] = useState("");
  const [editLimit, setEditLimit] = useState(10);
  const [editCategory, setEditCategory] = useState("tinh-yeu");
  const [editFetchFull, setEditFetchFull] = useState(true);
  const [editAutoScore, setEditAutoScore] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadSources = useCallback(async () => {
    try {
      const data = await apiClient.getDiscoverySources();
      setSources(data);
    } catch (err) {
      toast.fromError(err, "Không thể tải danh sách nguồn");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const startEdit = (source: DiscoverySourceResponseDto) => {
    setEditingId(source.id);
    setEditName(source.name);
    setEditFeedUrl(
      typeof source.config?.feedUrl === "string" ? source.config.feedUrl : "",
    );
    setEditLimit(
      typeof source.config?.limit === "number" ? source.config.limit : 10,
    );
    setEditCategory(source.category || "tinh-yeu");
    setEditFetchFull(source.fetchFullArticle);
    setEditAutoScore(source.autoScore);
  };

  const handleSaveEdit = async (source: DiscoverySourceResponseDto) => {
    setSavingEdit(true);
    try {
      const updated = await apiClient.updateDiscoverySource(source.id, {
        name: editName.trim() || source.name,
        category: editCategory,
        fetchFullArticle: editFetchFull,
        autoScore: editAutoScore,
        config: {
          ...source.config,
          ...(editFeedUrl.trim() ? { feedUrl: editFeedUrl.trim() } : {}),
          limit: Math.max(1, Math.min(30, Number(editLimit) || 10)),
        },
      });
      setSources((prev) =>
        prev.map((item) => (item.id === source.id ? updated : item)),
      );
      setEditingId(null);
      toast.success(`Đã cập nhật nguồn "${updated.name}"`);
    } catch (err) {
      toast.fromError(err, "Lỗi lưu cấu hình nguồn");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleEnabled = async (source: DiscoverySourceResponseDto) => {
    try {
      const updated = await apiClient.updateDiscoverySource(source.id, {
        isEnabled: !source.isEnabled,
      });
      setSources((prev) =>
        prev.map((item) => (item.id === source.id ? updated : item)),
      );
      toast.info(
        updated.isEnabled
          ? `Đã bật nguồn "${updated.name}"`
          : `Đã tắt nguồn "${updated.name}"`,
      );
    } catch (err) {
      toast.fromError(err, "Lỗi cập nhật nguồn");
    }
  };

  const handleRunSource = async (source: DiscoverySourceResponseDto) => {
    setRunningId(source.id);
    try {
      const res = await apiClient.runDiscoverySource(source.id);
      const desc = `Bỏ qua ${res.skippedDuplicates} trùng • Lọc ${res.filteredOutCount} bài rác`;
      if (res.collectedCount > 0) {
        toast.success(`Quét "${source.name}": +${res.collectedCount} bài mới`, desc);
      } else {
        toast.info(`Quét "${source.name}": không có bài mới`, desc);
      }
      await loadSources();
      await onCollected?.();
    } catch (err) {
      toast.fromError(err, `Quét nguồn "${source.name}" thất bại`);
    } finally {
      setRunningId(null);
    }
  };

  const handleRunAll = async () => {
    setRunningAll(true);
    try {
      const res = await apiClient.runAllDiscoverySources();
      const failedCount = res.summaries.filter((s) => s.status === "FAILED").length;
      if (failedCount > 0) {
        toast.warning(
          `Đã quét ${res.sourcesRun} nguồn: +${res.totalCollected} bài mới (${failedCount} nguồn lỗi)`,
          `Bỏ qua ${res.totalSkippedDuplicates} bài trùng`,
        );
      } else if (res.totalCollected > 0) {
        toast.success(
          `Đã quét ${res.sourcesRun} nguồn: +${res.totalCollected} bài mới`,
          `Bỏ qua ${res.totalSkippedDuplicates} bài trùng`,
        );
      } else {
        toast.info(
          `Đã quét ${res.sourcesRun} nguồn: không có bài mới`,
          `Bỏ qua ${res.totalSkippedDuplicates} bài trùng`,
        );
      }
      await loadSources();
      await onCollected?.();
    } catch (err) {
      toast.fromError(err, "Quét tất cả nguồn thất bại");
    } finally {
      setRunningAll(false);
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newFeedUrl.trim()) return;
    setCreating(true);
    try {
      const name = newName.trim();
      await apiClient.createDiscoverySource({
        name,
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
      toast.success(`Đã thêm nguồn "${name}"`);
      await loadSources();
    } catch (err) {
      toast.fromError(err, "Không thể thêm nguồn mới");
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteSource = async (source: DiscoverySourceResponseDto) => {
    if (!window.confirm(`Xóa nguồn "${source.name}"?`)) return;
    try {
      await apiClient.deleteDiscoverySource(source.id);
      setSources((prev) => prev.filter((s) => s.id !== source.id));
      toast.success(`Đã xóa nguồn "${source.name}"`);
    } catch (err) {
      toast.fromError(err, "Không thể xóa nguồn");
    }
  };

  return (
    <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-indigo-950 dark:text-indigo-200">
            Kho Nguồn Đã Lưu (Tự động lấy trọn bài dài bằng Readability)
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Quản lý, chỉnh sửa cấu hình từng nguồn — bấm 1 nút để quét, khử trùng 3 lớp và chấm điểm AI.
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

      {loading ? (
        <p className="mt-3 text-xs text-zinc-500">Đang tải danh sách nguồn...</p>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          {sources.map((source) => {
            const feedUrl =
              typeof source.config?.feedUrl === "string"
                ? source.config.feedUrl
                : "";
            const limit =
              typeof source.config?.limit === "number"
                ? source.config.limit
                : 10;
            const isEditing = editingId === source.id;

            return (
              <div
                key={source.id}
                className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                      placeholder="Tên nguồn"
                    />
                    <input
                      type="url"
                      value={editFeedUrl}
                      onChange={(e) => setEditFeedUrl(e.target.value)}
                      className="w-full rounded border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                      placeholder="RSS Feed URL"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={editLimit}
                        onChange={(e) => setEditLimit(Number(e.target.value))}
                        className="w-16 rounded border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                        title="Số bài mỗi lần quét"
                      />
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="flex-1 rounded border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                      >
                        <option value="tinh-yeu">Tình yêu</option>
                        <option value="gia-dinh">Gia đình</option>
                        <option value="doi-thuong">Đời thường</option>
                        <option value="cong-so">Công sở</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px]">
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={editFetchFull}
                          onChange={(e) => setEditFetchFull(e.target.checked)}
                        />
                        Full bài
                      </label>
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={editAutoScore}
                          onChange={(e) => setEditAutoScore(e.target.checked)}
                        />
                        Tự chấm AI
                      </label>
                    </div>
                    <div className="flex justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded border border-zinc-300 px-2 py-1 text-[11px]"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => void handleSaveEdit(source)}
                        className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        {savingEdit ? "Đang lưu..." : "Lưu"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {source.name}
                        </span>
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                          {source.type} • {limit} bài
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
                        <span>•</span>
                        <span>{source.autoScore ? "Auto AI" : "Không AI"}</span>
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
                          onClick={() => startEdit(source)}
                          className="rounded px-1.5 py-1 text-[11px] text-zinc-500 hover:text-indigo-600"
                        >
                          Sửa
                        </button>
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
                  </>
                )}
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
