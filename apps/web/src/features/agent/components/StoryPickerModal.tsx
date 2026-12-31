"use client";

import { useEffect, useMemo, useState } from "react";
import {
  agentApi,
  type PickerStoryItem,
} from "@/features/agent/api/agent.api";
import { EyebrowLabel } from "@/shared/ui/primitives";

interface StoryPickerModalProps {
  open: boolean;
  selectedId: string | null;
  onSelect: (story: PickerStoryItem) => void;
  onClose: () => void;
}

export function StoryPickerModal({
  open,
  selectedId,
  onSelect,
  onClose,
}: StoryPickerModalProps) {
  const [stories, setStories] = useState<PickerStoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    agentApi
      .listPickableStories()
      .then((list) => setStories(Array.isArray(list) ? list : []))
      .catch(() => setStories([]))
      .finally(() => setLoading(false));
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stories.slice(0, 30);
    return stories
      .filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.originalText ?? "").toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [stories, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="flex max-h-[80vh] w-full max-w-2xl flex-col border border-line-strong bg-canvas shadow-2xl">
        <div className="flex items-start justify-between border-b border-hairline px-5 py-4">
          <div>
            <EyebrowLabel index="STORY PICKER">CHỌN TRUYỆN TỪ HỘP DUYỆT</EyebrowLabel>
            <h3 className="mt-1 text-lg font-bold text-ink">
              Đính kèm một câu chuyện cho Pengu Agent
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-hairline px-2.5 py-1 font-mono text-xs text-ink-secondary hover:text-ink"
          >
            Đóng
          </button>
        </div>

        <div className="border-b border-hairline px-5 py-3">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tiêu đề hoặc nội dung truyện..."
            className="sc-input w-full text-sm"
          />
        </div>

        <div className="flex-1 divide-y divide-hairline overflow-y-auto">
          {loading ? (
            <p className="p-5 text-sm text-ink-secondary">
              Đang tải danh sách truyện...
            </p>
          ) : filtered.length === 0 ? (
            <p className="p-5 text-sm text-ink-secondary">
              Không tìm thấy câu chuyện phù hợp. Bạn có thể dán thẳng cốt truyện
              vào ô lệnh của Agent.
            </p>
          ) : (
            filtered.map((story) => {
              const isSelected = story.id === selectedId;
              const score = story.score?.overall;
              const recDir = story.directionRecommendations?.[0]?.direction;
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => {
                    onSelect(story);
                    onClose();
                  }}
                  className={`flex w-full items-start justify-between gap-4 px-5 py-3.5 text-left transition hover:bg-surface-muted/40 ${
                    isSelected ? "bg-vermilion/5" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium text-ink">{story.title}</div>
                    {story.originalText && (
                      <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                        {story.originalText}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted">
                      <span>{(story.language || "vi").toUpperCase()}</span>
                      {story.decision && <span>· {story.decision}</span>}
                      {recDir && <span>· Gợi ý: {recDir}</span>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs">
                    {score !== undefined && (
                      <span className="block border border-hairline px-2 py-0.5 text-ink">
                        {score}đ
                      </span>
                    )}
                    <span className="mt-1 block text-[11px] text-vermilion">
                      {isSelected ? "Đang chọn" : "Chọn →"}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
