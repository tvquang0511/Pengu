"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import { StatusPill, StudioButton } from "@/shared/ui/primitives";
import type { StoryResponseDto } from "@/types/api";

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

  useEffect(() => {
    setEditing(false);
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
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleToggleBookmark()}
              title="Gắn sao yêu thích"
              className={`text-sm leading-none transition ${
                disc?.isBookmarked
                  ? "text-[var(--status-warn)]"
                  : "text-ink-muted hover:text-[var(--status-warn)]"
              }`}
            >
              ★
            </button>
            <span className="text-ink-secondary">
              {disc?.sourceName ?? story.sourceTitle}
            </span>
            <span>·</span>
            <span>
              {(story.originalText?.length ?? 0).toLocaleString("vi-VN")} ký tự
            </span>
            {disc?.extractor && (
              <StatusPill tone="ok">{disc.extractor}</StatusPill>
            )}
          </div>

          <h3 className="sc-display mt-2 text-lg">{story.title}</h3>

          {story.sourceUrl && (
            <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-[11px]">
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
                className="text-ink-muted hover:text-ink disabled:opacity-50"
              >
                {reExtracting ? "Đang bóc..." : "Bóc lại (Readability)"}
              </button>
              <button
                type="button"
                disabled={reExtracting}
                onClick={() => void handleReExtract(true)}
                className="text-ink-muted hover:text-ink disabled:opacity-50"
              >
                Bóc lại (Jina)
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <StudioButton
            variant="ghost"
            size="sm"
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? "Đóng sửa" : "Sửa nhanh"}
          </StudioButton>
          <StudioButton
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => void onScore(story.id)}
          >
            Chấm lại
          </StudioButton>
          <StudioButton
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => void onDecision(story.id, "REJECTED", false)}
          >
            Bỏ qua (R)
          </StudioButton>
          <StudioButton
            size="sm"
            disabled={busy}
            onClick={() => void onDecision(story.id, "APPROVED", true)}
          >
            Duyệt (A)
          </StudioButton>
          <StudioButton
            variant="danger"
            size="sm"
            disabled={busy}
            onClick={() => void onDelete(story.id)}
            title="Xóa vĩnh viễn khỏi cơ sở dữ liệu (Del)"
          >
            Xóa
          </StudioButton>
        </div>
      </div>

      {/* AI Score Breakdown */}
      {disc?.score && (
        <div className="mt-4 border border-hairline bg-canvas p-4">
          <div className="grid grid-cols-4 gap-px bg-hairline text-center">
            <div className="bg-surface p-2.5">
              <div className="sc-eyebrow">TỔNG</div>
              <div className="mt-1 font-mono text-base font-medium text-vermilion">
                {disc.score.overallScore}
              </div>
            </div>
            <div className="bg-surface p-2.5">
              <div className="sc-eyebrow">HOOK</div>
              <div className="mt-1 font-mono text-base font-medium text-ink">
                {disc.score.hookScore}
              </div>
            </div>
            <div className="bg-surface p-2.5">
              <div className="sc-eyebrow">HÌNH ẢNH</div>
              <div className="mt-1 font-mono text-base font-medium text-ink">
                {disc.score.visualScore}
              </div>
            </div>
            <div className="bg-surface p-2.5">
              <div className="sc-eyebrow">CẢM XÚC</div>
              <div className="mt-1 font-mono text-base font-medium text-ink">
                {disc.score.emotionScore}
              </div>
            </div>
          </div>

          {disc.score.reasoning && (
            <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
              <strong className="text-ink">Nhận xét AI:</strong>{" "}
              {disc.score.reasoning}
            </p>
          )}
          {Array.isArray(disc.score.tags) && disc.score.tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {disc.score.tags.map((tag: string) => (
                <span
                  key={tag}
                  className="border border-hairline bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-secondary"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Editor Note */}
      <div className="mt-4 flex items-center gap-2">
        <input
          type="text"
          value={editorNote}
          onChange={(e) => setEditorNote(e.target.value)}
          placeholder="Ghi chú biên tập (VD: cảnh mưa chiều làm khung 1, nhấn mạnh chiếc ô rách)..."
          className="flex-1 rounded-md border border-hairline bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
        />
        <StudioButton
          variant="secondary"
          size="sm"
          disabled={saving}
          onClick={() => void handleSaveNote()}
        >
          Lưu ghi chú
        </StudioButton>
      </div>

      {/* Inline Quick Edit OR Full Reader */}
      {editing ? (
        <div className="mt-4 space-y-3 border border-hairline bg-canvas p-4">
          <label className="sc-eyebrow block">Tiêu đề</label>
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="w-full rounded-md border border-line-strong bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-vermilion"
          />
          <label className="sc-eyebrow block">
            Nội dung câu chuyện (originalText)
          </label>
          <textarea
            rows={12}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="w-full rounded-md border border-line-strong bg-surface p-3 text-xs leading-6 text-ink outline-none focus:border-vermilion"
          />
          <div className="flex justify-end gap-2">
            <StudioButton
              variant="ghost"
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
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </StudioButton>
          </div>
        </div>
      ) : (
        <div className="mt-5">
          <span className="sc-eyebrow block">
            NỘI DUNG CÂU CHUYỆN ĐÃ BÓC TÁCH
          </span>
          <div className="mt-2 whitespace-pre-line border border-hairline bg-canvas p-4 text-xs leading-7 text-ink-secondary">
            {story.originalText}
          </div>
        </div>
      )}
    </div>
  );
}
