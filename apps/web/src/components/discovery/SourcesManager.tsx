"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { penguReact } from "@/components/brand/pengu-bus";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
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
  const [typeFilter, setTypeFilter] = useState<string>("ALL");

  const [newType, setNewType] = useState<"RSS" | "REDDIT">("RSS");
  const [newName, setNewName] = useState("");
  const [newFeedUrl, setNewFeedUrl] = useState("");
  const [newSubreddit, setNewSubreddit] = useState("");
  const [newMinUpvotes, setNewMinUpvotes] = useState(100);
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
    penguReact("COLLECT_RUNNING");
    try {
      const res = await apiClient.runDiscoverySource(source.id);
      const desc = `Bỏ qua ${res.skippedDuplicates} trùng · Lọc ${res.filteredOutCount} bài rác`;
      if (res.collectedCount > 0) {
        toast.success(
          `Quét "${source.name}": +${res.collectedCount} bài mới`,
          desc,
        );
        penguReact("COLLECT_DONE", { count: res.collectedCount });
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
    penguReact("COLLECT_RUNNING");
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
        if (res.totalCollected > 0) {
          penguReact("COLLECT_DONE", { count: res.totalCollected });
        }
      } else if (res.totalCollected > 0) {
        toast.success(
          `Đã quét ${res.sourcesRun} nguồn: +${res.totalCollected} bài mới`,
          `Bỏ qua ${res.totalSkippedDuplicates} bài trùng`,
        );
        penguReact("COLLECT_DONE", { count: res.totalCollected });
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
    if (!newName.trim()) return;
    if (newType === "RSS" && !newFeedUrl.trim()) return;
    if (newType === "REDDIT" && !newSubreddit.trim()) return;
    setCreating(true);
    try {
      const name = newName.trim();
      if (newType === "REDDIT") {
        await apiClient.createDiscoverySource({
          name,
          type: "REDDIT",
          category: newCategory,
          language: "en",
          fetchFullArticle: false,
          autoScore: true,
          config: {
            subreddit: newSubreddit.trim().replace(/^\/?r\//i, ""),
            sort: "top",
            timeRange: "week",
            limit: 10,
            minUpvotes: Math.max(0, Number(newMinUpvotes) || 100),
            minLength: 250,
            localizeToVi: true,
          },
        });
        setNewSubreddit("");
      } else {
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
        setNewFeedUrl("");
      }
      setNewName("");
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

  const typeTabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sources) {
      const key = (s.type || "RSS").toUpperCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const baseTypes = ["RSS", "REDDIT"];
    const extraTypes = Array.from(counts.keys())
      .filter((t) => !baseTypes.includes(t))
      .sort();

    return [
      { id: "ALL", label: "ALL", count: sources.length },
      ...[...baseTypes, ...extraTypes].map((t) => ({
        id: t,
        label: t,
        count: counts.get(t) ?? 0,
      })),
    ];
  }, [sources]);

  const filteredSources = useMemo(() => {
    if (typeFilter === "ALL") return sources;
    return sources.filter(
      (s) => (s.type || "RSS").toUpperCase() === typeFilter,
    );
  }, [sources, typeFilter]);

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <EyebrowLabel index="FEEDS">KHO NGUỒN</EyebrowLabel>
          <h2 className="mt-1">Nguồn đã lưu</h2>
        </div>
        <StudioButton
          onClick={() => void handleRunAll()}
          disabled={runningAll || sources.length === 0}
        >
          {runningAll ? "Đang quét tất cả..." : "Quét tất cả nguồn"}
        </StudioButton>
      </div>

      {/* Filter tabs: ALL / RSS / REDDIT / ... */}
      {!loading && (
        <div
          role="tablist"
          aria-label="Lọc nguồn theo loại"
          className="mb-4 flex flex-wrap gap-x-6 border-b border-hairline"
        >
          {typeTabs.map((tab) => {
            const active = typeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTypeFilter(tab.id)}
                className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 text-sm transition ${
                  active
                    ? "border-vermilion font-semibold text-ink"
                    : "border-transparent text-ink-secondary hover:text-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-xs ${
                    active ? "text-vermilion" : "text-ink-muted"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <p className="font-mono text-ink-secondary">
          Đang tải danh sách nguồn...
        </p>
      ) : filteredSources.length === 0 ? (
        <div className="sc-panel p-6 text-center text-sm text-ink-secondary">
          Chưa có nguồn nào trong mục <strong className="text-ink">{typeFilter}</strong>.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {filteredSources.map((source) => {
            const feedUrl =
              typeof source.config?.feedUrl === "string"
                ? source.config.feedUrl
                : "";
            const isEditing = editingId === source.id;

            return (
              <article
                key={source.id}
                className="sc-panel grid min-w-0 gap-2.5 p-4"
              >
                {isEditing ? (
                  <div className="grid gap-2.5">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Tên nguồn"
                      className="w-full"
                    />
                    <input
                      type="url"
                      value={editFeedUrl}
                      onChange={(e) => setEditFeedUrl(e.target.value)}
                      placeholder="RSS Feed URL"
                      className="w-full font-mono"
                    />
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={editLimit}
                        onChange={(e) => setEditLimit(Number(e.target.value))}
                        className="w-20 font-mono"
                        title="Số bài mỗi lần quét"
                      />
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="flex-1"
                      >
                        <option value="tinh-yeu">Tình yêu</option>
                        <option value="gia-dinh">Gia đình</option>
                        <option value="doi-thuong">Đời thường</option>
                        <option value="cong-so">Công sở</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-4">
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={editFetchFull}
                          onChange={(e) => setEditFetchFull(e.target.checked)}
                          className="accent-[var(--accent)]"
                        />
                        <span>Full bài</span>
                      </label>
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={editAutoScore}
                          onChange={(e) => setEditAutoScore(e.target.checked)}
                          className="accent-[var(--accent)]"
                        />
                        <span>Tự chấm AI</span>
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <StudioButton
                        variant="secondary"
                        onClick={() => setEditingId(null)}
                      >
                        Hủy
                      </StudioButton>
                      <StudioButton
                        disabled={savingEdit}
                        onClick={() => void handleSaveEdit(source)}
                      >
                        {savingEdit ? "Đang lưu..." : "Lưu nguồn"}
                      </StudioButton>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-ink">
                        {source.name}
                      </h3>
                      <button
                        type="button"
                        aria-pressed={source.isEnabled}
                        onClick={() => void handleToggleEnabled(source)}
                        className="inline-flex min-h-11 items-center rounded-full border border-hairline px-3.5 font-semibold transition hover:bg-canvas"
                      >
                        <span
                          className={
                            source.isEnabled
                              ? "text-[var(--status-ok)]"
                              : "text-ink-secondary"
                          }
                        >
                          {source.isEnabled ? "Bật" : "Tắt"}
                        </span>
                      </button>
                    </div>

                    {feedUrl ? (
                      <p className="break-all font-mono text-xs text-ink-secondary">
                        {feedUrl}
                      </p>
                    ) : source.type === "REDDIT" &&
                      typeof source.config?.subreddit === "string" ? (
                      <p className="break-all font-mono text-xs text-ink-secondary">
                        r/{source.config.subreddit} ·{" "}
                        {String(source.config.sort ?? "top")}/
                        {String(source.config.timeRange ?? "week")} · ↑
                        {String(source.config.minUpvotes ?? 100)}+
                        {source.config.localizeToVi !== false
                          ? " · Tự Việt hóa"
                          : ""}
                      </p>
                    ) : null}

                    <div className="text-xs text-ink-secondary">
                      Đã thu: {source.totalCollected} bài ·{" "}
                      {source.fetchFullArticle ? "Full bài" : "Tóm tắt"} ·{" "}
                      {source.autoScore ? "Auto AI" : "No AI"}
                    </div>

                    {source.lastError && (
                      <p className="truncate text-xs text-[var(--status-danger)]">
                        Lỗi: {source.lastError}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <StudioButton
                        variant="secondary"
                        onClick={() => startEdit(source)}
                      >
                        Sửa
                      </StudioButton>
                      <StudioButton
                        variant="secondary"
                        disabled={runningId === source.id || runningAll}
                        onClick={() => void handleRunSource(source)}
                      >
                        {runningId === source.id ? "Quét..." : "Quét"}
                      </StudioButton>
                      <StudioButton
                        variant="secondary"
                        onClick={() => void handleDeleteSource(source)}
                      >
                        Xóa
                      </StudioButton>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Inline Add RSS / Reddit Form */}
      <form
        onSubmit={(e) => void handleCreateSource(e)}
        className="sc-panel mt-3 flex flex-wrap gap-2 p-3"
      >
        <select
          value={newType}
          onChange={(e) => setNewType(e.target.value as "RSS" | "REDDIT")}
          className="font-mono"
        >
          <option value="RSS">RSS</option>
          <option value="REDDIT">REDDIT</option>
        </select>
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={
            newType === "REDDIT" ? "Tên nguồn (VD: Reddit - Unsent)" : "Tên nguồn"
          }
          className="w-full sm:w-48"
        />
        {newType === "RSS" ? (
          <input
            type="url"
            value={newFeedUrl}
            onChange={(e) => setNewFeedUrl(e.target.value)}
            placeholder="Địa chỉ RSS (https://...)"
            className="min-w-0 flex-1 basis-48 font-mono"
          />
        ) : (
          <>
            <input
              type="text"
              value={newSubreddit}
              onChange={(e) => setNewSubreddit(e.target.value)}
              placeholder="Subreddit (VD: unsentletters, BreakUps)"
              className="min-w-0 flex-1 basis-44 font-mono"
            />
            <input
              type="number"
              min={0}
              value={newMinUpvotes}
              onChange={(e) => setNewMinUpvotes(Number(e.target.value))}
              placeholder="Min upvotes"
              title="Số upvote tối thiểu"
              className="w-28 font-mono"
            />
          </>
        )}
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
        >
          <option value="tinh-yeu">Tình yêu</option>
          <option value="gia-dinh">Gia đình</option>
          <option value="doi-thuong">Đời thường</option>
          <option value="cong-so">Công sở</option>
        </select>
        <StudioButton
          type="submit"
          variant="secondary"
          disabled={
            creating ||
            !newName.trim() ||
            (newType === "RSS" ? !newFeedUrl.trim() : !newSubreddit.trim())
          }
        >
          {creating
            ? "Đang lưu..."
            : newType === "REDDIT"
              ? "+ Thêm Reddit"
              : "+ Thêm RSS"}
        </StudioButton>
      </form>
    </section>
  );
}
