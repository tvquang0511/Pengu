"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ArtStyleResponseDto,
  ComicResponseDto,
  StoryResponseDto,
  WorkflowResponseDto,
} from "@storycanvas/contracts";
import { apiClient } from "@/lib/api";

export default function DashboardPage() {
  const [health, setHealth] = useState<{
    status: string;
    database: string;
  } | null>(null);
  const [stories, setStories] = useState<StoryResponseDto[]>([]);
  const [comics, setComics] = useState<ComicResponseDto[]>([]);
  const [artStyles, setArtStyles] = useState<ArtStyleResponseDto[]>([]);
  const [activeWorkflow, setActiveWorkflow] =
    useState<WorkflowResponseDto | null>(null);
  const [selectedComicPanels, setSelectedComicPanels] = useState<
    Array<{
      id: string;
      panelNumber: number;
      sceneDescription?: string | null;
      cameraAngle?: string | null;
      status: string;
    }>
  >([]);

  // Form states
  const [title, setTitle] = useState("");
  const [originalText, setOriginalText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [selectedStoryId, setSelectedStoryId] = useState("");
  const [selectedArtStyleId, setSelectedArtStyleId] = useState("");
  const [targetPanelCount, setTargetPanelCount] = useState(6);

  const [isSubmittingStory, setIsSubmittingStory] = useState(false);
  const [isSubmittingComic, setIsSubmittingComic] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDashboardData = useCallback(async () => {
    try {
      const [healthData, storiesData, comicsData, artStylesData] =
        await Promise.all([
          apiClient.getHealth(),
          apiClient.getStories(),
          apiClient.getComics(),
          apiClient.getArtStyles(),
        ]);

      setHealth(healthData);
      setStories(storiesData);
      setComics(comicsData);
      setArtStyles(artStylesData);

      if (storiesData.length > 0 && !selectedStoryId) {
        setSelectedStoryId(storiesData[0].id);
      }
      if (artStylesData.length > 0 && !selectedArtStyleId) {
        setSelectedArtStyleId(artStylesData[0].id);
      }
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể kết nối tới Backend API (http://localhost:4000/api/v1)",
      );
    }
  }, [selectedStoryId, selectedArtStyleId]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  // Poll active workflow until COMPLETED or FAILED
  useEffect(() => {
    if (!activeWorkflow) return;
    if (
      activeWorkflow.status === "COMPLETED" ||
      activeWorkflow.status === "FAILED" ||
      activeWorkflow.status === "CANCELLED"
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const updated = await apiClient.getWorkflow(activeWorkflow.id);
        setActiveWorkflow(updated);

        if (
          updated.status === "COMPLETED" ||
          updated.status === "FAILED"
        ) {
          void loadDashboardData();
          const detail = await apiClient.getComicById(updated.comicId);
          setSelectedComicPanels(detail.versions?.[0]?.panels ?? []);
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 1500);

    return () => clearInterval(timer);
  }, [activeWorkflow, loadDashboardData]);

  async function handleCreateStory(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !originalText.trim()) return;

    setIsSubmittingStory(true);
    setErrorMessage(null);
    try {
      const created = await apiClient.createStory({
        title: title.trim(),
        originalText: originalText.trim(),
        sourceUrl: sourceUrl.trim() || undefined,
        language: "vi",
      });
      setTitle("");
      setOriginalText("");
      setSourceUrl("");
      setSelectedStoryId(created.id);
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi tạo câu chuyện",
      );
    } finally {
      setIsSubmittingStory(false);
    }
  }

  async function handleCreateComic(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStoryId) return;

    setIsSubmittingComic(true);
    setErrorMessage(null);
    try {
      const response = await apiClient.createComic({
        storyId: selectedStoryId,
        artStyleId: selectedArtStyleId || undefined,
        targetPanelCount,
      });

      const wf = await apiClient.getWorkflow(response.workflowId);
      setActiveWorkflow(wf);
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi khởi tạo Comic",
      );
    } finally {
      setIsSubmittingComic(false);
    }
  }

  async function handleInspectComic(comicId: string, workflowId?: string) {
    try {
      const detail = await apiClient.getComicById(comicId);
      setSelectedComicPanels(detail.versions?.[0]?.panels ?? []);
      if (workflowId) {
        const wf = await apiClient.getWorkflow(workflowId);
        setActiveWorkflow(wf);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể tải chi tiết Comic",
      );
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Header */}
      <header className="border-b border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              StoryCanvas AI — Studio Dashboard
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Sprint 1 Foundation • Hybrid AI Comic Generation Engine
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                health?.status === "ok"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.status === "ok" ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              API: {health?.status ?? "connecting..."} (DB:{" "}
              {health?.database ?? "..."})
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-6">
        {errorMessage && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            {errorMessage}
          </div>
        )}

        {/* Top row: Create Story + Create Comic */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* 1. Create Story Form */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-semibold">
              1. Nhập Câu Chuyện Mới (Story Input)
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Nhập câu chuyện gốc để đưa vào hệ thống chuyển thể Comic.
            </p>

            <form onSubmit={handleCreateStory} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Tiêu đề câu chuyện *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="VD: Chuyện đi làm sáng thứ Hai..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Nội dung câu chuyện *
                </label>
                <textarea
                  required
                  rows={4}
                  value={originalText}
                  onChange={(e) => setOriginalText(e.target.value)}
                  placeholder="Nhập hoặc dán toàn bộ nội dung câu chuyện đời thường..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Nguồn URL (Tùy chọn)
                </label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmittingStory}
                className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                {isSubmittingStory ? "Đang lưu..." : "Lưu Câu Chuyện"}
              </button>
            </form>
          </section>

          {/* 2. Trigger Comic Generation Workflow */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-semibold">
              2. Khởi Tạo Comic &amp; Đẩy Vào Queue (BullMQ)
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Chọn câu chuyện, phong cách vẽ và số lượng khung tranh để chạy
              Workflow bất đồng bộ.
            </p>

            <form onSubmit={handleCreateComic} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Chọn Câu Chuyện ({stories.length})
                </label>
                <select
                  value={selectedStoryId}
                  onChange={(e) => setSelectedStoryId(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="" disabled>
                    -- Chọn câu chuyện --
                  </option>
                  {stories.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.title} ({st.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Phong Cách Hình Ảnh (Art Style)
                </label>
                <select
                  value={selectedArtStyleId}
                  onChange={(e) => setSelectedArtStyleId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950"
                >
                  {artStyles.map((style) => (
                    <option key={style.id} value={style.id}>
                      {style.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Số lượng khung tranh (Target Panels): {targetPanelCount} panels
                </label>
                <input
                  type="range"
                  min={4}
                  max={8}
                  value={targetPanelCount}
                  onChange={(e) => setTargetPanelCount(Number(e.target.value))}
                  className="mt-2 w-full"
                />
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>4 panels</span>
                  <span>6 panels (Chuẩn Social)</span>
                  <span>8 panels</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmittingComic || !selectedStoryId}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {isSubmittingComic
                  ? "Đang đẩy job vào Redis..."
                  : "Tạo Comic (Enqueue Workflow)"}
              </button>
            </form>

            {/* Active Workflow Status Box */}
            {activeWorkflow && (
              <div className="mt-5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Workflow Status
                  </span>
                  <span className="rounded-md bg-indigo-600 px-2 py-0.5 font-mono text-xs font-medium text-white">
                    {activeWorkflow.status}
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-xs text-zinc-600 dark:text-zinc-300">
                  <div>
                    <strong>Workflow ID:</strong>{" "}
                    <code className="font-mono">{activeWorkflow.id}</code>
                  </div>
                  <div>
                    <strong>Current Step:</strong>{" "}
                    <code className="font-mono">
                      {activeWorkflow.currentStep ?? "N/A"}
                    </code>
                  </div>
                  {activeWorkflow.error && (
                    <div className="text-red-600">
                      <strong>Error:</strong> {activeWorkflow.error}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Bottom row: Stories List + Comics List & Storyboard Preview */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Stories List */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-semibold">
              Danh Sách Câu Chuyện ({stories.length})
            </h2>
            <div className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800">
              {stories.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-400">
                  Chưa có câu chuyện nào. Hãy tạo câu chuyện đầu tiên ở trên!
                </p>
              ) : (
                stories.map((st) => (
                  <div key={st.id} className="py-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium text-sm">{st.title}</h3>
                      <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs dark:bg-zinc-800">
                        {st.status}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-zinc-500">
                      {st.originalText}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Comics List */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-semibold">
              Danh Sách Comic &amp; Tiến Trình ({comics.length})
            </h2>
            <div className="mt-4 space-y-3">
              {comics.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-400">
                  Chưa có Comic nào được khởi tạo.
                </p>
              ) : (
                comics.map((cm) => {
                  const latestWorkflow = cm.workflows?.[0];
                  return (
                    <div
                      key={cm.id}
                      className="flex items-center justify-between rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800"
                    >
                      <div>
                        <div className="text-sm font-medium">{cm.title}</div>
                        <div className="mt-0.5 text-xs text-zinc-500">
                          Comic Status:{" "}
                          <span className="font-mono font-semibold">
                            {cm.status}
                          </span>
                          {latestWorkflow && (
                            <>
                              {" "}
                              • Workflow:{" "}
                              <span className="font-mono font-semibold">
                                {latestWorkflow.status}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleInspectComic(cm.id, latestWorkflow?.id)
                        }
                        className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                      >
                        Xem Panels
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {selectedComicPanels.length > 0 && (
              <div className="mt-6 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Khung Storyboard Khởi Tạo ({selectedComicPanels.length} Panels)
                </h3>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {selectedComicPanels.map((panel) => (
                    <div
                      key={panel.id}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>Panel #{panel.panelNumber}</span>
                        <span className="font-mono text-[10px] text-zinc-400">
                          {panel.cameraAngle}
                        </span>
                      </div>
                      <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                        {panel.sceneDescription}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
