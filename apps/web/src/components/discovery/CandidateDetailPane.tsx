"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";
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
  onActionDone: (message: string) => void | Promise<void>;
}

export function CandidateDetailPane({
  story,
  busy,
  onScore,
  onDecision,
  onDelete,
  onActionDone,
}: CandidateDetailPaneProps) {
  const disc = (story.metadata as Record<string, any> | undefined)?.discovery;

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(story.title);
  const [editText, setEditText] = useState(story.originalText ?? "");
  const [editorNote, setEditorNote] = useState<string>(disc?.editorNote ?? "");
  const [saving, setSaving] = useState(false);
  const [reExtracting, setReExtracting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setEditing(false);
    setEditTitle(story.title);
    setEditText(story.originalText ?? "");
    setEditorNote(disc?.editorNote ?? "");
    setLocalError(null);
  }, [story.id, story.title, story.originalText, disc?.editorNote]);

  const handleToggleBookmark = async () => {
    setSaving(true);
    try {
      await apiClient.updateCandidate(story.id, {
        isBookmarked: !disc?.isBookmarked,
      });
      await onActionDone(
        !disc?.isBookmarked
          ? "Đã gắn sao yêu thích (★) cho câu chuyện."
          : "Đã bỏ dấu sao yêu thích.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async () => {
    setSaving(true);
    setLocalError(null);
    try {
      await apiClient.updateCandidate(story.id, {
        title: editTitle.trim(),
        originalText: editText.trim(),
        editorNote: editorNote.trim(),
      });
      setEditing(false);
      await onActionDone("Đã lưu chỉnh sửa câu chuyện & ghi chú biên tập.");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Lưu chỉnh sửa lỗi");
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
      await onActionDone("Đã lưu ghi chú biên tập.");
    } finally {
      setSaving(false);
    }
  };

  const handleReExtract = async (forceJina: boolean) => {
    setReExtracting(true);
    setLocalError(null);
    try {
      await apiClient.reExtractCandidate(story.id, forceJina);
      await onActionDone(
        forceJina
          ? "Đã bóc lại trọn bài bằng Jina Reader."
          : "Đã bóc lại trọn bài bằng Readability.",
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Bóc lại bài thất bại");
    } finally {
      setReExtracting(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-4 dark:border-zinc-800">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleToggleBookmark()}
              title="Gắn sao yêu thích"
              className={`text-base leading-none transition ${
                disc?.isBookmarked
                  ? "text-amber-500"
                  : "text-zinc-300 hover:text-amber-400"
              }`}
            >
              ★
            </button>
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              {disc?.sourceName ?? story.sourceTitle}
            </span>
            <span>•</span>
            <span>
              {(story.originalText?.length ?? 0).toLocaleString("vi-VN")} ký tự
            </span>
            {disc?.extractor && (
              <>
                <span>•</span>
                <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Bóc bằng: {disc.extractor}
                </span>
              </>
            )}
          </div>

          <h3 className="mt-2 text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {story.title}
          </h3>

          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
            {story.sourceUrl && (
              <a
                href={story.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Mở bài viết gốc ↗
              </a>
            )}
            {story.sourceUrl && (
              <>
                <button
                  type="button"
                  disabled={reExtracting}
                  onClick={() => void handleReExtract(false)}
                  className="text-zinc-500 hover:text-indigo-600 disabled:opacity-50"
                >
                  {reExtracting ? "Đang bóc..." : "↻ Bóc lại (Readability)"}
                </button>
                <button
                  type="button"
                  disabled={reExtracting}
                  onClick={() => void handleReExtract(true)}
                  className="text-zinc-500 hover:text-indigo-600 disabled:opacity-50"
                >
                  ↻ Bóc lại (Jina)
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {editing ? "Đóng sửa" : "Sửa nhanh"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onScore(story.id)}
            className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Chấm lại
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onDecision(story.id, "REJECTED", false)}
            className="rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-900 dark:text-amber-300"
          >
            Bỏ qua (R)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onDecision(story.id, "APPROVED", true)}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Duyệt (A)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onDelete(story.id)}
            className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-400"
            title="Xóa vĩnh viễn khỏi cơ sở dữ liệu (Del)"
          >
            Xóa hẳn
          </button>
        </div>
      </div>

      {localError && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {localError}
        </div>
      )}

      {/* AI Score Breakdown */}
      {disc?.score && (
        <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-lg bg-white p-2 dark:bg-zinc-900">
              <div className="text-[11px] text-zinc-500">Tổng điểm</div>
              <div className="text-base font-bold text-indigo-600 dark:text-indigo-400">
                {disc.score.overallScore}
              </div>
            </div>
            <div className="rounded-lg bg-white p-2 dark:bg-zinc-900">
              <div className="text-[11px] text-zinc-500">Hook</div>
              <div className="text-base font-bold">{disc.score.hookScore}</div>
            </div>
            <div className="rounded-lg bg-white p-2 dark:bg-zinc-900">
              <div className="text-[11px] text-zinc-500">Hình ảnh</div>
              <div className="text-base font-bold">{disc.score.visualScore}</div>
            </div>
            <div className="rounded-lg bg-white p-2 dark:bg-zinc-900">
              <div className="text-[11px] text-zinc-500">Cảm xúc</div>
              <div className="text-base font-bold">
                {disc.score.emotionScore}
              </div>
            </div>
          </div>
          {disc.score.reasoning && (
            <p className="mt-3 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
              <strong>Nhận xét AI:</strong> {disc.score.reasoning}
            </p>
          )}
          {Array.isArray(disc.score.tags) && disc.score.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {disc.score.tags.map((tag: string) => (
                <span
                  key={tag}
                  className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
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
          className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
        />
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveNote()}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          Lưu ghi chú
        </button>
      </div>

      {/* Inline Quick Edit OR Full Reader */}
      {editing ? (
        <div className="mt-4 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/30 p-4 dark:border-indigo-900 dark:bg-indigo-950/20">
          <label className="block text-xs font-semibold">Tiêu đề</label>
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
          <label className="block text-xs font-semibold">
            Nội dung câu chuyện (originalText)
          </label>
          <textarea
            rows={12}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white p-3 text-sm leading-6 dark:border-zinc-700 dark:bg-zinc-950"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveEdit()}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Nội dung câu chuyện đã bóc tách (originalText)
          </h4>
          <div className="mt-2 whitespace-pre-line rounded-xl border border-zinc-200 bg-white p-4 text-sm leading-7 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
            {story.originalText}
          </div>
        </div>
      )}
    </div>
  );
}
