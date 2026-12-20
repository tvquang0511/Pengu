"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
import { PaginationControls } from "@/shared/ui/PaginationControls";
import type { DiscoverySourceResponseDto } from "@/features/discovery/types";

interface SourcesManagerProps {
  onCollected?: () => void | Promise<void>;
  onTrendsUpdated?: () => void;
}

export function SourcesManager({
  onCollected,
  onTrendsUpdated,
}: SourcesManagerProps) {
  const toast = useToast();
  const [sources, setSources] = useState<DiscoverySourceResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [sourceSearch, setSourceSearch] = useState("");
  const [enabledFilter, setEnabledFilter] = useState<
    "ALL" | "ENABLED" | "DISABLED"
  >("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [runTimeFilter, setRunTimeFilter] = useState<
    "ALL" | "TODAY" | "7D" | "30D" | "NEVER"
  >("ALL");
  const [runTimeReferenceTime, setRunTimeReferenceTime] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const [newType, setNewType] = useState<
    | "RSS"
    | "REDDIT"
    | "YOUTUBE_COMMENTS"
    | "YOUTUBE_TRANSCRIPT"
    | "APIFY_FB_CONFESSION"
    | "APIFY_TREND_RADAR"
    | "APIFY_COMPETITOR"
  >("RSS");
  const [newName, setNewName] = useState("");
  const [newFeedUrl, setNewFeedUrl] = useState("");
  const [newSubreddit, setNewSubreddit] = useState("");
  const [newMinUpvotes, setNewMinUpvotes] = useState(100);
  const [newYoutubeUrl, setNewYoutubeUrl] = useState("");
  const [newYoutubeMinLikes, setNewYoutubeMinLikes] = useState(20);
  const [newYoutubeMinLength, setNewYoutubeMinLength] = useState(120);
  const [newApifyPlatform, setNewApifyPlatform] = useState<
    "TIKTOK" | "INSTAGRAM"
  >("TIKTOK");
  const [newApifyTargets, setNewApifyTargets] = useState("");
  const [newApifyMinMetric, setNewApifyMinMetric] = useState(10000);
  const [newOutlierMultiplier, setNewOutlierMultiplier] = useState(2.5);
  const [newCategory, setNewCategory] = useState("tinh-yeu");
  const [creating, setCreating] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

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
      if (res.async) {
        toast.info(
          `Đã kích hoạt Apify cho "${source.name}" (Run ${res.runId?.slice(0, 8)}...)`,
          res.message ||
            "Đang cào ngầm trên Apify. Đợi ~45 giây rồi bấm Đồng bộ kết quả.",
        );
      } else {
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
      }
      await loadSources();
      await onCollected?.();
    } catch (err) {
      toast.fromError(err, `Quét nguồn "${source.name}" thất bại`);
    } finally {
      setRunningId(null);
    }
  };

  const handleSyncApifySource = async (source: DiscoverySourceResponseDto) => {
    setSyncingId(source.id);
    try {
      const res = await apiClient.syncApifySource(source.id);
      if (res.status === "RUNNING" || res.status === "READY") {
        toast.info(
          `Apify vẫn đang chạy cho "${source.name}"`,
          res.message || "Chờ thêm 15–30 giây rồi bấm Đồng bộ lại.",
        );
      } else if (res.trendsCreated > 0) {
        toast.success(
          `Đã tổng hợp +${res.trendsCreated} Viral Trend Briefs từ "${source.name}".`,
          "Xem ngay ở mục Trend & Hook Radar phía dưới.",
        );
        penguReact("COLLECT_DONE", { count: res.trendsCreated });
        onTrendsUpdated?.();
      } else if (res.collectedCount > 0) {
        toast.success(
          `Đã đồng bộ +${res.collectedCount} bài từ "${source.name}" vào Inbox.`,
          `Bỏ qua ${res.skippedDuplicates ?? 0} bài trùng.`,
        );
        penguReact("COLLECT_DONE", { count: res.collectedCount });
        await onCollected?.();
      } else {
        toast.info(
          `Đồng bộ "${source.name}": ${res.message || "chưa có dữ liệu mới"}`,
        );
      }
      await loadSources();
    } catch (err) {
      toast.fromError(err, `Đồng bộ Apify "${source.name}" thất bại`);
    } finally {
      setSyncingId(null);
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
    if (
      (newType === "YOUTUBE_COMMENTS" || newType === "YOUTUBE_TRANSCRIPT") &&
      !newYoutubeUrl.trim()
    ) {
      return;
    }
    if (
      (newType === "APIFY_FB_CONFESSION" ||
        newType === "APIFY_TREND_RADAR" ||
        newType === "APIFY_COMPETITOR") &&
      !newApifyTargets.trim()
    ) {
      return;
    }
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
      } else if (newType === "YOUTUBE_COMMENTS") {
        const videoUrls = newYoutubeUrl
          .split(/[\n,;]+/)
          .map((v) => v.trim())
          .filter(Boolean);
        await apiClient.createDiscoverySource({
          name,
          type: "YOUTUBE_COMMENTS",
          category: newCategory,
          language: "vi",
          fetchFullArticle: false,
          autoScore: true,
          config: {
            videoUrls,
            minLikes: Math.max(0, Number(newYoutubeMinLikes) || 20),
            minLength: Math.max(40, Number(newYoutubeMinLength) || 120),
            maxResults: 100,
          },
        });
        setNewYoutubeUrl("");
      } else if (newType === "YOUTUBE_TRANSCRIPT") {
        const videoUrls = newYoutubeUrl
          .split(/[\n,;]+/)
          .map((v) => v.trim())
          .filter(Boolean);
        await apiClient.createDiscoverySource({
          name,
          type: "YOUTUBE_TRANSCRIPT",
          category: newCategory,
          language: "vi",
          fetchFullArticle: false,
          autoScore: true,
          config: {
            videoUrls,
            preferredLanguage: "vi",
            maxChars: 12000,
          },
        });
        setNewYoutubeUrl("");
      } else if (newType === "APIFY_COMPETITOR") {
        const competitors = newApifyTargets
          .split(/[\n,;]+/)
          .map((v) => v.trim())
          .filter(Boolean);
        await apiClient.createDiscoverySource({
          name,
          type: "APIFY_COMPETITOR",
          category: newCategory,
          language: "vi",
          fetchFullArticle: false,
          autoScore: true,
          config: {
            platform: newApifyPlatform,
            competitors,
            limit: 20,
            outlierMultiplier: Math.max(
              1.5,
              Number(newOutlierMultiplier) || 2.5,
            ),
          },
        });
        setNewApifyTargets("");
      } else if (newType === "APIFY_FB_CONFESSION") {
        const pageUrls = newApifyTargets
          .split(/[\n,;]+/)
          .map((v) => v.trim())
          .filter(Boolean);
        await apiClient.createDiscoverySource({
          name,
          type: "APIFY_FB_CONFESSION",
          category: newCategory,
          language: "vi",
          fetchFullArticle: false,
          autoScore: true,
          config: {
            platform: "FACEBOOK",
            pageUrls,
            limit: 15,
            minLength: 200,
            minEngagementScore: Math.max(0, Number(newApifyMinMetric) || 100),
          },
        });
        setNewApifyTargets("");
      } else if (newType === "APIFY_TREND_RADAR") {
        const tokens = newApifyTargets
          .split(/[\n,;]+/)
          .map((v) => v.trim())
          .filter(Boolean);
        const isUrlList = tokens.every((t) => /^https?:\/\//i.test(t));
        await apiClient.createDiscoverySource({
          name,
          type: "APIFY_TREND_RADAR",
          category: newCategory,
          language: "vi",
          fetchFullArticle: false,
          autoScore: true,
          config: {
            platform: newApifyPlatform,
            ...(isUrlList
              ? { urls: tokens }
              : { hashtags: tokens.map((t) => t.replace(/^#/, "")) }),
            limit: 20,
            ...(newApifyPlatform === "TIKTOK"
              ? { minViews: Math.max(0, Number(newApifyMinMetric) || 10000) }
              : { minLikes: Math.max(0, Number(newApifyMinMetric) || 200) }),
          },
        });
        setNewApifyTargets("");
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
      setTypeFilter(newType);
      setSourceSearch("");
      setEnabledFilter("ALL");
      setCategoryFilter("ALL");
      setRunTimeFilter("ALL");
      setShowAddForm(false);
      setPage(1);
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

    const tabLabels: Record<string, string> = {
      YOUTUBE_COMMENTS: "YOUTUBE MV",
      YOUTUBE_TRANSCRIPT: "YOUTUBE RADIO",
      APIFY_FB_CONFESSION: "APIFY FB",
      APIFY_TREND_RADAR: "APIFY RADAR",
      APIFY_COMPETITOR: "APIFY ĐỐI THỦ",
    };

    return [
      { id: "ALL", label: "ALL", count: sources.length },
      ...[...baseTypes, ...extraTypes].map((t) => ({
        id: t,
        label: tabLabels[t] ?? t,
        count: counts.get(t) ?? 0,
      })),
    ];
  }, [sources]);

  const filteredSources = useMemo(() => {
    const now = runTimeReferenceTime;
    const query = sourceSearch.trim().toLowerCase();
    return sources.filter((source) => {
      if (
        typeFilter !== "ALL" &&
        (source.type || "RSS").toUpperCase() !== typeFilter
      ) {
        return false;
      }
      if (enabledFilter === "ENABLED" && !source.isEnabled) return false;
      if (enabledFilter === "DISABLED" && source.isEnabled) return false;
      if (
        categoryFilter !== "ALL" &&
        source.category !== categoryFilter
      ) {
        return false;
      }
      if (runTimeFilter === "NEVER" && source.lastFetchedAt) return false;
      if (runTimeFilter !== "ALL" && runTimeFilter !== "NEVER") {
        if (!source.lastFetchedAt) return false;
        const maxAge =
          runTimeFilter === "TODAY"
            ? 24 * 60 * 60 * 1000
            : runTimeFilter === "7D"
              ? 7 * 24 * 60 * 60 * 1000
              : 30 * 24 * 60 * 60 * 1000;
        if (now - new Date(source.lastFetchedAt).getTime() > maxAge) {
          return false;
        }
      }
      if (query) {
        const haystack = [
          source.name,
          source.type,
          source.category,
          source.config?.feedUrl,
          source.config?.subreddit,
          ...(Array.isArray(source.config?.hashtags)
            ? (source.config.hashtags as string[])
            : []),
          ...(Array.isArray(source.config?.pageUrls)
            ? (source.config.pageUrls as string[])
            : []),
        ]
          .filter((value) => typeof value === "string")
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [
    categoryFilter,
    enabledFilter,
    runTimeFilter,
    runTimeReferenceTime,
    sourceSearch,
    sources,
    typeFilter,
  ]);
  const categories = useMemo(
    () => Array.from(new Set(sources.map((source) => source.category))).sort(),
    [sources],
  );
  const totalPages = Math.max(1, Math.ceil(filteredSources.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageSources = filteredSources.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <EyebrowLabel index="FEEDS">KHO NGUỒN</EyebrowLabel>
          <h2 className="mt-1">Nguồn đã lưu</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <StudioButton
            variant="secondary"
            onClick={() => setShowAddForm((v) => !v)}
          >
            {showAddForm ? "Đóng form thêm" : "+ Thêm nguồn mới"}
          </StudioButton>
          <StudioButton
            onClick={() => void handleRunAll()}
            disabled={runningAll || sources.length === 0}
          >
            {runningAll ? "Đang quét tất cả..." : "Quét tất cả nguồn"}
          </StudioButton>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={(e) => void handleCreateSource(e)}
          className="sc-panel mb-4 flex flex-wrap gap-2 p-3"
        >
          <select
            value={newType}
            onChange={(e) => {
              const val = e.target.value as
                | "RSS"
                | "REDDIT"
                | "YOUTUBE_COMMENTS"
                | "YOUTUBE_TRANSCRIPT"
                | "APIFY_FB_CONFESSION"
                | "APIFY_TREND_RADAR"
                | "APIFY_COMPETITOR";
              setNewType(val);
              if (val === "APIFY_FB_CONFESSION") setNewApifyMinMetric(100);
              if (val === "APIFY_TREND_RADAR") setNewApifyMinMetric(10000);
            }}
            className="font-mono"
          >
            <option value="RSS">RSS</option>
            <option value="REDDIT">REDDIT</option>
            <option value="YOUTUBE_COMMENTS">YOUTUBE · Bình luận MV</option>
            <option value="YOUTUBE_TRANSCRIPT">YOUTUBE · Phụ đề Radio / Podcast</option>
            <option value="APIFY_FB_CONFESSION">APIFY · FB Confession</option>
            <option value="APIFY_TREND_RADAR">APIFY · TikTok / IG Radar</option>
            <option value="APIFY_COMPETITOR">APIFY · Săn bài nổ view đối thủ</option>
          </select>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={
              newType === "REDDIT"
                ? "Tên nguồn (VD: Reddit - Unsent)"
                : newType === "YOUTUBE_COMMENTS"
                  ? "Tên nguồn (VD: MV Vũ. - Lạ Lùng)"
                  : newType === "YOUTUBE_TRANSCRIPT"
                    ? "Tên nguồn (VD: Blog Radio Tâm Sự)"
                    : newType === "APIFY_FB_CONFESSION"
                    ? "Tên nguồn (VD: NEU Confessions)"
                    : newType === "APIFY_COMPETITOR"
                      ? "Tên nguồn (VD: Kênh đối thủ TikTok)"
                      : newType === "APIFY_TREND_RADAR"
                        ? "Tên nguồn (VD: TikTok #tamsu)"
                        : "Tên nguồn"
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
          ) : newType === "REDDIT" ? (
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
          ) : newType === "YOUTUBE_COMMENTS" ? (
            <>
              <input
                type="text"
                value={newYoutubeUrl}
                onChange={(e) => setNewYoutubeUrl(e.target.value)}
                placeholder="Link MV YouTube hoặc Video ID (cách nhau bằng dấu phẩy)"
                className="min-w-0 flex-1 basis-52 font-mono"
              />
              <input
                type="number"
                min={0}
                value={newYoutubeMinLikes}
                onChange={(e) => setNewYoutubeMinLikes(Number(e.target.value))}
                placeholder="Min likes"
                title="Số lượt thích bình luận tối thiểu"
                className="w-24 font-mono"
              />
              <input
                type="number"
                min={40}
                value={newYoutubeMinLength}
                onChange={(e) => setNewYoutubeMinLength(Number(e.target.value))}
                placeholder="Min ký tự"
                title="Độ dài tối thiểu của bình luận"
                className="w-24 font-mono"
              />
            </>
          ) : newType === "YOUTUBE_TRANSCRIPT" ? (
            <input
              type="text"
              value={newYoutubeUrl}
              onChange={(e) => setNewYoutubeUrl(e.target.value)}
              placeholder="Link video Blog Radio / Podcast YouTube có phụ đề CC"
              className="min-w-0 flex-1 basis-52 font-mono"
            />
          ) : newType === "APIFY_COMPETITOR" ? (
            <>
              <select
                value={newApifyPlatform}
                onChange={(e) =>
                  setNewApifyPlatform(e.target.value as "TIKTOK" | "INSTAGRAM")
                }
                className="font-mono"
              >
                <option value="TIKTOK">TikTok</option>
                <option value="INSTAGRAM">Instagram</option>
              </select>
              <input
                type="text"
                value={newApifyTargets}
                onChange={(e) => setNewApifyTargets(e.target.value)}
                placeholder="@username hoặc URL kênh đối thủ (cách nhau bằng dấu phẩy)"
                className="min-w-0 flex-1 basis-52 font-mono"
              />
              <input
                type="number"
                step="0.5"
                min={1.5}
                max={20}
                value={newOutlierMultiplier}
                onChange={(e) =>
                  setNewOutlierMultiplier(Number(e.target.value))
                }
                placeholder="Hệ số Outlier"
                title="Ngưỡng nổ view gấp mấy lần trung vị kênh (mặc định 2.5x)"
                className="w-24 font-mono"
              />
            </>
          ) : newType === "APIFY_FB_CONFESSION" ? (
            <>
              <input
                type="text"
                value={newApifyTargets}
                onChange={(e) => setNewApifyTargets(e.target.value)}
                placeholder="URL Page Facebook (cách nhau bằng dấu phẩy)"
                className="min-w-0 flex-1 basis-52 font-mono"
              />
              <input
                type="number"
                min={0}
                value={newApifyMinMetric}
                onChange={(e) => setNewApifyMinMetric(Number(e.target.value))}
                placeholder="Min tương tác"
                title="Điểm tương tác tối thiểu (likes + comments*2 + shares*4)"
                className="w-32 font-mono"
              />
            </>
          ) : (
            <>
              <select
                value={newApifyPlatform}
                onChange={(e) => {
                  const p = e.target.value as "TIKTOK" | "INSTAGRAM";
                  setNewApifyPlatform(p);
                  setNewApifyMinMetric(p === "TIKTOK" ? 10000 : 200);
                }}
                className="font-mono"
              >
                <option value="TIKTOK">TikTok</option>
                <option value="INSTAGRAM">Instagram</option>
              </select>
              <input
                type="text"
                value={newApifyTargets}
                onChange={(e) => setNewApifyTargets(e.target.value)}
                placeholder={
                  newApifyPlatform === "TIKTOK"
                    ? "Từ khóa / Hashtag (VD: chuyện gia đình, tamsu)"
                    : "Hashtag hoặc URL Instagram (VD: truyentranh, healing)"
                }
                className="min-w-0 flex-1 basis-48 font-mono"
              />
              <input
                type="number"
                min={0}
                value={newApifyMinMetric}
                onChange={(e) => setNewApifyMinMetric(Number(e.target.value))}
                placeholder={
                  newApifyPlatform === "TIKTOK" ? "Min views" : "Min likes"
                }
                title={
                  newApifyPlatform === "TIKTOK"
                    ? "Số lượt xem tối thiểu"
                    : "Số lượt thích tối thiểu"
                }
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
            disabled={
              creating ||
              !newName.trim() ||
              (newType === "RSS"
                ? !newFeedUrl.trim()
                : newType === "REDDIT"
                  ? !newSubreddit.trim()
                  : newType === "YOUTUBE_COMMENTS" ||
                      newType === "YOUTUBE_TRANSCRIPT"
                    ? !newYoutubeUrl.trim()
                    : !newApifyTargets.trim())
            }
          >
            {creating
              ? "Đang lưu..."
              : newType === "REDDIT"
                ? "+ Thêm Reddit"
                : newType === "YOUTUBE_COMMENTS"
                  ? "+ Thêm YouTube MV"
                  : newType === "YOUTUBE_TRANSCRIPT"
                    ? "+ Thêm Radio"
                    : newType === "APIFY_COMPETITOR"
                    ? "+ Thêm Đối thủ"
                    : newType === "APIFY_FB_CONFESSION"
                      ? "+ Thêm FB Apify"
                      : newType === "APIFY_TREND_RADAR"
                        ? "+ Thêm Radar"
                        : "+ Thêm RSS"}
          </StudioButton>
        </form>
      )}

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
                onClick={() => {
                  setTypeFilter(tab.id);
                  setPage(1);
                }}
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

      {!loading && (
        <div className="mb-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <input
            type="search"
            value={sourceSearch}
            onChange={(event) => {
              setSourceSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Tìm tên, URL, subreddit..."
            aria-label="Tìm nguồn đã lưu"
            className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
          />
          <select
            value={enabledFilter}
            onChange={(event) => {
              setEnabledFilter(
                event.target.value as "ALL" | "ENABLED" | "DISABLED",
              );
              setPage(1);
            }}
            aria-label="Lọc nguồn đang bật hoặc tắt"
            className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
          >
            <option value="ALL">Nguồn bật và tắt</option>
            <option value="ENABLED">Đang bật</option>
            <option value="DISABLED">Đang tắt</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(event) => {
              setCategoryFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Lọc nguồn theo chủ đề"
            className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
          >
            <option value="ALL">Mọi chủ đề</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <select
            value={runTimeFilter}
            onChange={(event) => {
              setRunTimeFilter(
                event.target.value as
                  | "ALL"
                  | "TODAY"
                  | "7D"
                  | "30D"
                  | "NEVER",
              );
              setRunTimeReferenceTime(Date.now());
              setPage(1);
            }}
            aria-label="Lọc nguồn theo lần quét gần nhất"
            className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
          >
            <option value="ALL">Mọi thời điểm quét</option>
            <option value="TODAY">Quét trong 24 giờ</option>
            <option value="7D">Quét trong 7 ngày</option>
            <option value="30D">Quét trong 30 ngày</option>
            <option value="NEVER">Chưa từng quét</option>
          </select>
          <StudioButton
            variant="secondary"
            onClick={() => {
              setSourceSearch("");
              setEnabledFilter("ALL");
              setCategoryFilter("ALL");
              setRunTimeFilter("ALL");
              setRunTimeReferenceTime(0);
              setTypeFilter("ALL");
              setPage(1);
            }}
          >
            Xóa bộ lọc
          </StudioButton>
        </div>
      )}

      {loading ? (
        <p className="font-mono text-ink-secondary">
          Đang tải danh sách nguồn...
        </p>
      ) : filteredSources.length === 0 ? (
        <div className="sc-panel p-6 text-center text-sm text-ink-secondary">
          Không có nguồn nào phù hợp với bộ lọc.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {pageSources.map((source) => {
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
                        className="inline-flex min-h-11 items-center border border-hairline px-3.5 font-semibold transition hover:bg-canvas"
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
                    ) : source.type === "YOUTUBE_COMMENTS" ? (
                      <p className="break-all font-mono text-xs text-ink-secondary">
                        YOUTUBE MV ·{" "}
                        {Array.isArray(source.config?.videoUrls)
                          ? (source.config.videoUrls as string[]).join(", ")
                          : String(source.config?.videoUrlOrId ?? "")}{" "}
                        · Min {String(source.config?.minLikes ?? 20)} likes ·{" "}
                        {String(source.config?.minLength ?? 120)}+ ký tự
                      </p>
                    ) : source.type === "YOUTUBE_TRANSCRIPT" ? (
                      <p className="break-all font-mono text-xs text-ink-secondary">
                        YOUTUBE RADIO (CC) ·{" "}
                        {Array.isArray(source.config?.videoUrls)
                          ? (source.config.videoUrls as string[]).join(", ")
                          : String(source.config?.videoUrlOrId ?? "")}
                      </p>
                    ) : source.type === "APIFY_FB_CONFESSION" ||
                      source.type === "APIFY_TREND_RADAR" ||
                      source.type === "APIFY_COMPETITOR" ? (
                      <p className="break-all font-mono text-xs text-ink-secondary">
                        {String(source.config?.platform ?? "SOCIAL")} ·{" "}
                        {source.type === "APIFY_COMPETITOR"
                          ? `OUTLIER >= ${String(source.config?.outlierMultiplier ?? 2.5)}x · `
                          : ""}
                        {Array.isArray(source.config?.competitors)
                          ? (source.config.competitors as string[]).join(", ")
                          : Array.isArray(source.config?.hashtags)
                            ? (source.config.hashtags as string[])
                                .map((h) => `#${h}`)
                                .join(", ")
                            : Array.isArray(source.config?.pageUrls)
                              ? (source.config.pageUrls as string[]).join(", ")
                              : Array.isArray(source.config?.urls)
                                ? (source.config.urls as string[]).join(", ")
                                : "Apify Actor"}
                        {typeof source.config?.apifyRunStatus === "string"
                          ? ` · ${source.config.apifyRunStatus}`
                          : ""}
                      </p>
                    ) : null}

                    <div className="text-xs text-ink-secondary">
                      Đã thu: {source.totalCollected}{" "}
                      {source.type === "APIFY_TREND_RADAR" ||
                      source.type === "APIFY_COMPETITOR"
                        ? "trend"
                        : "bài"}{" "}
                      ·{" "}
                      {source.type.startsWith("APIFY_")
                        ? "Apify Async"
                        : source.fetchFullArticle
                          ? "Full bài"
                          : "Tóm tắt"}{" "}
                      · {source.autoScore ? "Auto AI" : "No AI"}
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
                        {runningId === source.id
                          ? "Đang chạy..."
                          : source.type.startsWith("APIFY_")
                            ? "Chạy Apify"
                            : "Quét"}
                      </StudioButton>
                      {source.type.startsWith("APIFY_") && (
                        <StudioButton
                          variant="secondary"
                          disabled={syncingId === source.id}
                          onClick={() => void handleSyncApifySource(source)}
                        >
                          {syncingId === source.id
                            ? "Đang đồng bộ..."
                            : "Đồng bộ kết quả"}
                        </StudioButton>
                      )}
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

      {!loading && filteredSources.length > 0 && (
        <div className="mt-4">
          <PaginationControls
            page={currentPage}
            pageSize={pageSize}
            totalItems={filteredSources.length}
            totalPages={totalPages}
            ariaLabel="Phân trang nguồn đã lưu"
            pageSizeOptions={[12, 24, 48]}
            onPageChange={setPage}
            onPageSizeChange={(nextPageSize) => {
              setPageSize(nextPageSize);
              setPage(1);
            }}
          />
        </div>
      )}
    </section>
  );
}
