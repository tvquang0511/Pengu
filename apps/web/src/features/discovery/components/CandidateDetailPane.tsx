"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
import { parseLenientAiJson } from "@/shared/utils/json-extract";
import {
  estimateRecommendedPanels,
  getStoryDirectionMeta,
} from "@/features/comics/config/story-directions";
import { AiScoreBadge } from "@/shared/ui/AiScoreBadge";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
import type { StoryResponseDto } from "@/shared/types/story";

interface CandidateDetailPaneProps {
  story: StoryResponseDto;
  busy: boolean;
  onScore: (id: string) => Promise<void>;
  onDecision: (
    id: string,
    decision: "APPROVED" | "REJECTED",
    autoAdapt: boolean,
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onActionDone: () => void | Promise<void>;
}

export function CandidateDetailPane({
  story,
  busy,
  onScore,
  onDecision,
  onDelete,
  onActionDone,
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

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(story.title);
  const [editText, setEditText] = useState(story.originalText ?? "");
  const [editorNote, setEditorNote] = useState<string>(disc?.editorNote ?? "");
  const [saving, setSaving] = useState(false);
  const [reExtracting, setReExtracting] = useState(false);
  const [localizing, setLocalizing] = useState(false);
  const [editingTranslation, setEditingTranslation] = useState(false);
  const [compareTab, setCompareTab] = useState<"SPLIT" | "SOURCE" | "VI">(
    "SPLIT",
  );

  // Resolve structured or legacy localization state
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
          promptVersion: "story-localization-v1.0",
          sourceHash: "",
          translatedAt: (disc?.localizedAt as string | undefined) ?? story.updatedAt,
        }
      : undefined);

  const activeVersion: "source" | "translation" =
    loc?.activeVersion ??
    (translationSnapshot && story.language === "vi" ? "translation" : "source");

  const [rightsConfirmed, setRightsConfirmed] = useState<boolean>(
    loc?.rightsStatus === "AUTHORIZED" || Boolean(translationSnapshot),
  );
  const [transTitleDraft, setTransTitleDraft] = useState(
    translationSnapshot?.title ?? "",
  );
  const [transTextDraft, setTransTextDraft] = useState(
    translationSnapshot?.text ?? "",
  );
  const [transNotesDraft, setTransNotesDraft] = useState(
    translationSnapshot?.culturalNotes ?? "",
  );

  useEffect(() => {
    setEditing(false);
    setEditingTranslation(false);
    setEditTitle(story.title);
    setEditText(story.originalText ?? "");
    setEditorNote(disc?.editorNote ?? "");
    setRightsConfirmed(
      loc?.rightsStatus === "AUTHORIZED" || Boolean(translationSnapshot),
    );
    setTransTitleDraft(translationSnapshot?.title ?? "");
    setTransTextDraft(translationSnapshot?.text ?? "");
    setTransNotesDraft(translationSnapshot?.culturalNotes ?? "");
  }, [
    story.id,
    story.title,
    story.originalText,
    disc?.editorNote,
    loc?.rightsStatus,
    translationSnapshot?.title,
    translationSnapshot?.text,
    translationSnapshot?.culturalNotes,
  ]);

  const handleToggleBookmark = async () => {
    setSaving(true);
    try {
      await apiClient.updateCandidate(story.id, {
        isBookmarked: !disc?.isBookmarked,
      });
      toast.info(
        !disc?.isBookmarked
          ? "Đã gắn sao yêu thích."
          : "Đã bỏ dấu sao yêu thích.",
      );
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Không thể cập nhật dấu sao");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async () => {
    setSaving(true);
    try {
      await apiClient.updateCandidate(story.id, {
        title: editTitle.trim(),
        originalText: editText.trim(),
        editorNote: editorNote.trim(),
      });
      setEditing(false);
      toast.success("Đã lưu chỉnh sửa câu chuyện.");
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
      toast.success("Đã lưu ghi chú biên tập.");
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Lưu ghi chú thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleReExtract = async (forceJina: boolean) => {
    setReExtracting(true);
    try {
      await apiClient.reExtractCandidate(story.id, forceJina);
      toast.success(
        forceJina
          ? "Đã bóc lại trọn bài bằng Jina Reader."
          : "Đã bóc lại trọn bài bằng Readability.",
      );
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Bóc lại bài thất bại");
    } finally {
      setReExtracting(false);
    }
  };

  const handleRunLocalization = async () => {
    if (!rightsConfirmed) {
      toast.warning(
        "Cần xác nhận quyền nội dung",
        "Hãy đánh dấu xác nhận quyền dịch & sử dụng nội dung trước khi gọi AI chuyển ngữ.",
      );
      return;
    }
    if (
      translationSnapshot?.editedAt &&
      !window.confirm(
        "Bản dịch hiện tại đã được bạn sửa tay. Dịch lại sẽ tạo bản mới (bản cũ vẫn lưu vào lịch sử). Tiếp tục?",
      )
    ) {
      return;
    }
    setLocalizing(true);
    try {
      await apiClient.localizeCandidate(story.id, {
        provider: "auto",
        confirmRights: true,
        forceRetranslate: Boolean(translationSnapshot?.editedAt),
      });
      toast.success(
        "Đã chuyển ngữ sang tiếng Việt.",
        "Xem đối chiếu song ngữ và bấm 'Dùng bản dịch' khi bạn hài lòng.",
      );
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Chuyển ngữ AI thất bại");
    } finally {
      setLocalizing(false);
    }
  };

  const handleCopyLocalizationPrompt = async () => {
    try {
      const res = await apiClient.getCandidateLocalizationPrompt(story.id);
      await navigator.clipboard.writeText(res.prompt);
      toast.success(
        "Đã copy Prompt Chuyển ngữ.",
        "Dán vào ChatGPT / Gemini Web rồi bấm 'Sửa / Nhập bản dịch' để dán JSON hoặc văn bản tiếng Việt.",
      );
    } catch (err) {
      toast.fromError(err, "Không copy được prompt chuyển ngữ");
    }
  };

  const handleSaveTranslationDraft = async () => {
    const rawText = transTextDraft.trim();
    if (!rawText) {
      toast.warning("Nội dung bản dịch không được để trống.");
      return;
    }

    let nextTitle = transTitleDraft.trim();
    let nextBody = rawText;
    let nextNotes = transNotesDraft.trim();

    // Auto-detect if user pasted raw JSON output from ChatGPT/Gemini Web!
    if (rawText.includes("{") && rawText.includes("localizedText")) {
      try {
        const parsed = parseLenientAiJson<{
          title?: string;
          localizedText?: string;
          culturalNotes?: string;
        }>(rawText);
        if (parsed.localizedText) {
          nextTitle = parsed.title?.trim() || nextTitle;
          nextBody = parsed.localizedText.trim();
          nextNotes = parsed.culturalNotes?.trim() || nextNotes;
        }
      } catch {
        // treat as plain Vietnamese text
      }
    }

    setSaving(true);
    try {
      await apiClient.updateCandidateLocalization(story.id, {
        title: nextTitle || sourceSnapshot.title,
        text: nextBody,
        culturalNotes: nextNotes || undefined,
        rightsStatus: rightsConfirmed ? "AUTHORIZED" : undefined,
      });
      setEditingTranslation(false);
      toast.success("Đã lưu bản chuyển ngữ tiếng Việt (bản gốc vẫn giữ nguyên).");
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Lưu bản dịch thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchActiveVersion = async (
    targetVersion: "source" | "translation",
  ) => {
    setSaving(true);
    try {
      await apiClient.updateCandidateLocalization(story.id, {
        activeVersion: targetVersion,
      });
      toast.success(
        targetVersion === "translation"
          ? "Đã chọn BẢN DỊCH TIẾNG VIỆT làm nội dung chính để chấm điểm & chuyển thể."
          : "Đã khôi phục BẢN GỐC làm nội dung chính.",
      );
      await onActionDone();
    } catch (err) {
      toast.fromError(err, "Đổi phiên bản nội dung thất bại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="min-w-0">
      <EyebrowLabel>PHIẾU BIÊN TẬP</EyebrowLabel>
      <div className="mt-2 mb-4 flex items-start justify-between gap-3">
        <h2>{story.title}</h2>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleToggleBookmark()}
          title="Gắn sao yêu thích"
          className="grid h-11 w-11 shrink-0 place-items-center border border-hairline text-lg transition hover:bg-canvas"
        >
          <span
            className={
              disc?.isBookmarked
                ? "text-[var(--status-warn)]"
                : "text-ink-secondary"
            }
          >
            {disc?.isBookmarked ? "★" : "☆"}
          </span>
        </button>
      </div>

      {/* 4-Cell AI Score Grid matching prototype Collector.tsx line 68 */}
      {disc?.score && (
        <div className="grid grid-cols-2 divide-x divide-hairline border border-hairline sm:grid-cols-4">
          {[
            { label: "TỔNG", val: disc.score.overallScore },
            { label: "HOOK", val: disc.score.hookScore },
            { label: "HÌNH ẢNH", val: disc.score.visualScore },
            { label: "CẢM XÚC", val: disc.score.emotionScore },
          ].map((item) => (
            <div key={item.label} className="p-2.5 sm:p-3">
              <div className="font-mono text-xs text-ink-secondary">
                {item.label}
              </div>
              {typeof item.val === "number" && Number.isFinite(item.val) ? (
                <AiScoreBadge score={item.val} size="lg" showTier />
              ) : (
                <span className="font-mono text-2xl text-ink">—</span>
              )}
            </div>
          ))}
        </div>
      )}

      {disc?.score?.reasoning && (
        <p className="my-3 text-ink-secondary">{disc.score.reasoning}</p>
      )}

      {/* Advisory Direction Recommendations (purely suggestive, creator always chooses) */}
      {(() => {
        const recs =
          story.metadata?.directionRecommendations ??
          disc?.score?.directionRecommendations ??
          [];
        if (!Array.isArray(recs) || recs.length === 0) return null;
        return (
          <div className="my-3 border border-hairline bg-canvas p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-vermilion">
                GỢI Ý HƯỚNG ĐI KỂ CHUYỆN
              </span>
              <span className="font-mono text-[10px] text-ink-muted">
                CHỈ THAM KHẢO · BẠN TỰ CHỌN KHI TẠO COMIC
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {recs.slice(0, 2).map((rec, idx) => {
                const meta = getStoryDirectionMeta(rec.direction);
                const suggestedPanels =
                  rec.recommendedPanels ??
                  estimateRecommendedPanels(story.originalText, rec.direction);
                return (
                  <div
                    key={`${rec.direction}-${idx}`}
                    className="border border-hairline bg-paper p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-xs text-ink">{meta.name}</strong>
                      <span
                        className={`font-mono text-xs font-semibold ${
                          idx === 0 ? "text-vermilion" : "text-ink-secondary"
                        }`}
                      >
                        {rec.fitScore}% · {suggestedPanels} khung
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
                      {rec.reason}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      <div className="my-3 flex flex-wrap items-center gap-2">
        <span className="sc-tag">
          {disc?.sourceName ?? story.sourceTitle ?? "Nguồn"}
        </span>
        <span className="sc-tag">
          {(story.originalText?.length ?? 0).toLocaleString("vi-VN")} ký tự
        </span>
        {disc?.extractor && <span className="sc-tag">{disc.extractor}</span>}
        {Array.isArray(disc?.score?.tags) &&
          disc.score.tags.map((tag: string) => (
            <span key={tag} className="sc-tag">
              #{tag}
            </span>
          ))}
        {typeof disc?.upvotes === "number" && (
          <span className="sc-tag font-mono">
            REDDIT · ↑{disc.upvotes.toLocaleString("vi-VN")}
          </span>
        )}
        {disc?.seed?.endingTone && (
          <span className="sc-tag font-mono">
            MOTIF · {disc.seed.endingTone}
          </span>
        )}
      </div>

      {disc?.seed && (
        <div className="mb-3 border border-hairline bg-canvas p-3 text-xs text-ink-secondary">
          <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Tổ hợp Ngân hàng Motif
          </div>
          <div className="grid gap-1 sm:grid-cols-2">
            <div>
              <strong className="text-ink">Nhân vật:</strong>{" "}
              {disc.seed.characterPair}
            </div>
            <div>
              <strong className="text-ink">Nghịch cảnh:</strong>{" "}
              {disc.seed.adversity}
            </div>
            <div className="sm:col-span-2">
              <strong className="text-ink">Chi tiết thị giác:</strong>{" "}
              {disc.seed.visualAnchor}
            </div>
          </div>
        </div>
      )}

      {hasForeignOrBilingual && (
        <section className="mb-4 border border-hairline bg-canvas p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-vermilion">
                BÀN CHUYỂN NGỮ SONG NGỮ · GIỮ NGUYÊN BẢN GỐC
              </div>
              <div className="mt-0.5 text-xs text-ink-secondary">
                Đang dùng:{" "}
                <strong className="font-mono uppercase text-ink">
                  {activeVersion === "translation"
                    ? "BẢN DỊCH TIẾNG VIỆT (VI)"
                    : `BẢN GỐC (${sourceSnapshot.language.toUpperCase()})`}
                </strong>
                {translationSnapshot?.provider
                  ? ` · AI: ${translationSnapshot.provider}${translationSnapshot.model ? ` (${translationSnapshot.model})` : ""}`
                  : ""}
                {translationSnapshot?.editedAt ? " · Đã biên tập tay" : ""}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <StudioButton
                variant="secondary"
                size="sm"
                onClick={() => void handleCopyLocalizationPrompt()}
              >
                Copy Prompt Dịch
              </StudioButton>
              <StudioButton
                variant="secondary"
                size="sm"
                onClick={() => setEditingTranslation((v) => !v)}
              >
                {editingTranslation
                  ? "Đóng sửa dịch"
                  : translationSnapshot
                    ? "Sửa bản dịch"
                    : "Nhập / Dán JSON dịch"}
              </StudioButton>
              <StudioButton
                size="sm"
                disabled={localizing || !rightsConfirmed}
                onClick={() => void handleRunLocalization()}
              >
                {localizing
                  ? "AI đang dịch..."
                  : translationSnapshot
                    ? "Dịch lại (AI)"
                    : "Dịch sang tiếng Việt"}
              </StudioButton>
            </div>
          </div>

          <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
            <input
              type="checkbox"
              checked={rightsConfirmed}
              onChange={(e) => setRightsConfirmed(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>
              Tôi xác nhận có quyền dịch và sử dụng nội dung từ{" "}
              <strong className="text-ink">
                {disc?.sourceName ?? story.sourceTitle ?? "nguồn này"}
              </strong>
            </span>
          </label>

          {loc?.error && (
            <div className="mt-2 border border-[var(--status-danger)] px-3 py-2 text-xs text-[var(--status-danger)]">
              Lỗi chuyển ngữ: {loc.error}
            </div>
          )}

          {loc?.scoreStale && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border border-[var(--status-warn)] bg-paper px-3 py-2 text-xs text-ink">
              <span>
                Phiên bản nội dung đang dùng đã thay đổi — điểm AI hiện tại có
                thể đã cũ.
              </span>
              <StudioButton
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void onScore(story.id)}
              >
                Chấm lại ngay
              </StudioButton>
            </div>
          )}

          {editingTranslation && (
            <div className="mt-3 grid gap-2.5 border-t border-hairline pt-3">
              <label className="grid gap-1 text-xs text-ink-secondary">
                <span>Tiêu đề tiếng Việt</span>
                <input
                  type="text"
                  value={transTitleDraft}
                  onChange={(e) => setTransTitleDraft(e.target.value)}
                  placeholder="Tiêu đề tiếng Việt tự nhiên..."
                  className="w-full"
                />
              </label>
              <label className="grid gap-1 text-xs text-ink-secondary">
                <span>
                  Nội dung bản dịch tiếng Việt (hoặc dán thẳng khối JSON từ
                  ChatGPT/Gemini)
                </span>
                <textarea
                  rows={8}
                  value={transTextDraft}
                  onChange={(e) => setTransTextDraft(e.target.value)}
                  placeholder="Dán nội dung bản dịch hoặc JSON { title, localizedText, culturalNotes }..."
                  className="w-full"
                />
              </label>
              <label className="grid gap-1 text-xs text-ink-secondary">
                <span>Ghi chú chuyển ngữ / xưng hô (tùy chọn)</span>
                <input
                  type="text"
                  value={transNotesDraft}
                  onChange={(e) => setTransNotesDraft(e.target.value)}
                  placeholder="VD: Giữ ngôi kể tôi - cô ấy, giọng tâm sự trầm..."
                  className="w-full"
                />
              </label>
              <div className="flex flex-wrap justify-end gap-2">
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
                  onClick={() => void handleSaveTranslationDraft()}
                >
                  {saving ? "Đang lưu..." : "Lưu bản dịch"}
                </StudioButton>
              </div>
            </div>
          )}

          {translationSnapshot && !editingTranslation && (
            <div className="mt-3 border-t border-hairline pt-3">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1 font-mono text-[11px]">
                  {(
                    [
                      { id: "SPLIT", label: "SONG SONG" },
                      { id: "SOURCE", label: "CHỈ BẢN GỐC" },
                      { id: "VI", label: "CHỈ BẢN DỊCH" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCompareTab(t.id)}
                      className={`border px-2.5 py-1 ${
                        compareTab === t.id
                          ? "border-vermilion font-semibold text-vermilion"
                          : "border-hairline text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {activeVersion !== "translation" ? (
                    <StudioButton
                      size="sm"
                      disabled={saving}
                      onClick={() =>
                        void handleSwitchActiveVersion("translation")
                      }
                    >
                      Dùng bản dịch này
                    </StudioButton>
                  ) : (
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      onClick={() => void handleSwitchActiveVersion("source")}
                    >
                      Khôi phục bản gốc
                    </StudioButton>
                  )}
                </div>
              </div>

              {translationSnapshot.culturalNotes && (
                <p className="mb-2.5 border-l-2 border-vermilion pl-2.5 text-xs text-ink-secondary">
                  <strong className="text-ink">Ghi chú chuyển ngữ:</strong>{" "}
                  {translationSnapshot.culturalNotes}
                </p>
              )}

              <div
                className={`grid gap-3 ${
                  compareTab === "SPLIT" ? "lg:grid-cols-2" : "grid-cols-1"
                }`}
              >
                {(compareTab === "SPLIT" || compareTab === "SOURCE") && (
                  <div className="border border-hairline bg-paper p-3">
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px] uppercase text-ink-muted">
                      <span>
                        BẢN GỐC ({sourceSnapshot.language.toUpperCase()})
                      </span>
                      {activeVersion === "source" && (
                        <span className="text-[var(--status-ok)]">
                          ĐANG DÙNG
                        </span>
                      )}
                    </div>
                    <div className="mb-1.5 text-sm font-semibold text-ink">
                      {sourceSnapshot.title}
                    </div>
                    <div className="max-h-64 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
                      {sourceSnapshot.text}
                    </div>
                  </div>
                )}

                {(compareTab === "SPLIT" || compareTab === "VI") && (
                  <div className="border border-hairline bg-paper p-3">
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px] uppercase text-ink-muted">
                      <span>BẢN CHUYỂN NGỮ (VI)</span>
                      {activeVersion === "translation" && (
                        <span className="text-[var(--status-ok)]">
                          ĐANG DÙNG
                        </span>
                      )}
                    </div>
                    <div className="mb-1.5 text-sm font-semibold text-ink">
                      {translationSnapshot.title}
                    </div>
                    <div className="max-h-64 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-ink">
                      {translationSnapshot.text}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {story.sourceUrl && (
        <div className="mb-3 flex flex-wrap items-center gap-4 font-mono text-xs">
          <a
            href={story.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="text-vermilion hover:underline"
          >
            Mở bài gốc ↗
          </a>
          <button
            type="button"
            disabled={reExtracting}
            onClick={() => void handleReExtract(false)}
            className="text-ink-secondary hover:text-ink disabled:opacity-50"
          >
            {reExtracting ? "Đang bóc..." : "Bóc lại (Readability)"}
          </button>
          <button
            type="button"
            disabled={reExtracting}
            onClick={() => void handleReExtract(true)}
            className="text-ink-secondary hover:text-ink disabled:opacity-50"
          >
            Bóc lại (Jina)
          </button>
        </div>
      )}

      {/* Editor Note */}
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-[220px] flex-1 gap-2">
          <span>Ghi chú biên tập</span>
          <input
            type="text"
            value={editorNote}
            onChange={(e) => setEditorNote(e.target.value)}
            placeholder="Ghi chú bối cảnh, điểm nhấn..."
            className="w-full"
          />
        </label>
        <StudioButton
          variant="secondary"
          disabled={saving}
          onClick={() => void handleSaveNote()}
        >
          Lưu ghi chú
        </StudioButton>
      </div>

      {/* Action Buttons matching prototype Collector.tsx line 68 */}
      <div className="my-4 flex flex-wrap gap-2">
        <StudioButton
          variant="secondary"
          onClick={() => setEditing((v) => !v)}
        >
          {editing ? "Đóng sửa" : "Sửa nhanh"}
        </StudioButton>
        <StudioButton
          variant="secondary"
          disabled={busy}
          onClick={() => void onScore(story.id)}
        >
          Chấm lại
        </StudioButton>
        <StudioButton
          variant="secondary"
          disabled={busy}
          onClick={() => void onDecision(story.id, "REJECTED", false)}
        >
          Bỏ qua
        </StudioButton>
        <StudioButton
          disabled={busy}
          onClick={() => void onDecision(story.id, "APPROVED", true)}
        >
          Duyệt
        </StudioButton>
        <StudioButton
          variant="secondary"
          disabled={busy}
          onClick={() => {
            void (async () => {
              await onDecision(story.id, "APPROVED", true);
              router.push(`/stories/${story.id}`);
            })();
          }}
        >
          Duyệt &amp; Mở Biên tập →
        </StudioButton>
        {linkedComics.length > 0 && (
          <Link href={`/comics/${linkedComics[0].id}/storyboard`}>
            <StudioButton variant="secondary">Mở Comic →</StudioButton>
          </Link>
        )}
        <StudioButton
          variant="secondary"
          disabled={busy}
          onClick={() => void onDelete(story.id)}
        >
          Xóa
        </StudioButton>
      </div>

      {/* Inline Edit OR Full Text Reader */}
      {editing ? (
        <div className="grid gap-3 border-t border-hairline pt-4">
          <label className="grid gap-2">
            <span>Tiêu đề</span>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full"
            />
          </label>
          <label className="grid gap-2">
            <span>Toàn văn</span>
            <textarea
              rows={10}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="w-full"
            />
          </label>
          <div className="flex gap-2">
            <StudioButton
              variant="secondary"
              onClick={() => setEditing(false)}
            >
              Hủy
            </StudioButton>
            <StudioButton disabled={saving} onClick={() => void handleSaveEdit()}>
              {saving ? "Đang lưu..." : "Lưu nội dung"}
            </StudioButton>
          </div>
        </div>
      ) : (
        <div className="border-t border-hairline pt-4">
          <h3 className="mb-2 font-bold text-ink">Toàn văn</h3>
          <p className="whitespace-pre-wrap break-words leading-7 text-ink-secondary">
            {story.originalText || "Chưa có toàn văn. Dùng Sửa nhanh để bổ sung."}
          </p>
        </div>
      )}
    </article>
  );
}
