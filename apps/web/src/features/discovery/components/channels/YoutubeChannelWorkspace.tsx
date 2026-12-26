"use client";

import { useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import type {
  DiscoveryIntegrationsStatusDto,
  DiscoverySourceResponseDto,
} from "@/features/discovery/types";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
import type { DiscoveryRunLogEntry } from "../header/RunActivityDrawer";
import { ChannelSourceTable } from "./ChannelSourceTable";

interface YoutubeChannelWorkspaceProps {
  sources: DiscoverySourceResponseDto[];
  integrations: DiscoveryIntegrationsStatusDto | null;
  runningId: string | null;
  onRefresh: () => void | Promise<void>;
  onCollected: () => void | Promise<void>;
  onLogRun?: (entry: Omit<DiscoveryRunLogEntry, "id" | "timestamp">) => void;
  onRunSource: (source: DiscoverySourceResponseDto) => void;
  onToggleSource: (source: DiscoverySourceResponseDto) => void;
  onEditSource: (source: DiscoverySourceResponseDto) => void;
  onDeleteSource: (source: DiscoverySourceResponseDto) => void;
}

export function YoutubeChannelWorkspace({
  sources,
  integrations,
  runningId,
  onRefresh,
  onCollected,
  onLogRun,
  onRunSource,
  onToggleSource,
  onEditSource,
  onDeleteSource,
}: YoutubeChannelWorkspaceProps) {
  const toast = useToast();
  const [subMode, setSubMode] = useState<"YOUTUBE_COMMENTS" | "YOUTUBE_TRANSCRIPT">(
    "YOUTUBE_COMMENTS",
  );
  const [name, setName] = useState("");
  const [urlsText, setUrlsText] = useState("");
  const [minLikes, setMinLikes] = useState(20);
  const [minLength, setMinLength] = useState(120);
  const [category, setCategory] = useState("tinh-yeu");
  const [creating, setCreating] = useState(false);
  const [testingNow, setTestingNow] = useState(false);

  const ytConfigured = Boolean(integrations?.youtube.configured);
  const mvSources = sources.filter((s) => s.type === "YOUTUBE_COMMENTS");
  const radioSources = sources.filter((s) => s.type === "YOUTUBE_TRANSCRIPT");
  const activeList =
    subMode === "YOUTUBE_COMMENTS" ? mvSources : radioSources;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const videoUrls = urlsText
      .split(/[\n,;]+/)
      .map((v) => v.trim())
      .filter(Boolean);
    if (!name.trim() || videoUrls.length === 0) return;

    setCreating(true);
    try {
      await apiClient.createDiscoverySource({
        name: name.trim(),
        type: subMode,
        category,
        language: "vi",
        fetchFullArticle: false,
        autoScore: true,
        config:
          subMode === "YOUTUBE_COMMENTS"
            ? {
                videoUrls,
                minLikes: Math.max(0, Number(minLikes) || 0),
                minLength: Math.max(40, Number(minLength) || 120),
                maxResults: 100,
              }
            : {
                videoUrls,
                preferredLanguage: "vi",
                maxChars: 12000,
              },
      });
      toast.success(`Đã lưu nguồn YouTube "${name.trim()}"`);
      setName("");
      setUrlsText("");
      await onRefresh();
    } catch (err) {
      toast.fromError(err, "Thêm nguồn YouTube thất bại");
    } finally {
      setCreating(false);
    }
  };

  const handleQuickTest = async () => {
    const firstUrl = urlsText
      .split(/[\n,;]+/)
      .map((v) => v.trim())
      .find(Boolean);
    if (!firstUrl) {
      toast.warning("Hãy dán ít nhất 1 link YouTube vào ô bên dưới để quét thử.");
      return;
    }
    setTestingNow(true);
    try {
      const res =
        subMode === "YOUTUBE_COMMENTS"
          ? await apiClient.collectFromYoutubeComments({
              videoUrlOrId: firstUrl,
              minLikes: Math.max(0, Number(minLikes) || 0),
              minLength: Math.max(40, Number(minLength) || 120),
              autoScore: true,
              category,
            })
          : await apiClient.collectFromYoutubeTranscript({
              videoUrlOrId: firstUrl,
              autoScore: true,
              category,
            });
      onLogRun?.({
        channel: subMode === "YOUTUBE_COMMENTS" ? "YT MV" : "YT RADIO",
        sourceName: name.trim() || firstUrl,
        status: "OK",
        collectedCount: res.collectedCount,
        skippedDuplicates: res.skippedDuplicates,
      });
      toast.success(
        `Quét thử thành công: +${res.collectedCount} bài mới`,
        `Bỏ qua ${res.skippedDuplicates} bài trùng`,
      );
      if (res.collectedCount > 0) {
        penguReact("COLLECT_DONE", { count: res.collectedCount });
      }
      await onCollected();
    } catch (err) {
      onLogRun?.({
        channel: subMode === "YOUTUBE_COMMENTS" ? "YT MV" : "YT RADIO",
        sourceName: firstUrl,
        status: "ERROR",
        collectedCount: 0,
        skippedDuplicates: 0,
        message: err instanceof Error ? err.message : "Lỗi quét YouTube",
      });
      toast.fromError(err, "Quét thử YouTube thất bại");
    } finally {
      setTestingNow(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-mode switcher: MV Comments vs Radio Transcript */}
      <div className="border border-hairline bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <EyebrowLabel index="YOUTUBE">KÊNH YOUTUBE</EyebrowLabel>
            <h3 className="mt-1 text-base font-bold text-ink">
              Bình luận MV nhạc buồn & Phụ đề Radio / Podcast
            </h3>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span
              className={
                ytConfigured
                  ? "text-[var(--status-ok)]"
                  : "text-[var(--status-warn)]"
              }
            >
              {ytConfigured
                ? "YOUTUBE_API_KEY sẵn sàng"
                : "Chưa có YOUTUBE_API_KEY"}
            </span>
          </div>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setSubMode("YOUTUBE_COMMENTS")}
            className={`border p-3 text-left transition ${
              subMode === "YOUTUBE_COMMENTS"
                ? "border-vermilion bg-vermilion-soft/30"
                : "border-hairline bg-canvas hover:border-line-strong"
            }`}
          >
            <div className="flex items-center justify-between">
              <strong className="text-xs font-bold text-ink">
                1. Bình luận MV ({mvSources.length})
              </strong>
              <span className="font-mono text-[10px] text-ink-secondary">
                10k units/ngày
              </span>
            </div>
            <p className="mt-1 text-[11px] text-ink-secondary">
              Lấy top 100 bình luận nổi bật (`relevance`), lọc theo lượt thích,
              độ dài & chặn spam. Cần `YOUTUBE_API_KEY`.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setSubMode("YOUTUBE_TRANSCRIPT")}
            className={`border p-3 text-left transition ${
              subMode === "YOUTUBE_TRANSCRIPT"
                ? "border-vermilion bg-vermilion-soft/30"
                : "border-hairline bg-canvas hover:border-line-strong"
            }`}
          >
            <div className="flex items-center justify-between">
              <strong className="text-xs font-bold text-ink">
                2. Phụ đề Radio / Podcast ({radioSources.length})
              </strong>
              <span className="font-mono text-[10px] text-[var(--status-ok)]">
                MIỄN PHÍ 100%
              </span>
            </div>
            <p className="mt-1 text-[11px] text-ink-secondary">
              Bóc phụ đề CC công khai (ưu tiên tiếng Việt), tự làm sạch và ghép
              thành đoạn văn. Không cần API key.
            </p>
          </button>
        </div>
      </div>

      {/* Dedicated Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="space-y-3 border border-hairline bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
            {subMode === "YOUTUBE_COMMENTS"
              ? "+ Thêm nguồn Bình luận MV"
              : "+ Thêm nguồn Phụ đề Radio / Podcast"}
          </span>
          {subMode === "YOUTUBE_COMMENTS" && (
            <div className="flex items-center gap-1.5 font-mono text-[10px]">
              <span className="text-ink-muted">Ngưỡng lọc nhanh:</span>
              <button
                type="button"
                onClick={() => {
                  setMinLikes(5);
                  setMinLength(80);
                }}
                className="border border-hairline bg-canvas px-2 py-0.5 text-ink-secondary hover:border-vermilion hover:text-vermilion"
              >
                Rộng (5 like · 80kt)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMinLikes(20);
                  setMinLength(120);
                }}
                className="border border-hairline bg-canvas px-2 py-0.5 text-ink-secondary hover:border-vermilion hover:text-vermilion"
              >
                Chuẩn (20 like · 120kt)
              </button>
            </div>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Tên nguồn
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                subMode === "YOUTUBE_COMMENTS"
                  ? "VD: MV Nhạc buồn Vũ. / Chillies"
                  : "VD: Blog Radio Tâm Sự Đêm Khuya"
              }
              className="w-full border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
            />
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Chủ đề
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
            >
              <option value="tinh-yeu">Tình yêu</option>
              <option value="gia-dinh">Gia đình</option>
              <option value="doi-thuong">Đời thường</option>
              <option value="cong-so">Công sở</option>
            </select>
          </div>
          {subMode === "YOUTUBE_COMMENTS" && (
            <>
              <div className="md:col-span-2">
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                  Min Likes
                </label>
                <input
                  type="number"
                  min={0}
                  value={minLikes}
                  onChange={(e) => setMinLikes(Number(e.target.value))}
                  className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                  Min ký tự
                </label>
                <input
                  type="number"
                  min={40}
                  value={minLength}
                  onChange={(e) => setMinLength(Number(e.target.value))}
                  className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
            </>
          )}
        </div>

        <div>
          <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
            Danh sách link video YouTube (có thể dán nhiều link, mỗi dòng 1 link)
          </label>
          <textarea
            rows={3}
            value={urlsText}
            onChange={(e) => setUrlsText(e.target.value)}
            placeholder={
              "https://www.youtube.com/watch?v=...\nhttps://youtu.be/..."
            }
            className="w-full border border-hairline bg-canvas p-3 font-mono text-xs text-ink"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <StudioButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={testingNow || !urlsText.trim()}
            onClick={() => void handleQuickTest()}
          >
            {testingNow ? "Đang quét thử..." : "Quét thử 1 link ngay"}
          </StudioButton>
          <StudioButton
            type="submit"
            size="sm"
            disabled={creating || !name.trim() || !urlsText.trim()}
          >
            {creating ? "Đang lưu..." : "+ Lưu nguồn YouTube"}
          </StudioButton>
        </div>
      </form>

      {/* Filtered Table */}
      <div className="space-y-2">
        <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
          {subMode === "YOUTUBE_COMMENTS"
            ? `Nguồn Bình luận MV đã lưu (${mvSources.length})`
            : `Nguồn Phụ đề Radio đã lưu (${radioSources.length})`}
        </span>
        <ChannelSourceTable
          sources={activeList}
          runningId={runningId}
          emptyMessage="Chưa có nguồn YouTube nào trong mục này."
          onRun={onRunSource}
          onToggle={onToggleSource}
          onEdit={onEditSource}
          onDelete={onDeleteSource}
        />
      </div>
    </div>
  );
}
