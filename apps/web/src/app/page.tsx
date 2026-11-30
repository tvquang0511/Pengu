"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ArtStyleResponseDto,
  CharacterDraftDto,
  ComicResponseDto,
  DialogueLineDto,
  EmotionalBeatDto,
  StoryResponseDto,
  StoryboardPanelDraftDto,
  WorkflowResponseDto,
} from "@/types/api";
import Link from "next/link";
import {
  apiClient,
  type ComicDetailResponse,
  type ComicVersionDetail,
  type PanelAssetDetail,
  type PanelGenerationJobDetail,
} from "@/lib/api";
import { PanelUploadControls } from "@/components/studio/PanelUploadControls";
import { TikTokExportBar } from "@/components/studio/TikTokExportBar";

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

  // Create Comic & Storyboard Editor states (Sprint 3)
  const [selectedArtStyleId, setSelectedArtStyleId] = useState("");
  const [targetPanelCount, setTargetPanelCount] = useState(12);
  const [selectedComicDetail, setSelectedComicDetail] =
    useState<ComicDetailResponse | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string>("");
  const [editablePanels, setEditablePanels] = useState<
    Array<
      StoryboardPanelDraftDto & {
        id?: string;
        status?: string;
        assets?: PanelAssetDetail[];
        generationJobs?: PanelGenerationJobDetail[];
      }
    >
  >([]);
  const [storyboardPrompt, setStoryboardPrompt] = useState<string | null>(null);
  const [storyboardJsonInput, setStoryboardJsonInput] = useState("");
  const [imageProvider, setImageProvider] = useState<
    "auto" | "cloudflare" | "gemini" | "openai" | "fallback"
  >("auto");
  const [isGeneratingImages, setIsGeneratingImages] = useState(false);
  const [renderLayoutMode, setRenderLayoutMode] = useState<
    "CAROUSEL" | "GRID" | "VERTICAL"
  >("CAROUSEL");
  const [renderedPages, setRenderedPages] = useState<PanelAssetDetail[]>([]);
  const [isRenderingComic, setIsRenderingComic] = useState(false);
  const [isApprovingFinalComic, setIsApprovingFinalComic] = useState(false);

  // Discovery Inbox states (Sprint 4 - Content Intelligence)
  const [candidates, setCandidates] = useState<StoryResponseDto[]>([]);
  const [rssUrl, setRssUrl] = useState("");
  const [batchUrlsText, setBatchUrlsText] = useState("");
  const [minScoreFilter, setMinScoreFilter] = useState(0);
  const [decisionFilter, setDecisionFilter] = useState("PENDING");
  const [isCollecting, setIsCollecting] = useState(false);

  const [isSubmittingStory, setIsSubmittingStory] = useState(false);
  const [isAdapting, setIsAdapting] = useState(false);
  const [isSavingAdaptation, setIsSavingAdaptation] = useState(false);
  const [isApprovingStory, setIsApprovingStory] = useState(false);
  const [isSubmittingComic, setIsSubmittingComic] = useState(false);
  const [isSavingStoryboard, setIsSavingStoryboard] = useState(false);
  const [isApprovingStoryboard, setIsApprovingStoryboard] = useState(false);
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

  const syncStoryboardEditor = useCallback(
    (comic: ComicDetailResponse, preferredVersionId?: string) => {
      setSelectedComicDetail(comic);
      const versions = comic.versions ?? [];
      if (versions.length === 0) {
        setSelectedVersionId("");
        setEditablePanels([]);
        return;
      }
      const targetVersion: ComicVersionDetail =
        versions.find((v) => v.id === preferredVersionId) ?? versions[0];
      setSelectedVersionId(targetVersion.id);
      const existingRendered = targetVersion.panels
        .flatMap((p) => p.assets ?? [])
        .filter((a) => a.type === "COMIC_PAGE");
      if (existingRendered.length > 0) {
        setRenderedPages(existingRendered);
      }
      setEditablePanels(
        targetVersion.panels.map((p) => ({
          id: p.id,
          status: p.status,
          panelNumber: p.panelNumber,
          sceneDescription: p.sceneDescription ?? "",
          actionDescription: p.actionDescription ?? "",
          expressionDescription: p.expressionDescription ?? "",
          cameraAngle: p.cameraAngle ?? "MEDIUM_SHOT",
          background: p.background ?? "",
          narration: p.narration ?? "",
          dialogue: Array.isArray(p.dialogue) ? p.dialogue : [],
          assets: p.assets ?? [],
          generationJobs: p.generationJobs ?? [],
          characters: (p.characters ?? []).map((pc) => ({
            characterId: pc.characterId,
            characterName: pc.character.name,
            action: pc.action ?? undefined,
            expression: pc.expression ?? undefined,
          })),
        })),
      );
    },
    [],
  );

  const loadDashboardData = useCallback(async () => {
    try {
      const [
        healthData,
        aiData,
        storiesData,
        comicsData,
        artStylesData,
        candidatesData,
      ] = await Promise.all([
        apiClient.getHealth(),
        apiClient.getAiStatus(),
        apiClient.getStories(),
        apiClient.getComics(),
        apiClient.getArtStyles(),
        apiClient.getDiscoveryCandidates({
          minScore: minScoreFilter,
          decision: decisionFilter,
        }),
      ]);

      setHealth(healthData);
      setAiStatus(aiData);
      setStories(storiesData);
      setComics(comicsData);
      setArtStyles(artStylesData);
      setCandidates(candidatesData);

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
  }, [
    selectedStoryId,
    selectedArtStyleId,
    minScoreFilter,
    decisionFilter,
    syncStoryEditor,
  ]);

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
          syncStoryboardEditor(detail);
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 1500);

    return () => clearInterval(timer);
  }, [activeWorkflow, loadDashboardData, syncStoryboardEditor]);

  // Poll comic details while generating panel images
  useEffect(() => {
    if (!selectedComicDetail || !isGeneratingImages) return;

    const timer = setInterval(async () => {
      try {
        const updated = await apiClient.getComicById(selectedComicDetail.id);
        syncStoryboardEditor(updated, selectedVersionId);
        const currentVer =
          updated.versions?.find((v) => v.id === selectedVersionId) ??
          updated.versions?.[0];
        const stillGenerating = currentVer?.panels.some(
          (p) => p.status === "GENERATING",
        );
        const allHaveAssets = currentVer?.panels.every(
          (p) => (p.assets?.length ?? 0) > 0,
        );
        if (!stillGenerating && allHaveAssets) {
          setIsGeneratingImages(false);
        }
      } catch {
        // Ignore transient polling error
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [
    selectedComicDetail,
    selectedVersionId,
    isGeneratingImages,
    syncStoryboardEditor,
  ]);

  async function handleGenerateCharacterSheet(characterId: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await apiClient.generateCharacterSheet(characterId, imageProvider);
      setStatusMessage(
        "Đã đẩy job tạo Character Reference Sheet vào hàng đợi! Bấm Làm mới sau vài giây để xem ảnh.",
      );
      setTimeout(() => void loadDashboardData(), 2500);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi tạo Character Sheet",
      );
    }
  }

  async function handleGenerateAllPanelImages() {
    if (!selectedComicDetail || !selectedVersionId) return;
    setIsGeneratingImages(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await apiClient.generateVersionImages(
        selectedComicDetail.id,
        selectedVersionId,
        imageProvider,
      );
      setStatusMessage(
        `Đã đẩy ${res.queuedPanels} panel vào hàng đợi sinh ảnh (${imageProvider})...`,
      );
    } catch (error) {
      setIsGeneratingImages(false);
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi sinh ảnh panels",
      );
    }
  }

  async function handleRegeneratePanel(panelId: string) {
    setIsGeneratingImages(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await apiClient.regeneratePanel(panelId, { provider: imageProvider });
      setStatusMessage("Đang vẽ lại riêng panel được chọn...");
    } catch (error) {
      setIsGeneratingImages(false);
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi vẽ lại panel",
      );
    }
  }

  async function handleSelectPanelAsset(panelId: string, assetId: string) {
    if (!selectedComicDetail) return;
    try {
      await apiClient.selectPanelAsset(panelId, assetId);
      const updated = await apiClient.getComicById(selectedComicDetail.id);
      syncStoryboardEditor(updated, selectedVersionId);
      setStatusMessage("Đã chọn ảnh hiển thị cho panel!");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể chọn ảnh panel",
      );
    }
  }

  async function handleRenderComicPages() {
    if (!selectedComicDetail || !selectedVersionId) return;
    setIsRenderingComic(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await apiClient.renderComicVersion(
        selectedComicDetail.id,
        selectedVersionId,
        renderLayoutMode,
      );
      setRenderedPages(res.pages);
      setStatusMessage(
        `Đã ghép xong ${res.totalPages} trang Comic PNG (1080x1350) kèm khung & chữ tiếng Việt!`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi render Comic PNG",
      );
    } finally {
      setIsRenderingComic(false);
    }
  }

  async function handleApproveFinalComic() {
    if (!selectedComicDetail) return;
    setIsApprovingFinalComic(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const updated = await apiClient.approveComic(selectedComicDetail.id);
      syncStoryboardEditor(updated, selectedVersionId);
      setStatusMessage(
        "Chúc mừng! Bộ Comic đã được duyệt hoàn chỉnh (APPROVED) và sẵn sàng đăng mạng xã hội!",
      );
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi duyệt xuất bản Comic",
      );
    } finally {
      setIsApprovingFinalComic(false);
    }
  }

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

  async function handleCollectRss(e: React.FormEvent) {
    e.preventDefault();
    if (!rssUrl.trim()) return;
    setIsCollecting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await apiClient.collectFromRss({
        feedUrl: rssUrl.trim(),
        limit: 10,
        autoScore: true,
      });
      setRssUrl("");
      setStatusMessage(
        `Đã thu thập ${res.collectedCount} câu chuyện mới (bỏ qua ${res.skippedDuplicates} bài trùng lặp). AI đang chấm điểm...`,
      );
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi thu thập từ RSS",
      );
    } finally {
      setIsCollecting(false);
    }
  }

  async function handleCollectUrls(e: React.FormEvent) {
    e.preventDefault();
    const urls = batchUrlsText
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter((u) => u.startsWith("http"));
    if (urls.length === 0) return;

    setIsCollecting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await apiClient.collectFromUrls({
        urls,
        autoScore: true,
      });
      setBatchUrlsText("");
      setStatusMessage(
        `Đã thu thập ${res.collectedCount} bài viết từ URL (bỏ qua ${res.skippedDuplicates} bài trùng lặp). AI đang chấm điểm...`,
      );
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi thu thập từ URLs",
      );
    } finally {
      setIsCollecting(false);
    }
  }

  async function handleDecideCandidate(
    id: string,
    decision: "APPROVED" | "REJECTED",
  ) {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await apiClient.decideCandidate(id, {
        decision,
        autoAdapt: decision === "APPROVED",
      });
      if (decision === "APPROVED") {
        setSelectedStoryId(id);
        const detail = await apiClient.getStoryById(id);
        syncStoryEditor(detail);
        setStatusMessage(
          "Đã duyệt câu chuyện từ Discovery Inbox & đẩy sang AI Chuyển thể kịch bản!",
        );
      } else {
        setStatusMessage("Đã bỏ qua câu chuyện ứng viên.");
      }
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi xử lý ứng viên",
      );
    }
  }

  async function handleRescoreCandidate(id: string) {
    try {
      await apiClient.scoreCandidate(id);
      setStatusMessage("Đã đẩy yêu cầu chấm điểm lại vào hàng đợi AI.");
      await loadDashboardData();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Không thể chấm điểm lại",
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
      setStatusMessage(
        "Đã lưu câu chuyện mới! Bạn có thể bấm 'AI Chuyển Thể Kịch Bản' ở bước 2.",
      );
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
        setStatusMessage(
          "Đã tạo Prompt & copy vào Clipboard để bạn dán vào Google Pro!",
        );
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
    setStatusMessage(null);
    try {
      const response = await apiClient.createComic({
        storyId: selectedStoryId,
        artStyleId: selectedArtStyleId || undefined,
        targetPanelCount,
      });

      const wf = await apiClient.getWorkflow(response.workflowId);
      setActiveWorkflow(wf);
      setStatusMessage(
        `Đã đẩy job tạo Storyboard ${targetPanelCount} panels vào hàng đợi AI...`,
      );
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
    setStoryboardPrompt(null);
    try {
      const detail = await apiClient.getComicById(comicId);
      syncStoryboardEditor(detail);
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

  async function handleCreateNewVersion() {
    if (!selectedComicDetail) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await apiClient.createComicVersion(selectedComicDetail.id, {
        targetPanelCount,
        provider: adaptProvider,
      });
      const wf = await apiClient.getWorkflow(res.workflowId);
      setActiveWorkflow(wf);
      setStatusMessage("Đang tạo phiên bản Storyboard mới (không ghi đè bản cũ)...");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể tạo phiên bản Storyboard mới",
      );
    }
  }

  async function handleLoadStoryboardPrompt() {
    if (!selectedComicDetail) return;
    try {
      const res = await apiClient.getStoryboardPrompt(
        selectedComicDetail.id,
        targetPanelCount,
      );
      setStoryboardPrompt(res.prompt);
      if (navigator?.clipboard) {
        await navigator.clipboard.writeText(res.prompt).catch(() => {});
        setStatusMessage(
          "Đã tạo Storyboard Prompt & copy vào Clipboard để dán vào Google Pro!",
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Không thể tạo Storyboard Prompt",
      );
    }
  }

  async function handleImportStoryboardJson() {
    if (!selectedComicDetail || !selectedVersionId || !storyboardJsonInput.trim())
      return;
    setIsSavingStoryboard(true);
    setErrorMessage(null);
    try {
      const cleaned = storyboardJsonInput
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const parsed = JSON.parse(cleaned);
      const updated = await apiClient.updateVersionPanels(
        selectedComicDetail.id,
        selectedVersionId,
        parsed,
      );
      syncStoryboardEditor(updated, selectedVersionId);
      setStoryboardJsonInput("");
      setStatusMessage("Đã nạp JSON Storyboard từ Google Pro thành công!");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? `Lỗi import Storyboard JSON: ${error.message}`
          : "JSON không đúng định dạng Storyboard",
      );
    } finally {
      setIsSavingStoryboard(false);
    }
  }

  async function handleSaveStoryboard() {
    if (!selectedComicDetail || !selectedVersionId) return;
    setIsSavingStoryboard(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const updated = await apiClient.updateVersionPanels(
        selectedComicDetail.id,
        selectedVersionId,
        {
          panels: editablePanels.map((p, idx) => ({
            panelNumber: idx + 1,
            sceneDescription: p.sceneDescription || `Khung ${idx + 1}`,
            actionDescription: p.actionDescription ?? "",
            expressionDescription: p.expressionDescription ?? "",
            cameraAngle: p.cameraAngle ?? "MEDIUM_SHOT",
            background: p.background ?? "",
            narration: p.narration?.trim() ? p.narration.trim() : null,
            dialogue: (p.dialogue ?? []).filter((d) => d.text.trim().length > 0),
            characters: p.characters ?? [],
          })),
        },
      );
      syncStoryboardEditor(updated, selectedVersionId);
      setStatusMessage("Đã lưu toàn bộ chỉnh sửa Storyboard!");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi lưu Storyboard",
      );
    } finally {
      setIsSavingStoryboard(false);
    }
  }

  async function handleApproveStoryboard() {
    if (!selectedComicDetail || !selectedVersionId) return;
    setIsApprovingStoryboard(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const updated = await apiClient.approveStoryboardVersion(
        selectedComicDetail.id,
        selectedVersionId,
      );
      syncStoryboardEditor(updated, selectedVersionId);
      setStatusMessage(
        "Đã chốt Storyboard (APPROVED)! Sẵn sàng bước sang Sprint 4 (Tạo ảnh nhân vật & từng panel).",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Lỗi khi chốt Storyboard",
      );
    } finally {
      setIsApprovingStoryboard(false);
    }
  }

  function updatePanelField(
    index: number,
    patch: Partial<(typeof editablePanels)[number]>,
  ) {
    setEditablePanels((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  }

  function addDialogueLine(panelIndex: number) {
    const defaultSpeaker =
      selectedComicDetail?.story?.characters?.[0]?.name ?? "Nhân vật";
    const current = editablePanels[panelIndex]?.dialogue ?? [];
    if (current.length >= 4) return;
    updatePanelField(panelIndex, {
      dialogue: [
        ...current,
        { speaker: defaultSpeaker, text: "", position: "top-right" },
      ],
    });
  }

  function updateDialogueLine(
    panelIndex: number,
    lineIndex: number,
    patch: Partial<DialogueLineDto>,
  ) {
    const current = editablePanels[panelIndex]?.dialogue ?? [];
    const next = current.map((d, i) => (i === lineIndex ? { ...d, ...patch } : d));
    updatePanelField(panelIndex, { dialogue: next });
  }

  function removeDialogueLine(panelIndex: number, lineIndex: number) {
    const current = editablePanels[panelIndex]?.dialogue ?? [];
    updatePanelField(panelIndex, {
      dialogue: current.filter((_, i) => i !== lineIndex),
    });
  }

  function addBlankPanel() {
    if (editablePanels.length >= 30) return;
    setEditablePanels((prev) => [
      ...prev,
      {
        panelNumber: prev.length + 1,
        sceneDescription: `Khung cảnh #${prev.length + 1}`,
        actionDescription: "",
        expressionDescription: "",
        cameraAngle: "MEDIUM_SHOT",
        background: "",
        narration: "",
        dialogue: [],
        characters: [],
        status: "PENDING",
      },
    ]);
  }

  function removePanel(index: number) {
    if (editablePanels.length <= 1) return;
    setEditablePanels((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((p, idx) => ({ ...p, panelNumber: idx + 1 })),
    );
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
              Sprint 3: Storyboard Engine • 4–20 Panels, Versioning &amp; Dialogue Editor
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
                    : "Fallback Mode"}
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

        {/* Row 0: Sprint 4 — Content Intelligence & Discovery Inbox (Checkpoint #1) */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 pb-4 dark:border-zinc-800">
            <div>
              <h2 className="text-base font-semibold">
                0. Content Intelligence — Tìm Kiếm &amp; Lọc Nguồn Nội Dung (Checkpoint #1)
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Thu thập bài viết từ RSS Feed hoặc danh sách URL, khử trùng lặp và để AI chấm điểm tiềm năng chuyển thể Comic.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={minScoreFilter}
                onChange={(e) => setMinScoreFilter(Number(e.target.value))}
                className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value={0}>Mọi điểm AI</option>
                <option value={60}>Điểm AI &gt;= 60</option>
                <option value={75}>Điểm AI &gt;= 75</option>
                <option value={85}>Điểm AI &gt;= 85</option>
              </select>
              <select
                value={decisionFilter}
                onChange={(e) => setDecisionFilter(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="PENDING">Chờ duyệt (PENDING)</option>
                <option value="APPROVED">Đã chọn (APPROVED)</option>
                <option value="REJECTED">Đã bỏ qua (REJECTED)</option>
                <option value="ALL">Tất cả</option>
              </select>
              <button
                type="button"
                onClick={() => void loadDashboardData()}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                Làm mới
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/20">
            <span className="text-zinc-700 dark:text-zinc-300">
              Muốn quản lý kho nguồn Tâm sự, quét hàng loạt và đọc trọn bài bóc bằng Readability gọn gàng hơn?
            </span>
            <Link
              href="/collector"
              className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700"
            >
              Mở trang Content Collector →
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <form onSubmit={handleCollectRss} className="flex gap-2">
              <input
                type="url"
                value={rssUrl}
                onChange={(e) => setRssUrl(e.target.value)}
                placeholder="Dán link RSS / Atom Feed (VD: https://vnexpress.net/rss/cuoi.rss)"
                className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
              <button
                type="submit"
                disabled={isCollecting || !rssUrl.trim()}
                className="rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
              >
                {isCollecting ? "Đang cào..." : "Thu thập RSS"}
              </button>
            </form>

            <form onSubmit={handleCollectUrls} className="flex gap-2">
              <textarea
                rows={1}
                value={batchUrlsText}
                onChange={(e) => setBatchUrlsText(e.target.value)}
                placeholder="Hoặc dán 1 hoặc nhiều URL bài viết (mỗi dòng 1 URL)..."
                className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
              <button
                type="submit"
                disabled={isCollecting || !batchUrlsText.trim()}
                className="rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
              >
                {isCollecting ? "Đang lấy..." : "Thu thập URLs"}
              </button>
            </form>
          </div>

          <div className="mt-4 space-y-2.5">
            {candidates.length === 0 ? (
              <p className="py-4 text-center text-xs text-zinc-400">
                Chưa có bài viết ứng viên nào khớp bộ lọc. Hãy nhập RSS Feed hoặc URL ở trên để thu thập.
              </p>
            ) : (
              candidates.map((cand) => {
                const disc = cand.metadata?.discovery;
                const score = disc?.score;
                return (
                  <div
                    key={cand.id}
                    className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-indigo-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                          {score ? `${score.overallScore}/100` : disc?.scoringStatus ?? "IDLE"}
                        </span>
                        <h3 className="text-sm font-semibold">{cand.title}</h3>
                        <span className="rounded bg-zinc-200 px-1.5 py-0.5 font-mono text-[10px] dark:bg-zinc-800">
                          {disc?.sourceName ?? "Internet"}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
                        {cand.originalText}
                      </p>
                      {score && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-zinc-500">
                          <span>Hook: {score.hookScore}</span>
                          <span>Visual: {score.visualScore}</span>
                          <span>Emotion: {score.emotionScore}</span>
                          <span className="italic text-zinc-600 dark:text-zinc-300">
                            &ldquo;{score.reasoning}&rdquo;
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRescoreCandidate(cand.id)}
                        className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                      >
                        Chấm lại
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleDecideCandidate(cand.id, "REJECTED")
                        }
                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950"
                      >
                        Bỏ qua
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleDecideCandidate(cand.id, "APPROVED")
                        }
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                      >
                        Chọn &amp; Chuyển Thể
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Row 1: Create Story + Create Comic */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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

          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-semibold">
              3. Tạo Comic &amp; Sinh Storyboard AI (10–20 Panels)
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
                  : "Tạo Comic & Sinh Storyboard AI"}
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

        {/* Row 2: Sprint 2 — Story Adaptation Engine */}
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

            {manualPrompt && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/30">
                <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                  Google Pro Bridge (0đ API): Copy Prompt bên dưới dán vào Google Pro, sau đó dán JSON kết quả vào ô bên phải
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

            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-4">
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Nội dung gốc
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                    {selectedStoryDetail.originalText}
                  </p>
                </div>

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
                      {editCharacters.map((ch, idx) => {
                        const chAny = ch as CharacterDraftDto & {
                          references?: Array<{ id: string; isPrimary: boolean }>;
                        };
                        const primaryRef = chAny.references?.[0];
                        return (
                          <div
                            key={`${ch.name}-${idx}`}
                            className="rounded-lg border border-zinc-200 bg-white p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-semibold">{ch.name}</div>
                              {ch.id && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleGenerateCharacterSheet(ch.id!)
                                  }
                                  className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                                >
                                  Tạo Character Sheet
                                </button>
                              )}
                            </div>
                            {ch.description && (
                              <div className="mt-0.5 text-zinc-500">
                                {ch.description}
                              </div>
                            )}
                            <div className="mt-1 font-mono text-[11px] text-zinc-400">
                              Tóc: {ch.appearance?.hairStyle} • Màu:{" "}
                              {ch.clothing?.colors}
                            </div>
                            {primaryRef && (
                              <div className="mt-2">
                                <img
                                  src={apiClient.getCharacterReferenceUrl(
                                    primaryRef.id,
                                  )}
                                  alt={ch.name}
                                  className="h-28 w-28 rounded-lg border border-zinc-200 object-cover dark:border-zinc-700"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <form
                onSubmit={handleSaveAdaptation}
                className="space-y-4 lg:col-span-8"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Opening Hook
                    </label>
                    <input
                      type="text"
                      value={editOpeningHook}
                      onChange={(e) => setEditOpeningHook(e.target.value)}
                      required
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Tone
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

        {/* Row 3: Sprint 3 — Storyboard Editor (Checkpoint #3) */}
        {selectedComicDetail && (
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-100 pb-4 dark:border-zinc-800">
              <div>
                <h2 className="text-base font-semibold">
                  4. Storyboard Editor — Chỉnh Sửa Phân Cảnh &amp; Lời Thoại (Checkpoint #3)
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Comic: <strong>{selectedComicDetail.title}</strong> •{" "}
                  {editablePanels.length} panels
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedComicDetail.versions &&
                  selectedComicDetail.versions.length > 0 && (
                    <select
                      value={selectedVersionId}
                      onChange={(e) =>
                        syncStoryboardEditor(selectedComicDetail, e.target.value)
                      }
                      className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-zinc-700 dark:bg-zinc-950"
                    >
                      {selectedComicDetail.versions.map((v) => (
                        <option key={v.id} value={v.id}>
                          Version v{v.versionNumber} ({v.totalPanels} panels)
                        </option>
                      ))}
                    </select>
                  )}
                <button
                  type="button"
                  onClick={handleCreateNewVersion}
                  className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                >
                  + Tạo Version Mới (AI)
                </button>
                <button
                  type="button"
                  onClick={handleLoadStoryboardPrompt}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  Copy Prompt (Google Pro)
                </button>
                <select
                  value={imageProvider}
                  onChange={(e) =>
                    setImageProvider(
                      e.target.value as
                        | "auto"
                        | "cloudflare"
                        | "gemini"
                        | "openai"
                        | "fallback",
                    )
                  }
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="auto">Image: Auto</option>
                  <option value="cloudflare">Cloudflare Flux (Free 0đ)</option>
                  <option value="gemini">Imagen (Gemini)</option>
                  <option value="openai">OpenAI Image</option>
                  <option value="fallback">Doodle SVG (0đ)</option>
                </select>
                <button
                  type="button"
                  onClick={handleGenerateAllPanelImages}
                  disabled={isGeneratingImages || editablePanels.length === 0}
                  className="rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-purple-500 disabled:opacity-50"
                >
                  {isGeneratingImages
                    ? "Đang vẽ panels..."
                    : "Sinh Ảnh Tất Cả Panels"}
                </button>
              </div>
            </div>

            {storyboardPrompt && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/30">
                <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                  Google Pro Bridge (Storyboard): Copy Prompt dán vào Google Pro, rồi dán JSON kết quả vào ô bên phải
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <textarea
                    readOnly
                    rows={5}
                    value={storyboardPrompt}
                    className="w-full rounded-lg border border-amber-200 bg-white p-2 font-mono text-[11px] dark:border-amber-800 dark:bg-zinc-950"
                  />
                  <div className="space-y-2">
                    <textarea
                      rows={4}
                      value={storyboardJsonInput}
                      onChange={(e) => setStoryboardJsonInput(e.target.value)}
                      placeholder="Dán JSON Storyboard vào đây..."
                      className="w-full rounded-lg border border-amber-200 bg-white p-2 font-mono text-[11px] dark:border-amber-800 dark:bg-zinc-950"
                    />
                    <button
                      type="button"
                      onClick={handleImportStoryboardJson}
                      disabled={isSavingStoryboard || !storyboardJsonInput.trim()}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 disabled:opacity-50"
                    >
                      Nạp JSON Storyboard
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {editablePanels.map((panel, pIdx) => (
                <div
                  key={`${panel.id ?? "new"}-${pIdx}`}
                  className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold">
                          Panel #{pIdx + 1}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            panel.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                              : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                          }`}
                        >
                          {panel.status ?? "PENDING"}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removePanel(pIdx)}
                        className="text-xs text-red-500 hover:underline"
                      >
                        Xóa
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500">
                          Góc máy
                        </label>
                        <select
                          value={panel.cameraAngle ?? "MEDIUM_SHOT"}
                          onChange={(e) =>
                            updatePanelField(pIdx, {
                              cameraAngle: e.target.value,
                            })
                          }
                          className="mt-0.5 w-full rounded border border-zinc-300 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                        >
                          <option value="WIDE_SHOT">WIDE_SHOT</option>
                          <option value="MEDIUM_SHOT">MEDIUM_SHOT</option>
                          <option value="CLOSE_UP">CLOSE_UP</option>
                          <option value="OVER_SHOULDER">OVER_SHOULDER</option>
                          <option value="TOP_DOWN">TOP_DOWN</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500">
                          Bối cảnh
                        </label>
                        <input
                          type="text"
                          value={panel.background ?? ""}
                          onChange={(e) =>
                            updatePanelField(pIdx, {
                              background: e.target.value,
                            })
                          }
                          className="mt-0.5 w-full rounded border border-zinc-300 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500">
                        Mô tả cảnh vẽ (Scene Description)
                      </label>
                      <textarea
                        rows={2}
                        value={panel.sceneDescription}
                        onChange={(e) =>
                          updatePanelField(pIdx, {
                            sceneDescription: e.target.value,
                          })
                        }
                        className="mt-0.5 w-full rounded border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                      />
                    </div>

                    {/* Panel Image Preview & Regeneration (Sprint 5) */}
                    {panel.id && (
                      <div className="rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-zinc-500">
                            Artwork ({panel.assets?.length ?? 0} bản)
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleRegeneratePanel(panel.id!)}
                            className="rounded border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-medium text-purple-700 hover:bg-purple-100 dark:border-purple-800 dark:bg-purple-950 dark:text-purple-300"
                          >
                            Regenerate Panel
                          </button>
                        </div>
                        <PanelUploadControls
                          panelId={panel.id}
                          panelNumber={pIdx + 1}
                          onUploaded={async () => {
                            if (!selectedComicDetail) return;
                            const updated = await apiClient.getComicById(
                              selectedComicDetail.id,
                            );
                            syncStoryboardEditor(updated, selectedVersionId);
                          }}
                        />
                        {(() => {
                          const selectedAsset =
                            panel.assets?.find((a) => a.isSelected) ??
                            panel.assets?.[0];
                          if (!selectedAsset) {
                            return (
                              <div className="mt-2 flex h-32 items-center justify-center rounded border border-dashed border-zinc-200 text-[11px] text-zinc-400 dark:border-zinc-700">
                                Chưa có ảnh. Bấm &quot;Sinh Ảnh&quot; hoặc &quot;Regenerate&quot;.
                              </div>
                            );
                          }
                          return (
                            <div className="mt-2 space-y-1.5">
                              <img
                                src={apiClient.getAssetContentUrl(
                                  selectedAsset.id,
                                )}
                                alt={`Panel #${pIdx + 1}`}
                                className="w-full rounded border border-zinc-200 object-contain dark:border-zinc-700"
                              />
                              {panel.assets && panel.assets.length > 1 && (
                                <div className="flex flex-wrap gap-1">
                                  {panel.assets.map((asset, aIdx) => (
                                    <button
                                      key={asset.id}
                                      type="button"
                                      onClick={() =>
                                        void handleSelectPanelAsset(
                                          panel.id!,
                                          asset.id,
                                        )
                                      }
                                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                                        asset.isSelected
                                          ? "bg-purple-600 text-white"
                                          : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                                      }`}
                                    >
                                      v{panel.assets!.length - aIdx}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500">
                        Lời dẫn (Narration Box)
                      </label>
                      <input
                        type="text"
                        value={panel.narration ?? ""}
                        onChange={(e) =>
                          updatePanelField(pIdx, { narration: e.target.value })
                        }
                        placeholder="VD: Một lúc sau, cậu ấy thở dài..."
                        className="mt-0.5 w-full rounded border border-zinc-300 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                      />
                    </div>

                    {/* Dialogue lines */}
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-medium text-zinc-500">
                          Bong bóng thoại ({panel.dialogue?.length ?? 0}/4)
                        </label>
                        <button
                          type="button"
                          onClick={() => addDialogueLine(pIdx)}
                          className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          + Thêm thoại
                        </button>
                      </div>
                      <div className="mt-1 space-y-1.5">
                        {(panel.dialogue ?? []).map((line, lIdx) => (
                          <div
                            key={lIdx}
                            className="rounded border border-zinc-200 bg-white p-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900"
                          >
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={line.speaker}
                                onChange={(e) =>
                                  updateDialogueLine(pIdx, lIdx, {
                                    speaker: e.target.value,
                                  })
                                }
                                placeholder="Người nói"
                                className="w-1/2 rounded border border-zinc-200 px-1.5 py-0.5 text-[11px] font-semibold dark:border-zinc-700 dark:bg-zinc-950"
                              />
                              <select
                                value={line.position ?? "top-right"}
                                onChange={(e) =>
                                  updateDialogueLine(pIdx, lIdx, {
                                    position: e.target.value as DialogueLineDto["position"],
                                  })
                                }
                                className="w-1/2 rounded border border-zinc-200 px-1 py-0.5 text-[10px] dark:border-zinc-700 dark:bg-zinc-950"
                              >
                                <option value="top-left">top-left</option>
                                <option value="top-right">top-right</option>
                                <option value="bottom-left">bottom-left</option>
                                <option value="bottom-right">bottom-right</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => removeDialogueLine(pIdx, lIdx)}
                                className="px-1 text-[11px] text-red-500"
                              >
                                ×
                              </button>
                            </div>
                            <input
                              type="text"
                              maxLength={120}
                              value={line.text}
                              onChange={(e) =>
                                updateDialogueLine(pIdx, lIdx, {
                                  text: e.target.value,
                                })
                              }
                              placeholder="Câu thoại tiếng Việt (tối đa 120 ký tự)"
                              className="mt-1 w-full rounded border border-zinc-200 px-1.5 py-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                            />
                            <div className="mt-0.5 text-right text-[10px] text-zinc-400">
                              {line.text.length}/120
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {panel.characters && panel.characters.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {panel.characters.map((c, cIdx) => (
                          <span
                            key={cIdx}
                            className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                          >
                            {c.characterName ?? "Nhân vật"}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <button
                type="button"
                onClick={addBlankPanel}
                className="rounded-lg border border-zinc-300 px-3.5 py-2 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                + Thêm Khung Tranh
              </button>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleSaveStoryboard}
                  disabled={isSavingStoryboard}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  {isSavingStoryboard ? "Đang lưu..." : "Lưu Storyboard"}
                </button>
                <button
                  type="button"
                  onClick={handleApproveStoryboard}
                  disabled={isApprovingStoryboard || editablePanels.length === 0}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {isApprovingStoryboard
                    ? "Đang chốt..."
                    : "Chốt Storyboard (Approve Panels)"}
                </button>
              </div>
            </div>

            {/* Sprint 6: Comic Rendering & Social Export (Checkpoint #5) */}
            <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 dark:border-emerald-900 dark:bg-emerald-950/20">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold">
                    5. Ghép Trang Comic &amp; Xuất Bản Mạng Xã Hội (Checkpoint #5)
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    Dùng SVG + Sharp đóng khung, vẽ bong bóng thoại tiếng Việt sắc nét lên ảnh panel (0đ AI, sửa chữ và render lại tức thì).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={renderLayoutMode}
                    onChange={(e) =>
                      setRenderLayoutMode(
                        e.target.value as "CAROUSEL" | "GRID" | "VERTICAL",
                      )
                    }
                    className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    <option value="CAROUSEL">Carousel (1 panel / trang 1080x1350)</option>
                    <option value="GRID">Grid 2x2 (4 panels / trang)</option>
                    <option value="VERTICAL">Vertical (2 panels / trang)</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleRenderComicPages}
                    disabled={isRenderingComic || editablePanels.length === 0}
                    className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    {isRenderingComic
                      ? "Đang render PNG..."
                      : "Render Comic PNG (SVG + Sharp)"}
                  </button>
                  <button
                    type="button"
                    onClick={handleApproveFinalComic}
                    disabled={isApprovingFinalComic}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {isApprovingFinalComic
                      ? "Đang duyệt..."
                      : "Duyệt Xuất Bản (APPROVED)"}
                  </button>
                </div>
              </div>

              {renderedPages.length > 0 &&
                selectedComicDetail &&
                selectedVersionId && (
                  <TikTokExportBar
                    comicId={selectedComicDetail.id}
                    versionId={selectedVersionId}
                    totalPages={renderedPages.length}
                  />
                )}

              {renderedPages.length > 0 && (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {renderedPages.map((pageAsset, idx) => (
                    <div
                      key={pageAsset.id}
                      className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
                    >
                      <img
                        src={apiClient.getAssetContentUrl(pageAsset.id)}
                        alt={`Comic Page ${idx + 1}`}
                        className="w-full object-contain"
                      />
                      <div className="flex items-center justify-between border-t border-zinc-100 px-3 py-2 text-xs dark:border-zinc-800">
                        <span className="font-mono font-medium">
                          Trang {idx + 1} ({pageAsset.width}x{pageAsset.height})
                        </span>
                        <a
                          href={apiClient.getAssetDownloadUrl(pageAsset.id)}
                          className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
                        >
                          Tải PNG
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Row 4: Stories List + Comics List */}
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
                        Mở Storyboard
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
