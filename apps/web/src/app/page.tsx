"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ArtStyleResponseDto,
  CharacterDraftDto,
  ComicResponseDto,
  EmotionalBeatDto,
  StoryResponseDto,
  WorkflowResponseDto,
} from "@storycanvas/contracts";
import { apiClient } from "@/lib/api";

export default function DashboardPage() {
  const [health, setHealth] = useState<{
    status: string;
    database: string;
  } | null>(null);
  const [aiStatus, setAiStatus] = useState<{
    configured: { gemini: boolean; openai: boolean; fallback: boolean };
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

  // Create Story form states
  const [title, setTitle] = useState("");
  const [originalText, setOriginalText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");

  // Selected story & adaptation review states (Sprint 2)
  const [selectedStoryId, setSelectedStoryId] = useState("");
  const [selectedStoryDetail, setSelectedStoryDetail] =
    useState<StoryResponseDto | null>(null);
  const [editSummary, setEditSummary] = useState("");
  const [editOpeningHook, setEditOpeningHook] = useState("");
  const [editCoreConflict, setEditCoreConflict] = useState("");
  const [editEnding, setEditEnding] = useState("");
  const [editTone, setEditTone] = useState("slice-of-life");
  const [editPanelCount, setEditPanelCount] = useState(12);
  const [editBeats, setEditBeats] = useState<EmotionalBeatDto[]>([]);
  const [editCharacters, setEditCharacters] = useState<CharacterDraftDto[]>([]);
  const [adaptProvider, setAdaptProvider] = useState<
    "auto" | "gemini" | "openai" | "fallback"
  >("auto");
  const [manualPrompt, setManualPrompt] = useState<string | null>(null);
  const [manualJsonInput, setManualJsonInput] = useState("");

  // Create Comic form states
  const [selectedArtStyleId, setSelectedArtStyleId] = useState("");
  const [targetPanelCount, setTargetPanelCount] = useState(12);

  const [isSubmittingStory, setIsSubmittingStory] = useState(false);
  const [isAdapting, setIsAdapting] = useState(false);
  const [isSavingAdaptation, setIsSavingAdaptation] = useState(false);
  const [isApprovingStory, setIsApprovingStory] = useState(false);
  const [isSubmittingComic, setIsSubmittingComic] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const syncStoryEditor = useCallback((story: StoryResponseDto) => {
    setSelectedStoryDetail(story);
    const adaptation = story.metadata?.adaptation;
    setEditSummary(story.summary ?? "");
    setEditOpeningHook(adaptation?.openingHook ?? "");
    setEditCoreConflict(story.coreConflict ?? "");
    setEditEnding(story.ending ?? "");
    setEditTone(adaptation?.tone ?? "slice-of-life");
    setEditPanelCount(adaptation?.recommendedPanelCount ?? 12);
    setEditBeats(adaptation?.emotionalBeats ?? []);
    setEditCharacters(story.characters ?? []);
  }, []);

  const loadDashboardData = useCallback(async () => {
    try {
      const [healthData, aiData, storiesData, comicsData, artStylesData] =
        await Promise.all([
          apiClient.getHealth(),
          apiClient.getAiStatus(),
          apiClient.getStories(),
          apiClient.getComics(),
          apiClient.getArtStyles(),
        ]);

      setHealth(healthData);
      setAiStatus(aiData);
      setStories(storiesData);
      setComics(comicsData);
      setArtStyles(artStylesData);

      if (storiesData.length > 0 && !selectedStoryId) {
        const firstId = storiesData[0].id;
        setSelectedStoryId(firstId);
        const detail = await apiClient.getStoryById(firstId);
        syncStoryEditor(detail);
      } else if (selectedStoryId) {
        const detail = await apiClient.getStoryById(selectedStoryId);
        syncStoryEditor(detail);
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
  }, [selectedStoryId, selectedArtStyleId, syncStoryEditor]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  // Poll story adaptation while QUEUED / RUNNING
  useEffect(() => {
    const adaptStatus =
      selectedStoryDetail?.metadata?.adaptation?.adaptationStatus;
    if (
      !selectedStoryId ||
      (adaptStatus !== "QUEUED" && adaptStatus !== "RUNNING")
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const updated = await apiClient.getStoryById(selectedStoryId);
        syncStoryEditor(updated);
        const nextStatus = updated.metadata?.adaptation?.adaptationStatus;
        if (nextStatus === "COMPLETED" || nextStatus === "FAILED") {
          setIsAdapting(false);
          void loadDashboardData();
        }
      } catch {
        // Ignore transient polling error
      }
    }, 1500);

    return () => clearInterval(timer);
  }, [selectedStoryId, selectedStoryDetail, syncStoryEditor, loadDashboardData]);

  // Poll active comic workflow until COMPLETED or FAILED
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

        if (updated.status === "COMPLETED" || updated.status === "FAILED") {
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

  async function handleSelectStory(id: string) {
    setSelectedStoryId(id);
    setManualPrompt(null);
    setStatusMessage(null);
    try {
      const detail = await apiClient.getStoryById(id);
      syncStoryEditor(detail);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể tải câu chuyện",
      );
    }
  }

  async function handleCreateStory(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !originalText.trim()) return;

    setIsSubmittingStory(true);
    setErrorMessage(null);
    setStatusMessage(null);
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
      syncStoryEditor(created);
      setStatusMessage("Đã lưu câu chuyện mới! Bạn có thể bấm 'AI Chuyển Thể Kịch Bản' ở bước 2.");
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi tạo câu chuyện",
      );
    } finally {
      setIsSubmittingStory(false);
    }
  }

  async function handleAdaptStory() {
    if (!selectedStoryId) return;
    setIsAdapting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await apiClient.adaptStory(selectedStoryId, {
        provider: adaptProvider,
        targetPanelCount: editPanelCount,
      });
      const updated = await apiClient.getStoryById(selectedStoryId);
      syncStoryEditor(updated);
      setStatusMessage("Đã đẩy yêu cầu phân tích kịch bản vào hàng đợi AI...");
    } catch (error) {
      setIsAdapting(false);
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi chạy Story Adaptation",
      );
    }
  }

  async function handleLoadManualPrompt() {
    if (!selectedStoryId) return;
    try {
      const res = await apiClient.getAdaptationPrompt(
        selectedStoryId,
        editPanelCount,
      );
      setManualPrompt(res.prompt);
      if (navigator?.clipboard) {
        await navigator.clipboard.writeText(res.prompt).catch(() => {});
        setStatusMessage("Đã tạo Prompt & copy vào Clipboard để bạn dán vào Google Pro!");
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể tạo prompt thủ công",
      );
    }
  }

  async function handleImportManualJson() {
    if (!selectedStoryId || !manualJsonInput.trim()) return;
    setIsSavingAdaptation(true);
    setErrorMessage(null);
    try {
      const cleaned = manualJsonInput
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const parsed = JSON.parse(cleaned);
      const updated = await apiClient.updateAdaptation(selectedStoryId, parsed);
      syncStoryEditor(updated);
      setManualJsonInput("");
      setStatusMessage("Đã nạp JSON kịch bản từ Google Pro thành công!");
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? `Lỗi import JSON: ${error.message}`
          : "JSON không đúng định dạng kịch bản",
      );
    } finally {
      setIsSavingAdaptation(false);
    }
  }

  async function handleSaveAdaptation(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStoryId) return;
    setIsSavingAdaptation(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const updated = await apiClient.updateAdaptation(selectedStoryId, {
        summary: editSummary,
        openingHook: editOpeningHook,
        coreConflict: editCoreConflict,
        ending: editEnding,
        tone: editTone,
        recommendedPanelCount: editPanelCount,
        emotionalBeats:
          editBeats.length > 0
            ? editBeats
            : [{ beatOrder: 1, stage: "HOOK", summary: editOpeningHook }],
        characters: editCharacters,
      });
      syncStoryEditor(updated);
      setStatusMessage("Đã lưu chỉnh sửa kịch bản chuyển thể.");
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi lưu kịch bản",
      );
    } finally {
      setIsSavingAdaptation(false);
    }
  }

  async function handleApproveStory() {
    if (!selectedStoryId) return;
    setIsApprovingStory(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const approved = await apiClient.approveStory(selectedStoryId);
      syncStoryEditor(approved);
      setStatusMessage("Đã duyệt kịch bản (READY)! Sẵn sàng tạo Comic.");
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi duyệt kịch bản",
      );
    } finally {
      setIsApprovingStory(false);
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

  const adaptationMeta = selectedStoryDetail?.metadata?.adaptation;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Header */}
      <header className="border-b border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              StoryCanvas AI — Studio Dashboard
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Sprint 2: Story Adaptation Engine • Gemini / OpenAI / Google Pro Bridge
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {aiStatus && (
              <span className="rounded-full border border-zinc-200 bg-zinc-100 px-3 py-1 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-800">
                LLM:{" "}
                {aiStatus.configured.gemini
                  ? "Gemini API Ready"
                  : aiStatus.configured.openai
                    ? "OpenAI API Ready"
                    : "Fallback Mode (Chưa gắn API key)"}
              </span>
            )}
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

      <main className="mx-auto max-w-7xl space-y-6 p-6">
        {errorMessage && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            {errorMessage}
          </div>
        )}
        {statusMessage && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
            {statusMessage}
          </div>
        )}

        {/* Row 1: Create Story + Create Comic */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* 1. Create Story Form */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-semibold">
              1. Nhập Câu Chuyện Mới (Story Input)
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Dán nội dung câu chuyện đời thường (tiếng Việt) vào đây.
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
                  placeholder="VD: Cậu con trai về phòng ôn bài..."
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
                  placeholder="Nhập hoặc dán toàn bộ nội dung câu chuyện..."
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

          {/* 3. Trigger Comic Generation Workflow */}
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-semibold">
              3. Khởi Tạo Comic &amp; Đẩy Vào Queue (10–20 Panels)
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Chọn câu chuyện đã duyệt, phong cách vẽ và số lượng khung tranh.
            </p>

            <form onSubmit={handleCreateComic} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Chọn Câu Chuyện ({stories.length})
                </label>
                <select
                  value={selectedStoryId}
                  onChange={(e) => void handleSelectStory(e.target.value)}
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
                  max={24}
                  value={targetPanelCount}
                  onChange={(e) => setTargetPanelCount(Number(e.target.value))}
                  className="mt-2 w-full"
                />
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>4 panels</span>
                  <span>12 panels (Khuyên dùng)</span>
                  <span>24 panels</span>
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
                    <strong>Current Step:</strong>{" "}
                    <code className="font-mono">
                      {activeWorkflow.currentStep ?? "N/A"}
                    </code>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Row 2: Sprint 2 — Story Adaptation Engine & Human Checkpoint #2 */}
        {selectedStoryDetail && (
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 pb-4 dark:border-zinc-800">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold">
                    2. Story Adaptation Engine — Duyệt &amp; Sửa Kịch Bản (Checkpoint #2)
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                      selectedStoryDetail.status === "READY"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    }`}
                  >
                    {selectedStoryDetail.status}
                  </span>
                  {adaptationMeta?.adaptationStatus && (
                    <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-mono text-xs font-medium text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                      AI: {adaptationMeta.adaptationStatus}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  Đang xem: <strong>{selectedStoryDetail.title}</strong>
                  {adaptationMeta?.llmTelemetry && (
                    <>
                      {" "}
                      • Provider:{" "}
                      <code className="font-mono">
                        {adaptationMeta.llmTelemetry.provider}/
                        {adaptationMeta.llmTelemetry.model}
                      </code>{" "}
                      ({adaptationMeta.llmTelemetry.latencyMs}ms)
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={adaptProvider}
                  onChange={(e) =>
                    setAdaptProvider(
                      e.target.value as "auto" | "gemini" | "openai" | "fallback",
                    )
                  }
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="auto">Auto (Ưu tiên Gemini)</option>
                  <option value="gemini">Gemini API</option>
                  <option value="openai">OpenAI API</option>
                  <option value="fallback">Fallback Offline</option>
                </select>
                <button
                  type="button"
                  onClick={handleAdaptStory}
                  disabled={isAdapting}
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {isAdapting
                    ? "AI đang phân tích..."
                    : "AI Chuyển Thể Kịch Bản"}
                </button>
                <button
                  type="button"
                  onClick={handleLoadManualPrompt}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  Copy Prompt (Google Pro Bridge)
                </button>
              </div>
            </div>

            {/* Google Pro Manual Bridge Panel */}
            {manualPrompt && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/30">
                <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                  Google Pro Bridge (0đ API): Copy Prompt bên dưới dán vào Google Pro, sau đó dán JSON kết quả vào ô bên phải để nạp vào hệ thống
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <textarea
                    readOnly
                    rows={5}
                    value={manualPrompt}
                    className="w-full rounded-lg border border-amber-200 bg-white p-2 font-mono text-[11px] dark:border-amber-800 dark:bg-zinc-950"
                  />
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={manualJsonInput}
                      onChange={(e) => setManualJsonInput(e.target.value)}
                      placeholder="Dán JSON kịch bản nhận được từ Google Pro vào đây..."
                      className="w-full rounded-lg border border-amber-200 bg-white p-2 font-mono text-[11px] dark:border-amber-800 dark:bg-zinc-950"
                    />
                    <button
                      type="button"
                      onClick={handleImportManualJson}
                      disabled={isSavingAdaptation || !manualJsonInput.trim()}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 disabled:opacity-50"
                    >
                      Nạp JSON Kịch Bản
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Side-by-side: Original Story vs Adapted Script & Characters */}
            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Original Text */}
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Nội dung gốc
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                    {selectedStoryDetail.originalText}
                  </p>
                </div>

                {/* Extracted Characters */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Nhân vật trích xuất ({editCharacters.length})
                  </h3>
                  {editCharacters.length === 0 ? (
                    <p className="mt-2 text-xs text-zinc-400">
                      Chưa có nhân vật. Hãy bấm &quot;AI Chuyển Thể Kịch Bản&quot;.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      {editCharacters.map((ch, idx) => (
                        <div
                          key={`${ch.name}-${idx}`}
                          className="rounded-lg border border-zinc-200 bg-white p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                        >
                          <div className="font-semibold">{ch.name}</div>
                          {ch.description && (
                            <div className="mt-0.5 text-zinc-500">
                              {ch.description}
                            </div>
                          )}
                          <div className="mt-1 font-mono text-[11px] text-zinc-400">
                            Tóc: {ch.appearance?.hairStyle} • Màu:{" "}
                            {ch.clothing?.colors}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Editable Adaptation Script */}
              <form
                onSubmit={handleSaveAdaptation}
                className="lg:col-span-8 space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Opening Hook (Câu mở đầu thu hút)
                    </label>
                    <input
                      type="text"
                      value={editOpeningHook}
                      onChange={(e) => setEditOpeningHook(e.target.value)}
                      required
                      placeholder="Câu dẫn mở đầu ở panel 1..."
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Tông giọng (Tone)
                      </label>
                      <input
                        type="text"
                        value={editTone}
                        onChange={(e) => setEditTone(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Số Panel gợi ý
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={editPanelCount}
                        onChange={(e) =>
                          setEditPanelCount(Number(e.target.value))
                        }
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Tóm tắt cốt truyện (Summary)
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Xung đột chính (Core Conflict)
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={editCoreConflict}
                      onChange={(e) => setEditCoreConflict(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Cái kết / Cú chốt (Ending)
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={editEnding}
                      onChange={(e) => setEditEnding(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </div>
                </div>

                {editBeats.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Nhịp cảm xúc (Emotional Beats)
                    </label>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {editBeats.map((beat, idx) => (
                        <div
                          key={beat.beatOrder}
                          className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                        >
                          <div className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                            #{beat.beatOrder} • {beat.stage}
                          </div>
                          <input
                            type="text"
                            value={beat.summary}
                            onChange={(e) => {
                              const next = [...editBeats];
                              next[idx] = { ...beat, summary: e.target.value };
                              setEditBeats(next);
                            }}
                            className="mt-1 w-full rounded border border-zinc-200 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={isSavingAdaptation}
                    className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    {isSavingAdaptation ? "Đang lưu..." : "Lưu Chỉnh Sửa"}
                  </button>
                  <button
                    type="button"
                    onClick={handleApproveStory}
                    disabled={
                      isApprovingStory ||
                      !editSummary ||
                      !editCoreConflict ||
                      !editEnding
                    }
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {isApprovingStory
                      ? "Đang duyệt..."
                      : "Duyệt Kịch Bản (READY)"}
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {/* Row 3: Stories List + Comics List */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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
                  <div
                    key={st.id}
                    onClick={() => void handleSelectStory(st.id)}
                    className={`cursor-pointer rounded-lg p-3 transition hover:bg-zinc-50 dark:hover:bg-zinc-800/60 ${
                      selectedStoryId === st.id
                        ? "bg-zinc-100 dark:bg-zinc-800"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-medium">{st.title}</h3>
                      <span className="rounded bg-zinc-200 px-2 py-0.5 font-mono text-xs dark:bg-zinc-700">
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
                          Comic:{" "}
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
