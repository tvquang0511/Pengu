"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import {
  EditorialHeader,
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";
import type { StoryResponseDto } from "@/types/api";

export default function StoriesPage() {
  const router = useRouter();
  const toast = useToast();

  const [stories, setStories] = useState<StoryResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "READY" | "DRAFT">(
    "ALL",
  );

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newText, setNewText] = useState("");
  const [newSourceUrl, setNewSourceUrl] = useState("");
  const [creating, setCreating] = useState(false);

  const loadStories = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient.getStories();
      setStories(data);
    } catch (error) {
      toast.fromError(error, "Không tải được danh sách truyện");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadStories();
  }, [loadStories]);

  const filteredStories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stories.filter((s) => {
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.summary ?? "").toLowerCase().includes(q) ||
        (s.originalText ?? "").toLowerCase().includes(q)
      );
    });
  }, [stories, search, statusFilter]);

  async function handleCreateStory(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newText.trim()) {
      toast.warning("Vui lòng nhập tiêu đề và nội dung truyện.");
      return;
    }
    setCreating(true);
    try {
      const created = await apiClient.createStory({
        title: newTitle.trim(),
        originalText: newText.trim(),
        sourceUrl: newSourceUrl.trim() || undefined,
        language: "vi",
      });
      toast.success("Đã tạo truyện mới.");
      setShowCreateModal(false);
      setNewTitle("");
      setNewText("");
      setNewSourceUrl("");
      router.push(`/stories/${created.id}`);
    } catch (error) {
      toast.fromError(error, "Tạo truyện thất bại");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div>
      <EditorialHeader
        eyebrow="PHÒNG BIÊN TẬP"
        eyebrowIndex="03"
        title="Kho truyện"
        serifSubtitle="Mỗi tập truyện bắt đầu từ một nhịp cảm xúc."
        actions={
          <StudioButton onClick={() => setShowCreateModal(true)}>
            + Nhập truyện mới
          </StudioButton>
        }
      />

      {/* Underline Filter Bar matching prototype */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-hairline">
        <div className="flex flex-wrap gap-6">
          {(["ALL", "READY", "DRAFT"] as const).map((st) => {
            const active = statusFilter === st;
            const count =
              st === "ALL"
                ? stories.length
                : stories.filter((s) => s.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`-mb-px inline-flex min-h-11 items-center gap-1.5 border-b-2 text-sm transition ${
                  active
                    ? "border-vermilion text-ink"
                    : "border-transparent text-ink-secondary hover:text-ink"
                }`}
              >
                <span>{st === "ALL" ? "Tất cả" : st}</span>
                <span className="font-mono text-xs">({count})</span>
              </button>
            );
          })}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm trong kho truyện…"
          className="mb-2 min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion sm:w-72"
        />
      </div>

      {/* Story Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="sc-panel h-52 animate-pulse" />
          ))}
        </div>
      ) : filteredStories.length === 0 ? (
        <div className="sc-panel p-12 text-center text-sm text-ink-secondary">
          Không tìm thấy truyện phù hợp.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredStories.map((story, idx) => {
            const adaptStatus =
              story.metadata?.adaptation?.adaptationStatus ?? "IDLE";
            const charCount = story.characters?.length ?? 0;

            return (
              <article
                key={story.id}
                className="sc-panel flex min-w-0 flex-col justify-between"
              >
                <div className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink-secondary">
                      SCRIPT {String(idx + 1).padStart(2, "0")}
                    </span>
                    <StatusPill
                      tone={story.status === "READY" ? "ok" : "neutral"}
                    >
                      {story.status}
                    </StatusPill>
                  </div>

                  <h2 className="my-3 line-clamp-2 text-[20px] leading-snug font-bold tracking-[-0.03em] text-ink">
                    {story.title}
                  </h2>

                  <p className="line-clamp-3 text-sm leading-6 text-ink-secondary">
                    {story.summary || story.originalText || "Chưa có tóm tắt"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-2 border-t border-hairline px-4">
                  <span className="font-mono text-xs text-ink-secondary">
                    ADAPT: {adaptStatus} · {charCount} CAST
                  </span>
                  <Link
                    href={`/stories/${story.id}`}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-ink transition hover:text-vermilion"
                  >
                    Mở →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Story Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="sc-panel max-h-[90dvh] w-full max-w-xl overflow-auto p-6">
            <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
              <div>
                <EyebrowLabel index="NEW">NHẬP TRUYỆN THỦ CÔNG</EyebrowLabel>
                <h2 className="sc-display mt-2 text-2xl">
                  Nhập truyện mới<span className="text-vermilion">.</span>
                </h2>
              </div>
              <StudioButton
                variant="secondary"
                size="sm"
                onClick={() => setShowCreateModal(false)}
              >
                Đóng
              </StudioButton>
            </div>

            <form
              onSubmit={(e) => void handleCreateStory(e)}
              className="mt-5 grid gap-4"
            >
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Tiêu đề *</span>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="VD: Tôi và cô ấy chia tay sau 5 năm bên nhau..."
                  className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Nội dung truyện *</span>
                <textarea
                  required
                  rows={7}
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  placeholder="Dán nội dung câu chuyện ngắn vào đây..."
                  className="w-full border border-hairline bg-canvas p-3 text-sm leading-relaxed text-ink outline-none focus:border-vermilion"
                />
              </label>
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Link nguồn (tuỳ chọn)</span>
                <input
                  type="url"
                  value={newSourceUrl}
                  onChange={(e) => setNewSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="min-h-11 w-full border border-hairline bg-canvas px-3 font-mono text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
              <div className="flex gap-2 pt-2">
                <StudioButton
                  variant="secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  Hủy
                </StudioButton>
                <StudioButton type="submit" disabled={creating}>
                  {creating ? "Đang lưu..." : "Lưu & Chuyển thể →"}
                </StudioButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
