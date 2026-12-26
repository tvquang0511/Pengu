"use client";

import { useState } from "react";
import type { DiscoverySourceResponseDto } from "@/features/discovery/types";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
import { ChannelSourceTable } from "./ChannelSourceTable";

interface RssChannelWorkspaceProps {
  sources: DiscoverySourceResponseDto[];
  runningId: string | null;
  onRefresh: () => void | Promise<void>;
  onRunSource: (source: DiscoverySourceResponseDto) => void;
  onToggleSource: (source: DiscoverySourceResponseDto) => void;
  onEditSource: (source: DiscoverySourceResponseDto) => void;
  onDeleteSource: (source: DiscoverySourceResponseDto) => void;
}

const RSS_PRESETS = [
  {
    name: "VnExpress - Tâm sự",
    url: "https://vnexpress.net/rss/tam-su.rss",
    category: "tinh-yeu",
  },
  {
    name: "VnExpress - Gia đình",
    url: "https://vnexpress.net/rss/gia-dinh.rss",
    category: "gia-dinh",
  },
  {
    name: "VnExpress - Nhịp sống",
    url: "https://vnexpress.net/rss/doi-song.rss",
    category: "doi-thuong",
  },
];

export function RssChannelWorkspace({
  sources,
  runningId,
  onRefresh,
  onRunSource,
  onToggleSource,
  onEditSource,
  onDeleteSource,
}: RssChannelWorkspaceProps) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [feedUrl, setFeedUrl] = useState("");
  const [category, setCategory] = useState("tinh-yeu");
  const [fetchFullArticle, setFetchFullArticle] = useState(true);
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !feedUrl.trim()) return;
    setCreating(true);
    try {
      await apiClient.createDiscoverySource({
        name: name.trim(),
        type: "RSS",
        category,
        language: "vi",
        fetchFullArticle,
        autoScore: true,
        config: { feedUrl: feedUrl.trim(), limit: 10 },
      });
      toast.success(`Đã thêm nguồn RSS "${name.trim()}"`);
      setName("");
      setFeedUrl("");
      await onRefresh();
    } catch (err) {
      toast.fromError(err, "Thêm nguồn RSS thất bại");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="border border-hairline bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <EyebrowLabel index="RSS">KÊNH RSS & BÁO MẠNG</EyebrowLabel>
            <h3 className="mt-1 text-base font-bold text-ink">
              Thu thập bài viết tự động từ RSS / Atom Feed
            </h3>
            <p className="mt-1 text-xs text-ink-secondary">
              Hệ thống đọc RSS mới nhất, tự bóc toàn văn bằng Mozilla Readability
              (dự phòng Jina Reader), lọc trùng 3 lớp và chấm điểm AI.
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="border border-hairline bg-canvas px-2 py-0.5 text-ink-secondary">
              MIỄN PHÍ 100%
            </span>
            <span className="text-[var(--status-ok)]">Sẵn sàng</span>
          </div>
        </div>
      </div>

      {/* Dedicated Add Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="space-y-3 border border-hairline bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
            + Thêm nguồn RSS mới
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] text-ink-muted">
              Mẫu nhanh:
            </span>
            {RSS_PRESETS.map((p) => (
              <button
                key={p.url}
                type="button"
                onClick={() => {
                  setName(p.name);
                  setFeedUrl(p.url);
                  setCategory(p.category);
                }}
                className="border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-secondary hover:border-vermilion hover:text-vermilion"
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Tên nguồn
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: VnExpress - Tâm sự"
              className="w-full border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
            />
          </div>
          <div className="md:col-span-5">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Đường dẫn RSS Feed
            </label>
            <input
              type="url"
              value={feedUrl}
              onChange={(e) => setFeedUrl(e.target.value)}
              placeholder="https://vnexpress.net/rss/tam-su.rss"
              className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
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
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-ink-secondary">
            <input
              type="checkbox"
              checked={fetchFullArticle}
              onChange={(e) => setFetchFullArticle(e.target.checked)}
              className="accent-vermilion"
            />
            Tự động bóc toàn văn bài viết (Readability)
          </label>
          <StudioButton
            type="submit"
            size="sm"
            disabled={creating || !name.trim() || !feedUrl.trim()}
          >
            {creating ? "Đang lưu..." : "+ Lưu nguồn RSS"}
          </StudioButton>
        </div>
      </form>

      {/* Channel Sources List */}
      <div className="space-y-2">
        <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
          Nguồn RSS đã lưu ({sources.length})
        </span>
        <ChannelSourceTable
          sources={sources}
          runningId={runningId}
          emptyMessage="Chưa có nguồn RSS nào. Bấm một mẫu nhanh ở trên để thêm ngay."
          onRun={onRunSource}
          onToggle={onToggleSource}
          onEdit={onEditSource}
          onDelete={onDeleteSource}
        />
      </div>
    </div>
  );
}
