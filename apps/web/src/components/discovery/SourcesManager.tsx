"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import {
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";
import type { DiscoverySourceResponseDto } from "@/types/api";

interface SourcesManagerProps {
  onCollected?: () => void | Promise<void>;
}

export function SourcesManager({ onCollected }: SourcesManagerProps) {
  const toast = useToast();
  const [sources, setSources] = useState<DiscoverySourceResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);

  const [newName, setNewName] = useState("");
  const [newFeedUrl, setNewFeedUrl] = useState("");
  const [newCategory, setNewCategory] = useState("tinh-yeu");
  const [creating, setCreating] = useState(false);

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
      toast.success(`Đã cập nhật nguồn "${updated.name}".`);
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
      const desc = `Bỏ qua ${res.skippedDuplicates} trùng · Lọc ${res.filteredOutCount} bài rác`;
      if (res.collectedCount > 0) {
        toast.success(
          `Quét "${source.name}": +${res.collectedCount} bài mới`,
          desc,
        );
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
      const failedCount = res.summaries.filter(
        (s) => s.status === "FAILED",
      ).length;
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
      toast.success(`Đã thêm nguồn "${name}".`);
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
      toast.success(`Đã xóa nguồn "${source.name}".`);
    } catch (err) {
      toast.fromError(err, "Không thể xóa nguồn");
    }
  };

  return (
    <section className="sc-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
        <div>
          <EyebrowLabel index="FEEDS">
            KHO NGUỒN ĐÃ LƯU (READABILITY + KHỬ TRÙNG 3 LỚP)
          </EyebrowLabel>
          <p className="mt-1 text-xs text-ink-secondary">
            Quản lý danh sách RSS, cấu hình số bài mỗi lượt và quét tự động kèm
            chấm điểm AI.
          </p>
        </div>
        <StudioButton
          size="sm"
          onClick={() => void handleRunAll()}
          disabled={runningAll || sources.length === 0}
        >
          {runningAll ? "Đang quét tất cả..." : "Quét tất cả nguồn đang bật"}
        </StudioButton>
      </div>

      {loading ? (
        <p className="mt-4 font-mono text-xs text-ink-muted">
          Đang tải danh sách nguồn...
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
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
                className="flex flex-col justify-between border border-hairline bg-canvas p-3.5 text-xs"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
                      placeholder="Tên nguồn"
                    />
                    <input
                      type="url"
                      value={editFeedUrl}
                      onChange={(e) => setEditFeedUrl(e.target.value)}
                      className="w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-vermilion"
                      placeholder="RSS Feed URL"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={editLimit}
                        onChange={(e) => setEditLimit(Number(e.target.value))}
                        className="w-16 rounded border border-line-strong bg-surface px-2 py-1 font-mono text-xs text-ink outline-none"
                        title="Số bài mỗi lần quét"
                      />
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="flex-1 rounded border border-line-strong bg-surface px-2 py-1 text-xs text-ink outline-none"
                      >
                        <option value="tinh-yeu">Tình yêu</option>
                        <option value="gia-dinh">Gia đình</option>
                        <option value="doi-thuong">Đời thường</option>
                        <option value="cong-so">Công sở</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] text-ink-secondary">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editFetchFull}
                          onChange={(e) => setEditFetchFull(e.target.checked)}
                          className="accent-[var(--accent-vermilion)]"
                        />
                        Full bài
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editAutoScore}
                          onChange={(e) => setEditAutoScore(e.target.checked)}
                          className="accent-[var(--accent-vermilion)]"
                        />
                        Tự chấm AI
                      </label>
                    </div>
                    <div className="flex justify-end gap-1.5 pt-1">
                      <StudioButton
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingId(null)}
                      >
                        Hủy
                      </StudioButton>
                      <StudioButton
                        size="sm"
                        disabled={savingEdit}
                        onClick={() => void handleSaveEdit(source)}
                      >
                        {savingEdit ? "Đang lưu..." : "Lưu"}
                      </StudioButton>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-ink">
                          {source.name}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] uppercase text-ink-muted">
                          {source.type} · {limit}
                        </span>
                      </div>
                      {feedUrl && (
                        <p
                          className="mt-1 truncate font-mono text-[10px] text-ink-muted"
                          title={feedUrl}
                        >
                          {feedUrl}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-2 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-secondary">
                        <span>Đã thu: {source.totalCollected}</span>
                        <span>·</span>
                        <span>
                          {source.fetchFullArticle ? "Full" : "Tóm tắt"}
                        </span>
                        <span>·</span>
                        <span>{source.autoScore ? "Auto AI" : "No AI"}</span>
                      </div>
                      {source.lastError && (
                        <p
                          className="mt-1.5 truncate text-[11px] text-[var(--status-danger)]"
                          title={source.lastError}
                        >
                          Lỗi: {source.lastError}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-hairline pt-2.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleEnabled(source)}
                      >
                        <StatusPill tone={source.isEnabled ? "ok" : "neutral"}>
                          {source.isEnabled ? "Bật" : "Tắt"}
                        </StatusPill>
                      </button>
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.08em]">
                        <button
                          type="button"
                          onClick={() => startEdit(source)}
                          className="text-ink-muted hover:text-ink"
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRunSource(source)}
                          disabled={runningId === source.id || runningAll}
                          className="text-vermilion hover:underline disabled:opacity-40"
                        >
                          {runningId === source.id ? "Quét..." : "Quét"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSource(source)}
                          className="text-ink-muted hover:text-[var(--status-danger)]"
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
        onSubmit={(e) => void handleCreateSource(e)}
        className="mt-4 flex flex-wrap items-center gap-2 border-t border-hairline pt-4"
      >
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Tên nguồn mới (VD: Phụ Nữ Online - Tâm sự)"
          className="min-w-[200px] flex-1 rounded-md border border-line-strong bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
        />
        <input
          type="url"
          value={newFeedUrl}
          onChange={(e) => setNewFeedUrl(e.target.value)}
          placeholder="https://.../rss/tam-su.rss"
          className="min-w-[240px] flex-1 rounded-md border border-line-strong bg-canvas px-3 py-1.5 font-mono text-xs text-ink outline-none focus:border-vermilion"
        />
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          className="rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
        >
          <option value="tinh-yeu">Tình yêu / Hoàn cảnh</option>
          <option value="gia-dinh">Gia đình</option>
          <option value="doi-thuong">Đời thường</option>
          <option value="cong-so">Công sở</option>
        </select>
        <StudioButton
          type="submit"
          variant="secondary"
          size="sm"
          disabled={creating || !newName.trim() || !newFeedUrl.trim()}
        >
          {creating ? "Đang lưu..." : "+ Thêm nguồn RSS"}
        </StudioButton>
      </form>
    </section>
  );
}
