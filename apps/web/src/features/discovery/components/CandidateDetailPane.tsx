"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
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
  const toast = useToast();
  const disc = (story.metadata as Record<string, any> | undefined)?.discovery;

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(story.title);
  const [editText, setEditText] = useState(story.originalText ?? "");
  const [editorNote, setEditorNote] = useState<string>(disc?.editorNote ?? "");
  const [saving, setSaving] = useState(false);
  const [reExtracting, setReExtracting] = useState(false);
  const [showOriginalEn, setShowOriginalEn] = useState(false);

  useEffect(() => {
    setEditing(false);
    setShowOriginalEn(false);
    setEditTitle(story.title);
    setEditText(story.originalText ?? "");
    setEditorNote(disc?.editorNote ?? "");
  }, [story.id, story.title, story.originalText, disc?.editorNote]);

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

      {disc?.rawOriginalText && (
        <div className="mb-3">
          <button
            type="button"
            onClick={() => setShowOriginalEn((v) => !v)}
            className="font-mono text-xs text-vermilion hover:underline"
          >
            {showOriginalEn
              ? "Ẩn bản gốc tiếng Anh"
              : "Xem bản gốc tiếng Anh (Reddit)"}
          </button>
          {showOriginalEn && (
            <div className="mt-2 border border-hairline bg-canvas p-3 text-xs leading-relaxed text-ink-secondary">
              {disc.rawOriginalTitle && (
                <div className="mb-1.5 font-semibold text-ink">
                  {disc.rawOriginalTitle}
                </div>
              )}
              <div className="max-h-48 overflow-y-auto whitespace-pre-wrap">
                {disc.rawOriginalText}
              </div>
            </div>
          )}
        </div>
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
