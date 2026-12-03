"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import type { ArtStyleResponseDto, StoryResponseDto } from "@/types/api";

export default function StoryDetailPage() {
  const params = useParams<{ id: string }>();
  const storyId = params.id;
  const router = useRouter();
  const toast = useToast();

  const [story, setStory] = useState<StoryResponseDto | null>(null);
  const [artStyles, setArtStyles] = useState<ArtStyleResponseDto[]>([]);
  const [loading, setLoading] = useState(true);

  // Adaptation form state
  const [summary, setSummary] = useState("");
  const [openingHook, setOpeningHook] = useState("");
  const [coreConflict, setCoreConflict] = useState("");
  const [ending, setEnding] = useState("");
  const [adapting, setAdapting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create Comic state
  const [selectedArtStyleId, setSelectedArtStyleId] = useState("");
  const [targetPanelCount, setTargetPanelCount] = useState(10);
  const [comicTitle, setComicTitle] = useState("");
  const [creatingComic, setCreatingComic] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [storyData, stylesData] = await Promise.all([
        apiClient.getStoryById(storyId),
        apiClient.getArtStyles(),
      ]);
      setStory(storyData);
      setArtStyles(stylesData);

      setSummary(storyData.summary ?? "");
      setOpeningHook(storyData.metadata?.adaptation?.openingHook ?? "");
      setCoreConflict(storyData.coreConflict ?? "");
      setEnding(storyData.ending ?? "");
      setComicTitle((prev) => prev || storyData.title);

      if (!selectedArtStyleId && stylesData.length > 0) {
        const def = stylesData.find((s) => s.isDefault) ?? stylesData[0];
        setSelectedArtStyleId(def.id);
      }
    } catch (error) {
      toast.fromError(error, "Không tải được chi tiết truyện");
    } finally {
      setLoading(false);
    }
  }, [storyId, selectedArtStyleId, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const adaptStatus = story?.metadata?.adaptation?.adaptationStatus ?? "IDLE";

  // Poll while adaptation is QUEUED or RUNNING
  useEffect(() => {
    if (adaptStatus !== "QUEUED" && adaptStatus !== "RUNNING") return;
    const timer = setInterval(() => {
      void loadData();
    }, 2500);
    return () => clearInterval(timer);
  }, [adaptStatus, loadData]);

  async function handleRunAdaptation() {
    setAdapting(true);
    try {
      await apiClient.adaptStory(storyId, {
        provider: "auto",
        targetPanelCount,
      });
      toast.info("Đã xếp hàng chuyển thể kịch bản bằng AI...");
      await loadData();
    } catch (error) {
      toast.fromError(error, "Chạy chuyển thể thất bại");
    } finally {
      setAdapting(false);
    }
  }

  async function handleCopyAdaptPrompt() {
    try {
      const res = await apiClient.getAdaptationPrompt(storyId, targetPanelCount);
      await navigator.clipboard.writeText(res.prompt);
      toast.success("Đã copy prompt chuyển thể vào clipboard!");
    } catch (error) {
      toast.fromError(error, "Không copy được prompt");
    }
  }

  async function handleSaveAdaptation() {
    if (!story) return;
    setSaving(true);
    try {
      const updated = await apiClient.updateAdaptation(storyId, {
        summary: summary.trim() || story.title,
        openingHook: openingHook.trim() || story.title,
        coreConflict: coreConflict.trim() || "Xung đột chính",
        ending: ending.trim() || "Cái kết",
        tone: story.metadata?.adaptation?.tone ?? "dramatic",
        recommendedPanelCount: targetPanelCount,
        emotionalBeats: story.metadata?.adaptation?.emotionalBeats ?? [],
        characters: story.characters ?? [],
      });
      setStory(updated);
      toast.success("Đã lưu kịch bản chuyển thể!");
    } catch (error) {
      toast.fromError(error, "Lưu chuyển thể thất bại");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateComic() {
    setCreatingComic(true);
    try {
      const res = await apiClient.createComic({
        storyId,
        artStyleId: selectedArtStyleId || undefined,
        title: comicTitle.trim() || story?.title,
        targetPanelCount,
      });
      toast.success("Đã khởi tạo Comic & đang sinh Storyboard!");
      router.push(`/comics/${res.comicId}/storyboard`);
    } catch (error) {
      toast.fromError(error, "Tạo Comic thất bại");
    } finally {
      setCreatingComic(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-10 text-center text-xs text-zinc-500">
        Đang tải truyện...
      </main>
    );
  }

  if (!story) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-10 text-center">
        <p className="text-sm text-zinc-600">Không tìm thấy truyện.</p>
        <Link href="/stories" className="mt-3 inline-block text-xs text-indigo-600 underline">
          ← Quay lại Kho truyện
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/stories" className="text-xs text-zinc-500 hover:text-indigo-600">
            ← Kho truyện
          </Link>
          <h1 className="mt-1 text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {story.title}
          </h1>
        </div>
        <span className="rounded-full bg-zinc-100 px-3 py-1 font-mono text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
          Trạng thái kịch bản: {adaptStatus}
        </span>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        {/* Left: Original Story */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold">Nội dung truyện gốc</h2>
          {story.sourceUrl && (
            <a
              href={story.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-1 block truncate text-xs text-indigo-600 hover:underline"
            >
              {story.sourceUrl}
            </a>
          )}
          <div className="mt-3 max-h-[540px] overflow-y-auto whitespace-pre-wrap rounded-xl bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
            {story.originalText || "Không có nội dung gốc."}
          </div>
        </section>

        {/* Right: Adaptation + Create Comic */}
        <div className="space-y-5 lg:col-span-7">
          {/* Adaptation Card */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">1. Chuyển thể kịch bản &amp; Nhân vật</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyAdaptPrompt}
                  className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700"
                >
                  Copy Prompt
                </button>
                <button
                  type="button"
                  disabled={adapting || adaptStatus === "QUEUED" || adaptStatus === "RUNNING"}
                  onClick={handleRunAdaptation}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {adaptStatus === "QUEUED" || adaptStatus === "RUNNING"
                    ? "AI đang chuyển thể..."
                    : "Chạy AI Chuyển thể"}
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500">
                  Câu mở đầu (Opening Hook — Slide 1)
                </label>
                <input
                  type="text"
                  value={openingHook}
                  onChange={(e) => setOpeningHook(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500">Tóm tắt</label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-500">
                    Xung đột chính
                  </label>
                  <textarea
                    rows={2}
                    value={coreConflict}
                    onChange={(e) => setCoreConflict(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-zinc-500">
                    Cái kết / Thông điệp
                  </label>
                  <textarea
                    rows={2}
                    value={ending}
                    onChange={(e) => setEnding(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </div>
              </div>

              {/* Characters summary */}
              {story.characters && story.characters.length > 0 && (
                <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-950">
                  <div className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                    Nhân vật đã trích xuất ({story.characters.length})
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {story.characters.map((ch, idx) => (
                      <div
                        key={ch.id ?? idx}
                        className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                      >
                        <span className="font-semibold">{ch.name}</span>
                        {ch.description && (
                          <span className="ml-1.5 text-zinc-500">— {ch.description}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveAdaptation}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700"
                >
                  {saving ? "Đang lưu..." : "Lưu chỉnh sửa kịch bản"}
                </button>
              </div>
            </div>
          </section>

          {/* Create Comic Card */}
          <section className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm dark:border-indigo-900/60 dark:bg-indigo-950/20">
            <h2 className="text-sm font-semibold text-indigo-950 dark:text-indigo-200">
              2. Khởi tạo bộ Comic mới từ truyện này
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Tên bộ Comic
                </label>
                <input
                  type="text"
                  value={comicTitle}
                  onChange={(e) => setComicTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Số khung tranh (slides)
                </label>
                <input
                  type="number"
                  min={4}
                  max={20}
                  value={targetPanelCount}
                  onChange={(e) => setTargetPanelCount(Number(e.target.value) || 10)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  Phong cách vẽ (ArtStyle)
                </label>
                <select
                  value={selectedArtStyleId}
                  onChange={(e) => setSelectedArtStyleId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                >
                  {artStyles.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} {st.isDefault ? "(Mặc định)" : ""} — {st.slug}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={creatingComic}
                onClick={handleCreateComic}
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                {creatingComic ? "Đang khởi tạo..." : "Tạo Comic & Sinh Storyboard →"}
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
