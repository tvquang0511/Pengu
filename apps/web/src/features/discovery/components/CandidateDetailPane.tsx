"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  estimateRecommendedPanels,
  getStoryDirectionMeta,
} from "@/features/comics/config/story-directions";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import type { StoryResponseDto } from "@/shared/types/story";
import { AiScoreBadge } from "@/shared/ui/AiScoreBadge";
import { StudioButton } from "@/shared/ui/primitives";
import { parseLenientAiJson } from "@/shared/utils/json-extract";

interface CandidateDetailPaneProps {
  story: StoryResponseDto;
  busy: boolean;
  onScore: (id: string) => Promise<void>;
  onDecision: (
    id: string,
    decision: "APPROVED" | "REJECTED",
    autoAdapt: boolean,
  ) => Promise<void>;
  onToggleBookmark: (story: StoryResponseDto) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onActionDone: () => void | Promise<void>;
  onBackMobile?: () => void;
}

type DetailTab = "content" | "ai" | "meta";

function ScoreBar({
  label,
  value,
}: {
  label: string;
  value?: number | null;
}) {
  const numeric = Math.max(0, Math.min(100, Number(value ?? 0)));
  const color =
    numeric >= 80
      ? "bg-[var(--score-strong)]"
      : numeric >= 60
        ? "bg-[var(--score-good)]"
        : numeric >= 45
          ? "bg-[var(--score-review)]"
          : "bg-[var(--score-low)]";

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between font-mono text-xs">
        <span className="text-ink-secondary">{label}</span>
        <span className="font-semibold tabular-nums text-ink">
          {value !== undefined && value !== null ? `${numeric}/100` : "—"}
        </span>
      </div>
      <div className="h-1.5 w-full bg-elevated">
        <div
          className={`h-full transition-all ${color}`}
          style={{ width: `${numeric}%` }}
        />
      </div>
    </div>
  );
}

export function CandidateDetailPane({
  story,
  busy,
  onScore,
  onDecision,
  onToggleBookmark,
  onDelete,
  onActionDone,
  onBackMobile,
}: CandidateDetailPaneProps) {
  const router = useRouter();
  const toast = useToast();
  const disc = (story.metadata as Record<string, any> | undefined)?.discovery;
  const linkedComics = Array.isArray((story as Record<string, any>).comics)
    ? ((story as Record<string, any>).comics as Array<{
        id: string;
        title: string;
      }>)
    : [];

  const [activeTab, setActiveTab] = useState<DetailTab>("content");
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(story.title);
  const [editText, setEditText] = useState(story.originalText ?? "");
  const [editorNote, setEditorNote] = useState<string>(disc?.editorNote ?? "");
  const [saving, setSaving] = useState(false);
  const [reExtracting, setReExtracting] = useState(false);
  const [localizing, setLocalizing] = useState(false);

  const [editingTranslation, setEditingTranslation] = useState(false);
  const [compareTab, setCompareTab] = useState<"SPLIT" | "VI" | "SOURCE">(
    "SPLIT",
  );
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonDraft, setJsonDraft] = useState("");
  const [savingJson, setSavingJson] = useState(false);

  const loc = disc?.localization;
  const hasForeignOrBilingual =
    story.language !== "vi" ||
    Boolean(loc) ||
    Boolean(disc?.rawOriginalText);

  const sourceSnapshot = loc?.source ?? {
    title: disc?.rawOriginalTitle ?? story.title,
    text: disc?.rawOriginalText ?? story.originalText ?? "",
    language: disc?.rawOriginalText ? "en" : story.language || "en",
  };

  const translationSnapshot =
    loc?.translation ??
    (disc?.rawOriginalText && story.language === "vi"
      ? {
          title: story.title,
          text: story.originalText ?? "",
          language: "vi" as const,
          culturalNotes: disc?.culturalNotes as string | undefined,
          provider: disc?.localizationTelemetry?.provider ?? "legacy",
          model: disc?.localizationTelemetry?.model as string | undefined,
          translatedAt:
            (disc?.localizedAt as string | undefined) ?? story.updatedAt,
        }
      : undefined);

  const activeVersion: "source" | "translation" =
    loc?.activeVersion ?? (translationSnapshot ? "translation" : "source");
  const rightsStatus: "UNKNOWN" | "AUTHORIZED" | "NOT_ALLOWED" =
    loc?.rightsStatus ?? "UNKNOWN";
  const hasTranslation = Boolean(translationSnapshot?.text);

  const [editTransTitle, setEditTransTitle] = useState(
    translationSnapshot?.title ?? story.title,
  );
  const [editTransText, setEditTransText] = useState(
    translationSnapshot?.text ?? "",
  );
  const [editTransNotes, setEditTransNotes] = useState(
    translationSnapshot?.culturalNotes ?? "",
  );

  useEffect(() => {
    setEditTitle(story.title);
    setEditText(story.originalText ?? "");
    setEditorNote(disc?.editorNote ?? "");
    setEditing(false);
    setEditingTranslation(false);
    setShowJsonImport(false);
    setShowMoreMenu(false);
    setJsonDraft("");
    setEditTransTitle(translationSnapshot?.title ?? story.title);
    setEditTransText(translationSnapshot?.text ?? "");
    setEditTransNotes(translationSnapshot?.culturalNotes ?? "");
  }, [
    story.id,
    story.title,
    story.originalText,
    disc?.editorNote,
    translationSnapshot?.title,
    translationSnapshot?.text,
    translationSnapshot?.culturalNotes,
  ]);

  const decision = disc?.decision ?? "PENDING";
  const score = disc?.score;
  const scoringStatus = disc?.scoringStatus ?? "IDLE";
  const recommendedDirections: Array<{
    direction: string;
    fitScore: number;
    recommendedPanels?: number;
    reason: string;
  }> = Array.isArray(score?.recommendedDirections)
    ? score.recommendedDirections
    : [];

  const handleSaveEdit = async () => {
    setSaving(true);
    try {
      await apiClient.updateCandidate(story.id, {
        title: editTitle.trim(),
        originalText: editText.trim(),
      });
      toast.success("Đã cập nhật nội dung câu chuyện");
      setEditing(false);
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Lưu chỉnh sửa thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNote = async () => {
    setSaving(true);
    try {
      await apiClient.updateCandidate(story.id, {
        editorNote: editorNote.trim(),
      });
      toast.success("Đã lưu ghi chú biên tập");
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Lưu ghi chú thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleReExtract = async (forceJina: boolean) => {
    setReExtracting(true);
    setShowMoreMenu(false);
    try {
      await apiClient.reExtractCandidate(story.id, forceJina);
      toast.success(
        forceJina
          ? "Đã tải lại toàn văn qua Jina Reader"
          : "Đã tải lại toàn văn từ link gốc",
      );
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Tải lại bài gốc thất bại");
    } finally {
      setReExtracting(false);
    }
  };

  const handleLocalize = async (forceRetranslate = false) => {
    setLocalizing(true);
    try {
      await apiClient.localizeCandidate(story.id, {
        provider: "auto",
        confirmRights: true,
        forceRetranslate,
      });
      toast.success("Đã dịch sang tiếng Việt", "Bản gốc vẫn được giữ nguyên để đối chiếu");
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Dịch AI thất bại");
    } finally {
      setLocalizing(false);
    }
  };

  const handleCopyLocPrompt = async () => {
    try {
      const res = await apiClient.getCandidateLocalizationPrompt(story.id);
      await navigator.clipboard.writeText(res.prompt);
      toast.success(
        "Đã copy Prompt dịch sang Clipboard",
        "Dán vào ChatGPT/Gemini rồi bấm 'Nhập JSON dịch'",
      );
      setShowJsonImport(true);
    } catch (err) {
      toast.fromError(err, "Không lấy được Prompt dịch");
    }
  };

  const handleImportTranslationJson = async () => {
    if (!jsonDraft.trim()) return;
    setSavingJson(true);
    try {
      const parsed = parseLenientAiJson<Record<string, unknown>>(jsonDraft);
      const title =
        typeof parsed.title === "string"
          ? parsed.title
          : typeof parsed.vietnameseTitle === "string"
            ? parsed.vietnameseTitle
            : story.title;
      const text =
        typeof parsed.text === "string"
          ? parsed.text
          : typeof parsed.vietnameseText === "string"
            ? parsed.vietnameseText
            : typeof parsed.translatedText === "string"
              ? parsed.translatedText
              : "";
      if (!text.trim()) {
        throw new Error("JSON không chứa trường text / vietnameseText hợp lệ.");
      }
      await apiClient.updateCandidateLocalization(story.id, {
        title: title.trim(),
        text: text.trim(),
        culturalNotes:
          typeof parsed.culturalNotes === "string"
            ? parsed.culturalNotes.trim()
            : undefined,
        activeVersion: "translation",
        rightsStatus: "AUTHORIZED",
      });
      toast.success("Đã nhập bản dịch tiếng Việt từ JSON");
      setShowJsonImport(false);
      setJsonDraft("");
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Không đọc được JSON bản dịch");
    } finally {
      setSavingJson(false);
    }
  };

  const handleSaveTranslationEdit = async () => {
    setSaving(true);
    try {
      await apiClient.updateCandidateLocalization(story.id, {
        title: editTransTitle.trim(),
        text: editTransText.trim(),
        culturalNotes: editTransNotes.trim() || undefined,
      });
      toast.success("Đã lưu bản dịch tiếng Việt");
      setEditingTranslation(false);
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Lưu bản dịch thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchActiveVersion = async (version: "source" | "translation") => {
    try {
      await apiClient.updateCandidateLocalization(story.id, {
        activeVersion: version,
      });
      toast.info(
        version === "translation"
          ? "Đã chọn Bản dịch tiếng Việt làm bản chính"
          : "Đã chọn Bản gốc làm bản chính",
      );
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Đổi phiên bản thất bại");
    }
  };

  const handleApproveAndOpen = async (preferredDirection?: string) => {
    if (decision !== "APPROVED") {
      await onDecision(story.id, "APPROVED", false);
    }
    const target = preferredDirection
      ? `/stories/${story.id}?direction=${encodeURIComponent(preferredDirection)}`
      : `/stories/${story.id}`;
    router.push(target);
  };

  const decisionBadge =
    decision === "APPROVED"
      ? {
          label: "ĐÃ DUYỆT",
          cls: "border-[var(--status-ok)]/50 text-[var(--status-ok)] bg-[var(--status-ok)]/10",
        }
      : decision === "REJECTED"
        ? {
            label: "ĐÃ LOẠI",
            cls: "border-[var(--status-danger)]/50 text-[var(--status-danger)] bg-[var(--status-danger)]/10",
          }
        : {
            label: "CHỜ DUYỆT",
            cls: "border-[var(--status-warn)]/50 text-[var(--status-warn)] bg-[var(--status-warn)]/10",
          };

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      {/* STICKY ACTION HEADER */}
      <header className="sticky top-0 z-10 shrink-0 border-b border-hairline bg-surface/95 px-5 py-3 backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {onBackMobile && (
              <button
                type="button"
                onClick={onBackMobile}
                className="inline-flex h-8 items-center border border-hairline px-2 font-mono text-xs text-ink-secondary hover:text-ink lg:hidden"
              >
                ← Danh sách
              </button>
            )}
            <span
              className={`border px-2 py-0.5 font-mono text-[10px] font-semibold ${decisionBadge.cls}`}
            >
              {decisionBadge.label}
            </span>
            <span className="truncate font-mono text-[11px] text-ink-secondary">
              {disc?.sourceName || story.sourceTitle || "Nguồn thu thập"}
            </span>
            {story.sourceUrl && (
              <a
                href={story.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 font-mono text-[11px] text-vermilion hover:underline"
              >
                Mở gốc ↗
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {hasForeignOrBilingual && !hasTranslation && (
              <StudioButton
                variant="secondary"
                size="sm"
                disabled={localizing || busy}
                onClick={() => void handleLocalize(false)}
              >
                {localizing ? "Đang dịch..." : "Dịch sang VI"}
              </StudioButton>
            )}

            {decision !== "APPROVED" ? (
              <StudioButton
                size="sm"
                disabled={busy}
                onClick={() => void onDecision(story.id, "APPROVED", false)}
              >
                Duyệt (A)
              </StudioButton>
            ) : (
              <StudioButton
                size="sm"
                onClick={() => router.push(`/stories/${story.id}`)}
              >
                Mở Kho truyện →
              </StudioButton>
            )}

            {decision !== "REJECTED" && (
              <StudioButton
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => void onDecision(story.id, "REJECTED", false)}
              >
                Loại (X)
              </StudioButton>
            )}

            <Link
              href={`/agent?storyId=${story.id}`}
              className="inline-flex h-9 items-center justify-center border border-hairline bg-surface px-2.5 font-mono text-xs text-ink transition hover:border-vermilion hover:text-vermilion"
            >
              Giao Agent →
            </Link>

            <button
              type="button"
              onClick={() => void onToggleBookmark(story)}
              title="Đánh dấu (B)"
              className={`inline-flex h-9 items-center justify-center border px-2.5 font-mono text-xs transition ${
                disc?.isBookmarked
                  ? "border-vermilion bg-vermilion-soft font-semibold text-vermilion"
                  : "border-hairline bg-surface text-ink-secondary hover:border-line-strong hover:text-ink"
              }`}
            >
              {disc?.isBookmarked ? "Đã lưu" : "Lưu (B)"}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMoreMenu((v) => !v)}
                aria-label="Tác vụ khác"
                className="inline-flex h-9 w-9 items-center justify-center border border-hairline bg-surface font-mono text-sm text-ink-secondary transition hover:border-line-strong hover:text-ink"
              >
                ⋯
              </button>
              {showMoreMenu && (
                <div className="absolute right-0 top-10 z-20 w-52 border border-line-strong bg-surface py-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      void onScore(story.id);
                    }}
                    className="block w-full px-3 py-2 text-left text-xs text-ink hover:bg-elevated"
                  >
                    Chấm điểm AI lại
                  </button>
                  {story.sourceUrl && (
                    <>
                      <button
                        type="button"
                        disabled={reExtracting}
                        onClick={() => void handleReExtract(false)}
                        className="block w-full px-3 py-2 text-left text-xs text-ink hover:bg-elevated"
                      >
                        Tải lại toàn văn (Readability)
                      </button>
                      <button
                        type="button"
                        disabled={reExtracting}
                        onClick={() => void handleReExtract(true)}
                        className="block w-full px-3 py-2 text-left text-xs text-ink hover:bg-elevated"
                      >
                        Tải lại qua Jina Reader
                      </button>
                    </>
                  )}
                  <div className="my-1 border-t border-hairline" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoreMenu(false);
                      void onDelete(story.id);
                    }}
                    className="block w-full px-3 py-2 text-left text-xs text-[var(--status-danger)] hover:bg-elevated"
                  >
                    Xóa vĩnh viễn bài này
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Title + Quick Metrics */}
        <div className="mt-3 flex items-start justify-between gap-4">
          <h3 className="text-lg font-bold leading-snug tracking-[-0.025em] text-ink">
            {story.title}
          </h3>
          <div className="shrink-0">
            {score?.overallScore !== undefined && score?.overallScore !== null ? (
              <AiScoreBadge score={Number(score.overallScore)} size="lg" showTier />
            ) : (
              <span className="border border-hairline bg-elevated px-2 py-1 font-mono text-[11px] text-ink-secondary">
                {scoringStatus === "RUNNING" || scoringStatus === "QUEUED"
                  ? "Đang chấm..."
                  : "Chưa chấm"}
              </span>
            )}
          </div>
        </div>

        {/* 3 Clean Sub-tabs */}
        <div className="mt-3 -mb-3 flex items-center gap-5">
          {[
            {
              id: "content" as const,
              label: hasForeignOrBilingual ? "Nội dung & Dịch" : "Nội dung truyện",
            },
            {
              id: "ai" as const,
              label: "Phân tích AI & Gợi ý",
              badge: recommendedDirections.length || undefined,
            },
            {
              id: "meta" as const,
              label: "Ghi chú & Liên kết",
              badge: linkedComics.length || undefined,
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
                  active
                    ? "border-vermilion text-ink"
                    : "border-transparent text-ink-secondary hover:text-ink"
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="font-mono text-[10px] text-vermilion">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* SCROLLABLE BODY */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {/* TAB 1: CONTENT & BILINGUAL REVIEW */}
        {activeTab === "content" && (
          <div className="space-y-4">
            {/* Bilingual Toolbar if foreign / translated */}
            {hasForeignOrBilingual && (
              <div className="flex flex-wrap items-center justify-between gap-2 border border-hairline bg-elevated/40 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["SPLIT", "VI", "SOURCE"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCompareTab(mode)}
                      className={`border px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                        compareTab === mode
                          ? "border-vermilion bg-surface text-vermilion"
                          : "border-hairline bg-canvas text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {mode === "SPLIT"
                        ? "Song ngữ (2 cột)"
                        : mode === "VI"
                          ? "Bản dịch VI"
                          : "Bản gốc"}
                    </button>
                  ))}
                  {hasTranslation && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleSwitchActiveVersion(
                          activeVersion === "translation"
                            ? "source"
                            : "translation",
                        )
                      }
                      className="border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink"
                    >
                      Đang dùng:{" "}
                      <strong className="text-ink">
                        {activeVersion === "translation" ? "Bản VI" : "Bản gốc"}
                      </strong>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={localizing}
                    onClick={() => void handleLocalize(hasTranslation)}
                    className="border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] text-ink hover:border-line-strong"
                  >
                    {localizing
                      ? "Đang dịch..."
                      : hasTranslation
                        ? "Dịch lại AI"
                        : "Dịch AI"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyLocPrompt()}
                    className="border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink"
                  >
                    Copy Prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowJsonImport((v) => !v)}
                    className="border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink"
                  >
                    Nhập JSON dịch
                  </button>
                  {hasTranslation && (
                    <button
                      type="button"
                      onClick={() => setEditingTranslation((v) => !v)}
                      className="border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-secondary hover:text-ink"
                    >
                      {editingTranslation ? "Đóng sửa VI" : "Sửa bản VI"}
                    </button>
                  )}
                </div>
              </div>
            )}

            {showJsonImport && (
              <div className="space-y-2 border border-vermilion/40 bg-elevated/40 p-3.5">
                <p className="font-mono text-[11px] text-ink-secondary">
                  Dán JSON kết quả dịch từ ChatGPT / Gemini (chứa{" "}
                  <code>title</code> và <code>text</code>):
                </p>
                <textarea
                  rows={5}
                  value={jsonDraft}
                  onChange={(e) => setJsonDraft(e.target.value)}
                  placeholder='{"title": "...", "text": "..."}'
                  className="w-full border border-hairline bg-surface p-2.5 font-mono text-xs text-ink"
                />
                <div className="flex justify-end gap-2">
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowJsonImport(false)}
                  >
                    Hủy
                  </StudioButton>
                  <StudioButton
                    size="sm"
                    disabled={savingJson || !jsonDraft.trim()}
                    onClick={() => void handleImportTranslationJson()}
                  >
                    {savingJson ? "Đang lưu..." : "Lưu bản dịch"}
                  </StudioButton>
                </div>
              </div>
            )}

            {/* Edit Translation Form */}
            {editingTranslation && hasTranslation ? (
              <div className="space-y-3 border border-hairline bg-elevated/30 p-4">
                <input
                  type="text"
                  value={editTransTitle}
                  onChange={(e) => setEditTransTitle(e.target.value)}
                  className="w-full border border-hairline bg-surface px-3 py-2 text-sm font-semibold text-ink"
                />
                <textarea
                  rows={12}
                  value={editTransText}
                  onChange={(e) => setEditTransText(e.target.value)}
                  className="w-full border border-hairline bg-surface p-3 font-serif text-[15px] leading-relaxed text-ink"
                />
                <input
                  type="text"
                  value={editTransNotes}
                  onChange={(e) => setEditTransNotes(e.target.value)}
                  placeholder="Ghi chú biên dịch / bối cảnh văn hóa (tùy chọn)"
                  className="w-full border border-hairline bg-surface px-3 py-2 text-xs text-ink"
                />
                <div className="flex justify-end gap-2">
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditingTranslation(false)}
                  >
                    Hủy
                  </StudioButton>
                  <StudioButton
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleSaveTranslationEdit()}
                  >
                    {saving ? "Đang lưu..." : "Lưu bản dịch"}
                  </StudioButton>
                </div>
              </div>
            ) : hasForeignOrBilingual && compareTab === "SPLIT" ? (
              <div className="grid gap-5 xl:grid-cols-2">
                <article className="border border-hairline bg-canvas/40 p-4">
                  <div className="mb-2 flex items-center justify-between border-b border-hairline pb-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
                      BẢN GỐC ({sourceSnapshot.language?.toUpperCase() || "EN"})
                    </span>
                    <span className="font-mono text-[10px] text-ink-muted">
                      {(sourceSnapshot.text?.length ?? 0).toLocaleString()} ký tự
                    </span>
                  </div>
                  <h4 className="mb-2 text-sm font-bold text-ink">
                    {sourceSnapshot.title}
                  </h4>
                  <div className="whitespace-pre-wrap font-serif text-[15px] leading-[1.75] text-ink-secondary">
                    {sourceSnapshot.text}
                  </div>
                </article>

                <article className="border border-hairline bg-surface p-4">
                  <div className="mb-2 flex items-center justify-between border-b border-hairline pb-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-vermilion">
                      BẢN DỊCH TIẾNG VIỆT
                    </span>
                    {rightsStatus === "AUTHORIZED" && (
                      <span className="font-mono text-[10px] text-[var(--status-ok)]">
                        Đã xác nhận
                      </span>
                    )}
                  </div>
                  {hasTranslation ? (
                    <>
                      <h4 className="mb-2 text-sm font-bold text-ink">
                        {translationSnapshot?.title}
                      </h4>
                      <div className="whitespace-pre-wrap font-serif text-[16px] leading-[1.78] text-ink">
                        {translationSnapshot?.text}
                      </div>
                      {translationSnapshot?.culturalNotes && (
                        <p className="mt-4 border-t border-hairline pt-2.5 text-xs italic text-ink-secondary">
                          Ghi chú dịch: {translationSnapshot.culturalNotes}
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="py-10 text-center">
                      <p className="text-sm text-ink-secondary">
                        Chưa có bản dịch tiếng Việt.
                      </p>
                      <div className="mt-3 flex justify-center gap-2">
                        <StudioButton
                          size="sm"
                          disabled={localizing}
                          onClick={() => void handleLocalize(false)}
                        >
                          {localizing ? "Đang dịch..." : "Dịch bằng AI ngay"}
                        </StudioButton>
                        <StudioButton
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleCopyLocPrompt()}
                        >
                          Copy Prompt
                        </StudioButton>
                      </div>
                    </div>
                  )}
                </article>
              </div>
            ) : editing ? (
              <div className="space-y-3">
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full border border-hairline bg-canvas px-3 py-2 text-base font-bold text-ink"
                />
                <textarea
                  rows={14}
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  className="w-full border border-hairline bg-canvas p-3.5 font-serif text-[16px] leading-[1.75] text-ink"
                />
                <div className="flex justify-end gap-2">
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditing(false)}
                  >
                    Hủy
                  </StudioButton>
                  <StudioButton
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleSaveEdit()}
                  >
                    {saving ? "Đang lưu..." : "Lưu nội dung"}
                  </StudioButton>
                </div>
              </div>
            ) : (
              <article className="mx-auto max-w-[66ch]">
                <div className="mb-4 flex items-center justify-between border-b border-hairline pb-2 font-mono text-[11px] text-ink-secondary">
                  <span>
                    {(
                      (compareTab === "SOURCE" && hasForeignOrBilingual
                        ? sourceSnapshot.text
                        : story.originalText) ?? ""
                    ).length.toLocaleString()}{" "}
                    ký tự · {story.language?.toUpperCase() || "VI"}
                  </span>
                  {!hasForeignOrBilingual && (
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="text-ink-secondary hover:text-vermilion"
                    >
                      Sửa nội dung
                    </button>
                  )}
                </div>
                <div className="whitespace-pre-wrap font-serif text-[16px] leading-[1.78] text-ink">
                  {compareTab === "SOURCE" && hasForeignOrBilingual
                    ? sourceSnapshot.text
                    : story.originalText}
                </div>
              </article>
            )}
          </div>
        )}

        {/* TAB 2: AI ANALYSIS & DIRECTION RECOMMENDATIONS */}
        {activeTab === "ai" && (
          <div className="space-y-6">
            <section className="border border-hairline bg-canvas/40 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
                  ĐÁNH GIÁ 3 TRỤC CẢM XÚC
                </span>
                <StudioButton
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => void onScore(story.id)}
                >
                  {scoringStatus === "RUNNING"
                    ? "Đang chấm..."
                    : "Chấm lại bằng AI"}
                </StudioButton>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <ScoreBar label="HOOK MỞ ĐẦU" value={score?.hookScore} />
                <ScoreBar label="HÌNH ẢNH (VISUAL)" value={score?.visualScore} />
                <ScoreBar
                  label="CẢM XÚC (EMOTION)"
                  value={score?.emotionScore}
                />
              </div>
              {score?.summary && (
                <p className="mt-4 border-t border-hairline pt-3 text-sm leading-relaxed text-ink">
                  {score.summary}
                </p>
              )}
              {Array.isArray(score?.tags) && score.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(score.tags as string[]).map((tag) => (
                    <span
                      key={tag}
                      className="border border-hairline bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-secondary"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
                  ĐỀ XUẤT HƯỚNG KỂ CHUYỆN & SỐ KHUNG TRANH
                </span>
              </div>
              {recommendedDirections.length === 0 ? (
                <div className="border border-hairline bg-elevated/30 p-5 text-center text-sm text-ink-secondary">
                  Chưa có gợi ý hướng kể chuyện. Bấm <strong>Chấm lại bằng AI</strong> để phân tích.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {recommendedDirections.map((rec, idx) => {
                    const meta = getStoryDirectionMeta(rec.direction);
                    const panels =
                      rec.recommendedPanels ??
                      estimateRecommendedPanels(
                        story.originalText ?? "",
                        meta.id,
                      );
                    return (
                      <div
                        key={`${rec.direction}-${idx}`}
                        className={`flex flex-col justify-between border p-4 ${
                          idx === 0
                            ? "border-vermilion bg-vermilion-soft/30"
                            : "border-hairline bg-surface"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-vermilion">
                              {idx === 0 ? "GỢI Ý #1" : `GỢI Ý #${idx + 1}`}
                            </span>
                            <span className="font-mono text-xs font-bold tabular-nums text-ink">
                              {rec.fitScore}% · {panels} khung
                            </span>
                          </div>
                          <h4 className="mt-1.5 text-sm font-bold text-ink">
                            {meta.name}
                          </h4>
                          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                            {rec.reason}
                          </p>
                        </div>
                        <div className="mt-3 pt-2">
                          <StudioButton
                            variant={idx === 0 ? "primary" : "secondary"}
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              void handleApproveAndOpen(rec.direction)
                            }
                          >
                            Duyệt & Mở theo hướng này →
                          </StudioButton>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: EDITOR NOTE, METADATA & LINKED COMICS */}
        {activeTab === "meta" && (
          <div className="space-y-6">
            <section className="space-y-2">
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
                Ghi chú biên tập viên
              </label>
              <textarea
                rows={4}
                value={editorNote}
                onChange={(e) => setEditorNote(e.target.value)}
                placeholder="Ghi chú góc khai thác, câu hook dự kiến hoặc chỉnh sửa cần làm trước khi vẽ..."
                className="w-full border border-hairline bg-canvas p-3 text-sm text-ink"
              />
              <div className="flex justify-end">
                <StudioButton
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleSaveNote()}
                >
                  {saving ? "Đang lưu..." : "Lưu ghi chú"}
                </StudioButton>
              </div>
            </section>

            <section className="border border-hairline bg-canvas/40 p-4">
              <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
                Thông tin thu thập
              </span>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-xs">
                <div>
                  <dt className="text-ink-muted">Kênh / Extractor</dt>
                  <dd className="text-ink">{disc?.extractor || "—"}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Ngày thu thập</dt>
                  <dd className="text-ink">
                    {new Date(story.createdAt).toLocaleString("vi-VN")}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Tương tác gốc</dt>
                  <dd className="text-ink">
                    {disc?.engagementScore !== undefined
                      ? Number(disc.engagementScore).toLocaleString()
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Ngôn ngữ</dt>
                  <dd className="text-ink">
                    {(story.language || "vi").toUpperCase()}
                  </dd>
                </div>
              </dl>
            </section>

            <section>
              <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
                Comic đã tạo từ truyện này ({linkedComics.length})
              </span>
              {linkedComics.length === 0 ? (
                <p className="mt-2 text-xs text-ink-secondary">
                  Chưa có bộ comic nào được tạo từ câu chuyện này.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-hairline border border-hairline">
                  {linkedComics.map((comic) => (
                    <Link
                      key={comic.id}
                      href={`/comics/${comic.id}`}
                      className="flex items-center justify-between px-3.5 py-2.5 text-sm text-ink hover:bg-elevated"
                    >
                      <span className="truncate font-medium">{comic.title}</span>
                      <span className="font-mono text-xs text-vermilion">
                        Mở Xưởng →
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
