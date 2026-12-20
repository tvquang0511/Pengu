"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
import { parseLenientAiJson } from "@/shared/utils/json-extract";
import {
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";
import {
  estimateRecommendedPanels,
  getStoryDirectionMeta,
  isArtStyleCompatibleWithDirection,
  STORY_DIRECTIONS,
  type StoryDirectionId,
} from "@/features/comics/config/story-directions";
import type { ArtStyleResponseDto } from "@/features/art-styles/types";
import type { CharacterDraftDto, StoryResponseDto } from "@/features/stories/types";

const EMPTY_CHARACTER: CharacterDraftDto = {
  name: "",
  description: "",
  appearance: { hairStyle: "", distinctiveFeatures: "" },
  clothing: { top: "" },
};

export default function StoryDetailPage({ storyId }: { storyId: string }) {
  const router = useRouter();
  const toast = useToast();

  const [story, setStory] = useState<StoryResponseDto | null>(null);
  const [artStyles, setArtStyles] = useState<ArtStyleResponseDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [summary, setSummary] = useState("");
  const [openingHook, setOpeningHook] = useState("");
  const [coreConflict, setCoreConflict] = useState("");
  const [ending, setEnding] = useState("");
  const [characters, setCharacters] = useState<CharacterDraftDto[]>([]);
  const [adapting, setAdapting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonDraft, setJsonDraft] = useState("");
  const [importingJson, setImportingJson] = useState(false);

  const [selectedDirection, setSelectedDirection] =
    useState<StoryDirectionId>("CHARACTER_COMIC");
  const directionTouchedRef = useRef(false);
  const panelCountTouchedRef = useRef(false);
  const selectedArtStyleIdRef = useRef("");
  const [showAllStyles, setShowAllStyles] = useState(false);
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
      setCharacters(storyData.characters ?? []);
      setComicTitle((prev) => prev || storyData.title);

      const savedDir = storyData.metadata?.adaptation?.targetDirection as
        | StoryDirectionId
        | undefined;
      const recs =
        storyData.metadata?.directionRecommendations ??
        storyData.metadata?.discovery?.score?.directionRecommendations ??
        [];
      const topRec = recs[0];

      const resolvedInitDir = (savedDir ||
        topRec?.direction ||
        "CHARACTER_COMIC") as StoryDirectionId;

      if (!directionTouchedRef.current && (savedDir || topRec?.direction)) {
        setSelectedDirection(resolvedInitDir);
        const compatible = stylesData.filter((s) =>
          isArtStyleCompatibleWithDirection(s, resolvedInitDir),
        );
        if (!selectedArtStyleIdRef.current && compatible.length > 0) {
          selectedArtStyleIdRef.current = compatible[0].id;
          setSelectedArtStyleId(compatible[0].id);
        }
      } else if (!selectedArtStyleIdRef.current && stylesData.length > 0) {
        const def = stylesData.find((s) => s.isDefault) ?? stylesData[0];
        selectedArtStyleIdRef.current = def.id;
        setSelectedArtStyleId(def.id);
      }

      if (!panelCountTouchedRef.current) {
        const matchedRec = recs.find((r) => r.direction === resolvedInitDir);
        const suggestedPanels =
          storyData.metadata?.adaptation?.recommendedPanelCount ??
          matchedRec?.recommendedPanels ??
          estimateRecommendedPanels(storyData.originalText, resolvedInitDir);
        setTargetPanelCount(
          Math.max(4, Math.min(20, Number(suggestedPanels) || 10)),
        );
      }
    } catch (error) {
      toast.fromError(error, "Không tải được chi tiết truyện");
    } finally {
      setLoading(false);
    }
  }, [storyId, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const adaptStatus = story?.metadata?.adaptation?.adaptationStatus ?? "IDLE";

  useEffect(() => {
    if (adaptStatus !== "QUEUED" && adaptStatus !== "RUNNING") return;
    const timer = setInterval(() => {
      void loadData();
    }, 2500);
    return () => clearInterval(timer);
  }, [adaptStatus, loadData]);

  function updateCharacter(
    index: number,
    updater: (ch: CharacterDraftDto) => CharacterDraftDto,
  ) {
    setCharacters((prev) => prev.map((c, i) => (i === index ? updater(c) : c)));
  }

  function handleSelectDirection(nextDir: StoryDirectionId) {
    directionTouchedRef.current = true;
    setSelectedDirection(nextDir);
    const compatible = artStyles.filter((s) =>
      isArtStyleCompatibleWithDirection(s, nextDir),
    );
    if (
      compatible.length > 0 &&
      !compatible.some((s) => s.id === selectedArtStyleId)
    ) {
      selectedArtStyleIdRef.current = compatible[0].id;
      setSelectedArtStyleId(compatible[0].id);
    }
    if (!panelCountTouchedRef.current) {
      const recForDir = recommendationMap.get(nextDir);
      const suggested =
        recForDir?.recommendedPanels ??
        estimateRecommendedPanels(story?.originalText, nextDir);
      setTargetPanelCount(Math.max(4, Math.min(20, suggested)));
    }
  }

  async function handleRunAdaptation() {
    setAdapting(true);
    try {
      await apiClient.adaptStory(storyId, {
        provider: "auto",
        targetPanelCount,
        direction: selectedDirection,
      });
      toast.info(
        `Đã xếp hàng chuyển thể kịch bản theo hướng "${getStoryDirectionMeta(selectedDirection).name}"...`,
      );
      await loadData();
    } catch (error) {
      toast.fromError(error, "Chạy chuyển thể thất bại");
    } finally {
      setAdapting(false);
    }
  }

  async function handleCopyAdaptPrompt() {
    try {
      const res = await apiClient.getAdaptationPrompt(
        storyId,
        targetPanelCount,
        selectedDirection,
      );
      await navigator.clipboard.writeText(res.prompt);
      toast.success(
        `Đã copy prompt chuyển thể (${getStoryDirectionMeta(selectedDirection).shortLabel}) vào clipboard.`,
      );
    } catch (error) {
      toast.fromError(error, "Không copy được prompt");
    }
  }

  async function handlePasteClipboardJson() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        toast.warning("Clipboard đang trống.");
        return;
      }
      setJsonDraft(text);
      toast.info("Đã dán nội dung từ clipboard.");
    } catch (error) {
      toast.fromError(error, "Không đọc được clipboard");
    }
  }

  async function handleImportAdaptationJson() {
    if (!jsonDraft.trim()) {
      toast.warning("Hãy dán JSON chuyển thể từ ChatGPT / Gemini trước.");
      return;
    }
    setImportingJson(true);
    try {
      const parsed = parseLenientAiJson<
        Parameters<typeof apiClient.updateAdaptation>[1]
      >(jsonDraft);
      const updated = await apiClient.updateAdaptation(storyId, {
        ...parsed,
        targetDirection: selectedDirection,
      });
      setStory(updated);
      setSummary(updated.summary ?? "");
      setOpeningHook(updated.metadata?.adaptation?.openingHook ?? "");
      setCoreConflict(updated.coreConflict ?? "");
      setEnding(updated.ending ?? "");
      setCharacters(updated.characters ?? []);
      if (typeof updated.metadata?.adaptation?.recommendedPanelCount === "number") {
        setTargetPanelCount(updated.metadata.adaptation.recommendedPanelCount);
      }
      setJsonDraft("");
      setShowJsonImport(false);
      toast.success("Đã nhập JSON chuyển thể & cập nhật nhân vật thành công.");
      penguReact("STORY_ADAPTED");
    } catch (error) {
      if (error instanceof SyntaxError) {
        toast.error(
          "JSON không hợp lệ",
          "Kiểm tra lại định dạng JSON (chỉ dán khối {...} do AI trả về).",
        );
      } else {
        toast.fromError(error, "Nhập JSON chuyển thể thất bại");
      }
    } finally {
      setImportingJson(false);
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
        targetDirection: selectedDirection,
        recommendedPanelCount: targetPanelCount,
        emotionalBeats: story.metadata?.adaptation?.emotionalBeats ?? [],
        characters: characters.filter((c) => c.name.trim().length > 0),
      });
      setStory(updated);
      setCharacters(updated.characters ?? []);
      toast.success("Đã lưu kịch bản chuyển thể & thông tin nhân vật.");
      penguReact("STORY_ADAPTED");
    } catch (error) {
      toast.fromError(error, "Lưu chuyển thể thất bại");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateComic(e: React.FormEvent) {
    e.preventDefault();
    setCreatingComic(true);
    try {
      const res = await apiClient.createComic({
        storyId,
        artStyleId: selectedArtStyleId || undefined,
        direction: selectedDirection,
        title: comicTitle.trim() || story?.title,
        targetPanelCount,
        autoGenerateStoryboard: false,
      });
      toast.success(
        "Đã tạo Comic.",
        "Chọn gọi AI API hoặc Copy Prompt + Nhập JSON ở bước Storyboard.",
      );
      router.push(
        `/comics/${res.comicId}/storyboard?panels=${targetPanelCount}`,
      );
    } catch (error) {
      toast.fromError(error, "Tạo Comic thất bại");
    } finally {
      setCreatingComic(false);
    }
  }

  const directionRecommendations =
    story?.metadata?.directionRecommendations ??
    story?.metadata?.discovery?.score?.directionRecommendations ??
    [];
  const recommendationMap = new Map(
    directionRecommendations.map((r) => [r.direction, r]),
  );
  const activeDirectionMeta = getStoryDirectionMeta(selectedDirection);
  const recommendedPanelCountForSelected =
    recommendationMap.get(selectedDirection)?.recommendedPanels ??
    estimateRecommendedPanels(story?.originalText, selectedDirection);
  const compatibleArtStyles = artStyles.filter((s) =>
    isArtStyleCompatibleWithDirection(s, selectedDirection),
  );
  const visibleArtStyles =
    showAllStyles || compatibleArtStyles.length === 0
      ? artStyles
      : compatibleArtStyles;

  if (loading) {
    return (
      <div className="mt-8 sc-panel p-12 text-center font-mono text-xs uppercase tracking-[0.12em] text-ink-secondary">
        Đang tải truyện...
      </div>
    );
  }

  if (!story) {
    return (
      <div className="mt-8 sc-panel p-12 text-center">
        <p className="text-sm text-ink-secondary">Không tìm thấy truyện.</p>
        <Link
          href="/stories"
          className="mt-3 inline-block font-mono text-xs text-vermilion underline"
        >
          ← Quay lại Kho truyện
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Breadcrumb */}
      <div className="pt-5">
        <Link
          href="/stories"
          className="inline-flex min-h-11 items-center text-sm text-ink-secondary transition hover:text-ink"
        >
          ← Kho truyện
        </Link>
      </div>

      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4 pt-0 pb-7">
        <div className="min-w-0 flex-1">
          <EyebrowLabel index="PHÒNG BIÊN TẬP" className="mb-2">
            HỒ SƠ BẢN THẢO
          </EyebrowLabel>
          <h1 className="sc-display text-[clamp(32px,4.8vw,60px)]">
            {story.title}
            <span className="text-vermilion">.</span>
          </h1>
        </div>
        <StatusPill
          tone={
            adaptStatus === "COMPLETED"
              ? "ok"
              : adaptStatus === "FAILED"
                ? "danger"
                : adaptStatus === "QUEUED" || adaptStatus === "RUNNING"
                  ? "vermilion"
                  : "neutral"
          }
          pulse={adaptStatus === "QUEUED" || adaptStatus === "RUNNING"}
        >
          Kịch bản: {adaptStatus}
        </StatusPill>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Left: Original Story */}
        <article className="sc-panel p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[22px] font-bold tracking-[-0.045em] text-ink">
              Truyện gốc
            </h2>
            <span className="font-mono text-xs text-ink-secondary">
              {(story.originalText?.length ?? 0).toLocaleString("vi-VN")} KÝ TỰ
            </span>
          </div>
          {story.sourceUrl && (
            <a
              href={story.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 block truncate font-mono text-xs text-ink-secondary underline decoration-hairline hover:text-vermilion"
            >
              {story.sourceUrl}
            </a>
          )}
          <div className="mt-4 max-h-[680px] overflow-y-auto border-t border-hairline pt-4 whitespace-pre-wrap break-words text-base leading-8 text-ink">
            {story.originalText || "Không có nội dung gốc."}
          </div>
        </article>

        {/* Right: Adaptation + Create Comic */}
        <div className="grid min-w-0 gap-5">
          {/* Card 1: Adaptation */}
          <section className="sc-panel p-5">
            <EyebrowLabel index="01">CHUYỂN THỂ</EyebrowLabel>
            <div className="my-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[22px] font-bold tracking-[-0.045em] text-ink">
                Hồ sơ chuyển thể
              </h2>
              <div className="flex flex-wrap gap-2">
                <StudioButton
                  variant="secondary"
                  onClick={() => void handleCopyAdaptPrompt()}
                >
                  Copy Prompt
                </StudioButton>
                <StudioButton
                  variant="secondary"
                  onClick={() => setShowJsonImport((v) => !v)}
                >
                  {showJsonImport ? "Đóng dán JSON" : "Dán JSON"}
                </StudioButton>
                <StudioButton
                  disabled={
                    adapting ||
                    adaptStatus === "QUEUED" ||
                    adaptStatus === "RUNNING"
                  }
                  onClick={() => void handleRunAdaptation()}
                >
                  {adaptStatus === "QUEUED" || adaptStatus === "RUNNING"
                    ? "AI đang chuyển thể..."
                    : "Chạy AI Chuyển thể"}
                </StudioButton>
              </div>
            </div>

            {showJsonImport && (
              <div className="mb-4 border border-hairline bg-canvas p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-secondary">
                    Nhập JSON chuyển thể từ ChatGPT / Gemini Web
                  </span>
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    onClick={() => void handlePasteClipboardJson()}
                  >
                    Lấy từ Clipboard
                  </StudioButton>
                </div>
                <textarea
                  rows={7}
                  value={jsonDraft}
                  onChange={(e) => setJsonDraft(e.target.value)}
                  placeholder='Dán nguyên khối JSON AI trả về (hỗ trợ cả ```json ... ```)...'
                  className="w-full border border-hairline bg-paper p-3 font-mono text-xs text-ink outline-none focus:border-vermilion"
                />
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setShowJsonImport(false);
                      setJsonDraft("");
                    }}
                  >
                    Hủy
                  </StudioButton>
                  <StudioButton
                    size="sm"
                    disabled={importingJson || !jsonDraft.trim()}
                    onClick={() => void handleImportAdaptationJson()}
                  >
                    {importingJson ? "Đang áp dụng..." : "Áp dụng JSON"}
                  </StudioButton>
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Điểm mở (Hook)</span>
                <textarea
                  rows={3}
                  value={openingHook}
                  onChange={(e) => setOpeningHook(e.target.value)}
                  className="w-full border border-hairline bg-canvas p-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Tóm tắt</span>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full border border-hairline bg-canvas p-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Mâu thuẫn</span>
                <textarea
                  rows={3}
                  value={coreConflict}
                  onChange={(e) => setCoreConflict(e.target.value)}
                  className="w-full border border-hairline bg-canvas p-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Kết truyện</span>
                <textarea
                  rows={3}
                  value={ending}
                  onChange={(e) => setEnding(e.target.value)}
                  className="w-full border border-hairline bg-canvas p-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>
            </div>

            {/* Inline Cast Editor */}
            <div className="mt-5 mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[20px] font-bold tracking-[-0.04em] text-ink">
                  Nhân vật ({characters.length})
                </h2>
                {!activeDirectionMeta.requiresCharacters && (
                  <p className="text-xs text-ink-secondary">
                    Hướng đi <strong>{activeDirectionMeta.name}</strong> không
                    bắt buộc khóa nhân vật cố định (có thể để trống).
                  </p>
                )}
              </div>
              <StudioButton
                variant="secondary"
                size="sm"
                onClick={() =>
                  setCharacters((prev) => [...prev, { ...EMPTY_CHARACTER }])
                }
              >
                + Thêm nhân vật
              </StudioButton>
            </div>

            <div className="grid gap-3">
              {characters.map((ch, idx) => (
                <article
                  key={ch.id ?? idx}
                  className="border border-hairline p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-ink-secondary">
                      CAST {String(idx + 1).padStart(2, "0")}
                    </span>
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setCharacters((prev) =>
                          prev.filter((_, j) => j !== idx),
                        )
                      }
                    >
                      Gỡ nhân vật
                    </StudioButton>
                  </div>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    <label className="grid gap-1 text-xs text-ink-secondary">
                      <span>Tên</span>
                      <input
                        type="text"
                        value={ch.name}
                        onChange={(e) =>
                          updateCharacter(idx, (cur) => ({
                            ...cur,
                            name: e.target.value,
                          }))
                        }
                        className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-ink-secondary">
                      <span>Vai trò</span>
                      <input
                        type="text"
                        value={ch.description ?? ""}
                        onChange={(e) =>
                          updateCharacter(idx, (cur) => ({
                            ...cur,
                            description: e.target.value,
                          }))
                        }
                        className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-ink-secondary">
                      <span>Kiểu tóc</span>
                      <input
                        type="text"
                        value={ch.appearance?.hairStyle ?? ""}
                        onChange={(e) =>
                          updateCharacter(idx, (cur) => ({
                            ...cur,
                            appearance: {
                              ...(cur.appearance ?? {}),
                              hairStyle: e.target.value,
                            },
                          }))
                        }
                        className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-ink-secondary">
                      <span>Đặc điểm</span>
                      <input
                        type="text"
                        value={ch.appearance?.distinctiveFeatures ?? ""}
                        onChange={(e) =>
                          updateCharacter(idx, (cur) => ({
                            ...cur,
                            appearance: {
                              ...(cur.appearance ?? {}),
                              distinctiveFeatures: e.target.value,
                            },
                          }))
                        }
                        className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-ink-secondary sm:col-span-2">
                      <span>Trang phục</span>
                      <input
                        type="text"
                        value={ch.clothing?.top ?? ""}
                        onChange={(e) =>
                          updateCharacter(idx, (cur) => ({
                            ...cur,
                            clothing: {
                              ...(cur.clothing ?? {}),
                              top: e.target.value,
                            },
                          }))
                        }
                        className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                      />
                    </label>
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-4 flex justify-end border-t border-hairline pt-4">
              <StudioButton
                variant="secondary"
                disabled={saving}
                onClick={() => void handleSaveAdaptation()}
              >
                {saving ? "Đang lưu..." : "Lưu chỉnh sửa kịch bản"}
              </StudioButton>
            </div>
          </section>

          {/* Card 2: Create Comic */}
          <section className="sc-panel p-5">
            <EyebrowLabel index="02">KHỞI TẠO COMIC</EyebrowLabel>
            <h2 className="my-2 text-[22px] font-bold tracking-[-0.045em] text-ink">
              Tạo bản phân cảnh
            </h2>

            <form
              onSubmit={(e) => void handleCreateComic(e)}
              className="grid gap-4"
            >
              <label className="grid gap-1.5 text-sm text-ink-secondary">
                <span>Tiêu đề comic</span>
                <input
                  type="text"
                  required
                  value={comicTitle}
                  onChange={(e) => setComicTitle(e.target.value)}
                  className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                />
              </label>

              {/* Step 1: Choose Story Direction (with advisory fitScore badges) */}
              <div className="grid gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">
                    Bước 1 · Chọn hướng đi kể chuyện
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                    AI CHỈ ĐỀ XUẤT · BẠN TOÀN QUYỀN CHỌN
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {STORY_DIRECTIONS.map((dir) => {
                    const selected = selectedDirection === dir.id;
                    const rec = recommendationMap.get(dir.id);
                    const dirPanels =
                      rec?.recommendedPanels ??
                      estimateRecommendedPanels(story.originalText, dir.id);
                    return (
                      <button
                        key={dir.id}
                        type="button"
                        onClick={() => handleSelectDirection(dir.id)}
                        className={`flex flex-col justify-between border p-3 text-left transition ${
                          selected
                            ? "border-vermilion bg-canvas"
                            : "border-hairline bg-paper hover:border-ink-secondary"
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <strong className="text-xs font-bold text-ink">
                              {dir.name}
                            </strong>
                            {rec ? (
                              <span className="shrink-0 border border-vermilion/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-vermilion">
                                GỢI Ý {rec.fitScore}% · {dirPanels} Ô
                              </span>
                            ) : (
                              <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                                ~{dirPanels} ô
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                            {rec ? rec.reason : dir.tagline}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Choose ArtStyle filtered by Direction + Panel Count */}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm text-ink-secondary">
                  <div className="flex items-center justify-between gap-2">
                    <span>Số khung</span>
                    <button
                      type="button"
                      onClick={() => {
                        panelCountTouchedRef.current = false;
                        setTargetPanelCount(recommendedPanelCountForSelected);
                      }}
                      className="font-mono text-[10px] uppercase text-vermilion hover:underline"
                    >
                      Đề xuất: {recommendedPanelCountForSelected} khung
                    </button>
                  </div>
                  <input
                    type="number"
                    min={4}
                    max={20}
                    value={targetPanelCount}
                    onChange={(e) => {
                      panelCountTouchedRef.current = true;
                      setTargetPanelCount(Number(e.target.value) || 10);
                    }}
                    className="min-h-11 w-full border border-hairline bg-canvas px-3 font-mono text-sm text-ink outline-none focus:border-vermilion"
                  />
                </label>

                <label className="grid gap-1.5 text-sm text-ink-secondary">
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      Bước 2 · Phong cách vẽ ({visibleArtStyles.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllStyles((v) => !v)}
                      className="font-mono text-[10px] uppercase text-vermilion hover:underline"
                    >
                      {showAllStyles
                        ? "Chỉ hiện hợp hướng đi"
                        : "Hiện mọi phong cách"}
                    </button>
                  </div>
                  <select
                    value={selectedArtStyleId}
                    onChange={(e) => {
                      selectedArtStyleIdRef.current = e.target.value;
                      setSelectedArtStyleId(e.target.value);
                    }}
                    className="min-h-11 w-full border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
                  >
                    {visibleArtStyles.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} {st.isDefault ? "(Mặc định)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="border border-hairline bg-canvas px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
                <span className="mr-2 font-mono font-semibold uppercase tracking-[0.1em] text-vermilion">
                  {activeDirectionMeta.shortLabel}
                </span>
                {activeDirectionMeta.bestFor}
              </div>

              <StudioButton
                type="submit"
                disabled={creatingComic}
                className="justify-self-start"
              >
                {creatingComic
                  ? "Đang khởi tạo..."
                  : "Tạo Comic & Mở Storyboard →"}
              </StudioButton>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
