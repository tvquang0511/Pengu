"use client";

import { useState } from "react";
import type { DiscoverySourceResponseDto } from "@/features/discovery/types";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
import { ChannelSourceTable } from "./ChannelSourceTable";

interface RedditChannelWorkspaceProps {
  sources: DiscoverySourceResponseDto[];
  runningId: string | null;
  onRefresh: () => void | Promise<void>;
  onRunSource: (source: DiscoverySourceResponseDto) => void;
  onToggleSource: (source: DiscoverySourceResponseDto) => void;
  onEditSource: (source: DiscoverySourceResponseDto) => void;
  onDeleteSource: (source: DiscoverySourceResponseDto) => void;
}

const REDDIT_PRESETS = [
  { name: "r/unsentletters (Thư chưa gửi)", sub: "unsentletters", min: 40 },
  { name: "r/BreakUps (Hậu chia tay)", sub: "BreakUps", min: 50 },
  { name: "r/TrueOffMyChest (Tâm sự sâu)", sub: "TrueOffMyChest", min: 80 },
  { name: "r/confession (Thú nhận & Twist)", sub: "confession", min: 60 },
];

export function RedditChannelWorkspace({
  sources,
  runningId,
  onRefresh,
  onRunSource,
  onToggleSource,
  onEditSource,
  onDeleteSource,
}: RedditChannelWorkspaceProps) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [subreddit, setSubreddit] = useState("");
  const [minUpvotes, setMinUpvotes] = useState(50);
  const [category, setCategory] = useState("tinh-yeu");
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSub = subreddit.trim().replace(/^r\//i, "");
    if (!name.trim() || !cleanSub) return;
    setCreating(true);
    try {
      await apiClient.createDiscoverySource({
        name: name.trim(),
        type: "REDDIT",
        category,
        language: "en",
        fetchFullArticle: false,
        autoScore: true,
        config: {
          subreddit: cleanSub,
          sort: "top",
          timeRange: "week",
          limit: 10,
          minUpvotes: Math.max(0, Number(minUpvotes) || 50),
          minLength: 200,
        },
      });
      toast.success(`Đã thêm nguồn Reddit r/${cleanSub}`);
      setName("");
      setSubreddit("");
      await onRefresh();
    } catch (err) {
      toast.fromError(err, "Thêm nguồn Reddit thất bại");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="border border-hairline bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <EyebrowLabel index="REDDIT">KÊNH REDDIT</EyebrowLabel>
            <h3 className="mt-1 text-base font-bold text-ink">
              Săn truyện tâm sự & plot twist từ Subreddit
            </h3>
            <p className="mt-1 text-xs text-ink-secondary">
              Quét bài Top theo tuần từ Reddit JSON và tự động chuyển sang{" "}
              <strong>Arctic Shift API</strong> dự phòng khi Reddit chặn IP. Bài
              tiếng Anh vào Hộp duyệt sẽ sẵn sàng dịch song ngữ 2 cột.
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="border border-hairline bg-canvas px-2 py-0.5 text-ink-secondary">
              MIỄN PHÍ 100%
            </span>
            <span className="text-[var(--status-ok)]">Arctic Shift Backup</span>
          </div>
        </div>
      </div>

      <form
        onSubmit={(e) => void handleCreate(e)}
        className="space-y-3 border border-hairline bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
            + Thêm Subreddit mới
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] text-ink-muted">
              Gợi ý:
            </span>
            {REDDIT_PRESETS.map((p) => (
              <button
                key={p.sub}
                type="button"
                onClick={() => {
                  setName(p.name);
                  setSubreddit(p.sub);
                  setMinUpvotes(p.min);
                }}
                className="border border-hairline bg-canvas px-2 py-0.5 font-mono text-[10px] text-ink-secondary hover:border-vermilion hover:text-vermilion"
              >
                r/{p.sub}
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
              placeholder="VD: Reddit - Unsent Letters"
              className="w-full border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
            />
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Subreddit (bỏ r/)
            </label>
            <input
              type="text"
              value={subreddit}
              onChange={(e) => setSubreddit(e.target.value)}
              placeholder="unsentletters"
              className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Min Upvotes
            </label>
            <input
              type="number"
              min={0}
              value={minUpvotes}
              onChange={(e) => setMinUpvotes(Number(e.target.value))}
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

        <div className="flex justify-end pt-1">
          <StudioButton
            type="submit"
            size="sm"
            disabled={creating || !name.trim() || !subreddit.trim()}
          >
            {creating ? "Đang lưu..." : "+ Lưu nguồn Reddit"}
          </StudioButton>
        </div>
      </form>

      <div className="space-y-2">
        <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
          Subreddit đã lưu ({sources.length})
        </span>
        <ChannelSourceTable
          sources={sources}
          runningId={runningId}
          emptyMessage="Chưa có subreddit nào được lưu."
          onRun={onRunSource}
          onToggle={onToggleSource}
          onEdit={onEditSource}
          onDelete={onDeleteSource}
        />
      </div>
    </div>
  );
}
