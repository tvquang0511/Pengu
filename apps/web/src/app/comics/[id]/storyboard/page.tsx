"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useComicWorkspace } from "@/components/comics/ComicWorkspaceContext";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, type ComicPanelDetail } from "@/lib/api";

interface EditablePanel {
  id: string;
  panelNumber: number;
  narration: string;
  sceneDescription: string;
  actionDescription: string;
  expressionDescription: string;
  cameraAngle: string;
  background: string;
}

export default function ComicStoryboardPage() {
  const { comicId, comic, activeVersion, refreshComic } = useComicWorkspace();
  const router = useRouter();
  const toast = useToast();

  const [drafts, setDrafts] = useState<EditablePanel[]>([]);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [creatingVersion, setCreatingVersion] = useState(false);

  useEffect(() => {
    if (!activeVersion) {
      setDrafts([]);
      return;
    }
    setDrafts(
      activeVersion.panels.map((p: ComicPanelDetail) => ({
        id: p.id,
        panelNumber: p.panelNumber,
        narration: p.narration ?? "",
        sceneDescription: p.sceneDescription ?? "",
        actionDescription: p.actionDescription ?? "",
        expressionDescription: p.expressionDescription ?? "",
        cameraAngle: p.cameraAngle ?? "MEDIUM_SHOT",
        background: p.background ?? "",
      })),
    );
  }, [activeVersion]);

  const hasGeneratedImages = Boolean(
    activeVersion?.panels.some((p) =>
      p.assets?.some((a) => a.type === "PANEL_IMAGE"),
    ),
  );

  function updateDraft(
    idx: number,
    field: keyof EditablePanel,
    value: string,
  ) {
    setDrafts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    );
  }

  async function handleSavePanels() {
    if (!activeVersion) return;
    if (
      hasGeneratedImages &&
      !window.confirm(
        "Version này đã có ảnh vẽ sẵn. Lưu lại toàn bộ Storyboard hiện tại sẽ tạo lại Panel mới và bỏ liên kết ảnh cũ trong DB (file gốc vẫn còn trên MinIO). Bạn có chắc chắn muốn lưu?",
      )
    ) {
      return;
    }

    setSaving(true);
    try {
      await apiClient.updateVersionPanels(comicId, activeVersion.id, {
        layoutType:
          (activeVersion.layoutType as "VERTICAL" | "GRID" | "CAROUSEL") ||
          "VERTICAL",
        panels: drafts.map((d, idx) => ({
          panelNumber: idx + 1,
          narration: d.narration.trim() || null,
          sceneDescription: d.sceneDescription.trim() || `Cảnh ${idx + 1}`,
          actionDescription: d.actionDescription.trim(),
          expressionDescription: d.expressionDescription.trim(),
          cameraAngle: d.cameraAngle,
          background: d.background.trim(),
          dialogue: [],
        })),
      });
      toast.success("Đã lưu Storyboard!");
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Lưu Storyboard thất bại");
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveAndNext() {
    if (!activeVersion) return;
    setApproving(true);
    try {
      await apiClient.approveStoryboardVersion(comicId, activeVersion.id);
      toast.success("Đã duyệt Storyboard! Chuyển sang bước vẽ tranh...");
      await refreshComic();
      router.push(`/comics/${comicId}/artwork`);
    } catch (error) {
      toast.fromError(error, "Duyệt Storyboard thất bại");
    } finally {
      setApproving(false);
    }
  }

  async function handleCreateNewVersion() {
    setCreatingVersion(true);
    try {
      await apiClient.createComicVersion(comicId, {
        targetPanelCount: activeVersion?.totalPanels ?? 10,
        provider: "auto",
      });
      toast.info("Đang sinh phiên bản Storyboard mới...");
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Tạo version mới thất bại");
    } finally {
      setCreatingVersion(false);
    }
  }

  async function handleCopyStoryboardPrompt() {
    try {
      const res = await apiClient.getStoryboardPrompt(
        comicId,
        activeVersion?.totalPanels ?? 10,
      );
      await navigator.clipboard.writeText(res.prompt);
      toast.success("Đã copy prompt Storyboard vào clipboard!");
    } catch (error) {
      toast.fromError(error, "Không copy được prompt");
    }
  }

  if (!activeVersion) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {comic?.status === "QUEUED" || comic?.status === "GENERATING"
            ? "AI đang chia Storyboard thành từng khung tranh, vui lòng chờ vài giây..."
            : "Chưa có phiên bản Storyboard nào."}
        </p>
        <button
          type="button"
          disabled={creatingVersion}
          onClick={handleCreateNewVersion}
          className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {creatingVersion ? "Đang xếp hàng..." : "Sinh Storyboard mới"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <h2 className="text-sm font-bold">
            Kịch bản {drafts.length} khung tranh (Version v
            {activeVersion.versionNumber})
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Rà soát lời dẫn tiếng Việt (narration) và mô tả cảnh trước khi vẽ ảnh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyStoryboardPrompt}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700"
          >
            Copy Prompt
          </button>
          <button
            type="button"
            disabled={creatingVersion}
            onClick={handleCreateNewVersion}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700"
          >
            + Version mới
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSavePanels}
            className="rounded-lg border border-zinc-300 bg-zinc-50 px-3.5 py-1.5 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800"
          >
            {saving ? "Đang lưu..." : "Lưu Storyboard"}
          </button>
          <button
            type="button"
            disabled={approving}
            onClick={handleApproveAndNext}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {approving ? "Đang duyệt..." : "Duyệt & Sang bước Vẽ tranh →"}
          </button>
        </div>
      </div>

      {hasGeneratedImages && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          ⚠️ Phiên bản này đã có ảnh vẽ sẵn. Nếu bạn chỉ muốn xem ảnh hoặc ghép slide, hãy chuyển thẳng sang tab{" "}
          <strong>2. Nhân vật &amp; Vẽ tranh</strong> hoặc{" "}
          <strong>3. Render &amp; Soi slide</strong> (không cần bấm Lưu Storyboard).
        </div>
      )}

      {/* Panels list */}
      <div className="space-y-3">
        {drafts.map((panel, idx) => (
          <div
            key={panel.id}
            className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                  {panel.panelNumber}
                </span>
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Khung #{panel.panelNumber}
                </span>
              </div>
              <select
                value={panel.cameraAngle}
                onChange={(e) =>
                  updateDraft(idx, "cameraAngle", e.target.value)
                }
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="WIDE_SHOT">WIDE_SHOT (Toàn cảnh)</option>
                <option value="MEDIUM_SHOT">MEDIUM_SHOT (Trung cảnh)</option>
                <option value="CLOSE_UP">CLOSE_UP (Cận mặt)</option>
                <option value="OVER_SHOULDER">OVER_SHOULDER (Qua vai)</option>
                <option value="TOP_DOWN">TOP_DOWN (Từ trên xuống)</option>
              </select>
            </div>

            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  Lời dẫn hiện trên hộp chữ (Narration — Tiếng Việt)
                </label>
                <textarea
                  rows={2}
                  value={panel.narration}
                  onChange={(e) =>
                    updateDraft(idx, "narration", e.target.value)
                  }
                  placeholder="VD: Tôi và cô ấy chia tay sau 5 năm bên nhau..."
                  className="mt-1 w-full rounded-lg border border-indigo-200 bg-indigo-50/30 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-indigo-900 dark:bg-zinc-950"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500">
                  Mô tả khung cảnh cho AI vẽ (Scene Description)
                </label>
                <textarea
                  rows={2}
                  value={panel.sceneDescription}
                  onChange={(e) =>
                    updateDraft(idx, "sceneDescription", e.target.value)
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
            </div>

            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={panel.actionDescription}
                onChange={(e) =>
                  updateDraft(idx, "actionDescription", e.target.value)
                }
                placeholder="Hành động..."
                className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
              />
              <input
                type="text"
                value={panel.expressionDescription}
                onChange={(e) =>
                  updateDraft(idx, "expressionDescription", e.target.value)
                }
                placeholder="Biểu cảm khuôn mặt..."
                className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
              />
              <input
                type="text"
                value={panel.background}
                onChange={(e) =>
                  updateDraft(idx, "background", e.target.value)
                }
                placeholder="Bối cảnh nền..."
                className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
