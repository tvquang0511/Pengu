"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import type { StoryResponseDto } from "@/types/api";

export default function StoriesPage() {
  const router = useRouter();
  const toast = useToast();

  const [stories, setStories] = useState<StoryResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DRAFT" | "READY">("ALL");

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
      toast.success("Đã tạo truyện mới!");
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
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            2. Kho truyện &amp; Chuyển thể kịch bản
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Chọn truyện đã duyệt từ Collector (hoặc nhập tay) để chuyển thể nhân vật và khởi tạo Comic mới.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/collector"
            className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            ← Quay lại Săn truyện
          </Link>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            + Nhập truyện mới
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo tiêu đề hoặc nội dung truyện..."
          className="w-full max-w-md rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
        />
        <div className="flex items-center gap-1.5">
          {(["ALL", "DRAFT", "READY"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                statusFilter === st
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              {st === "ALL" ? `Tất cả (${stories.length})` : st === "READY" ? "Đã duyệt (READY)" : "Bản nháp (DRAFT)"}
            </button>
          ))}
        </div>
      </div>

      {/* Story List */}
      <div className="mt-5">
        {loading ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
            Đang tải kho truyện...
          </div>
        ) : filteredStories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center dark:border-zinc-700 dark:bg-zinc-900">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Chưa có truyện nào phù hợp.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Bạn có thể bấm &quot;+ Nhập truyện mới&quot; hoặc duyệt ứng viên bên tab Săn truyện.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredStories.map((story) => {
              const adaptStatus = story.metadata?.adaptation?.adaptationStatus ?? "IDLE";
              const charCount = story.characters?.length ?? 0;
              return (
                <Link
                  key={story.id}
                  href={`/stories/${story.id}`}
                  className="group flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:border-indigo-400 hover:shadow dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-2 text-sm font-semibold text-zinc-900 group-hover:text-indigo-600 dark:text-zinc-100">
                        {story.title}
                      </h2>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          story.status === "READY"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                        }`}
                      >
                        {story.status}
                      </span>
                    </div>

                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {story.summary || story.originalText || "Chưa có tóm tắt"}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-[11px] text-zinc-500 dark:border-zinc-800">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] dark:bg-zinc-800">
                        Kịch bản: {adaptStatus}
                      </span>
                      {charCount > 0 && <span>• {charCount} nhân vật</span>}
                    </div>
                    <span className="font-medium text-indigo-600 group-hover:underline">
                      Mở chuyển thể →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Story Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Nhập truyện mới</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-xs text-zinc-500 hover:text-zinc-900"
              >
                Đóng ✕
              </button>
            </div>
            <form onSubmit={handleCreateStory} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Tiêu đề truyện *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="VD: Tôi và cô ấy chia tay sau 5 năm bên nhau..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Nội dung gốc *
                </label>
                <textarea
                  required
                  rows={6}
                  value={newText}
                  onChange={(e) => setNewText(e.target.value)}
                  placeholder="Dán nội dung câu chuyện ngắn vào đây..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Link nguồn (tuỳ chọn)
                </label>
                <input
                  type="url"
                  value={newSourceUrl}
                  onChange={(e) => setNewSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {creating ? "Đang lưu..." : "Lưu & Chuyển thể →"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
