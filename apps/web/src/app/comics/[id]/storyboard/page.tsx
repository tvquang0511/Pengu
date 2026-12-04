"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useComicWorkspace } from "@/components/comics/ComicWorkspaceContext";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, type ComicPanelDetail } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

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

const NARRATION_RECOMMENDED_LIMIT = 90;
const NARRATION_WARN_LIMIT = 95;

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
        "Version này đã có ảnh vẽ sẵn. Lưu lại toàn bộ Storyboard hiện tại sẽ tạo lại Panel mới và bỏ liên kết ảnh cũ trong DB (file gốc vẫn còn trên Storage). Bạn có chắc chắn muốn lưu?",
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
      toast.success("Đã lưu Storyboard.");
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
      toast.success("Đã duyệt Storyboard. Chuyển sang bước vẽ tranh.");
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
      toast.success("Đã copy prompt Storyboard vào clipboard.");
    } catch (error) {
      toast.fromError(error, "Không copy được prompt");
    }
  }

  if (!activeVersion) {
    return (
      <div className="sc-panel p-12 text-center">
        <p className="text-sm text-ink-secondary">
          {comic?.status === "QUEUED" || comic?.status === "GENERATING"
            ? "AI đang chia Storyboard thành từng khung tranh, vui lòng chờ vài giây..."
            : "Chưa có phiên bản Storyboard nào."}
        </p>
        <div className="mt-4">
          <StudioButton
            disabled={creatingVersion}
            onClick={() => void handleCreateNewVersion()}
          >
            {creatingVersion ? "Đang xếp hàng..." : "Sinh Storyboard mới"}
          </StudioButton>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="sc-panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <EyebrowLabel index={`v${activeVersion.versionNumber}`}>
            KỊCH BẢN {drafts.length} KHUNG TRANH
          </EyebrowLabel>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Rà soát lời dẫn tiếng Việt (khuyến nghị ≤ {NARRATION_RECOMMENDED_LIMIT}{" "}
            ký tự để hộp chữ trên slide 4:5 gọn mắt) và mô tả cảnh trước khi vẽ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StudioButton
            variant="ghost"
            size="sm"
            onClick={() => void handleCopyStoryboardPrompt()}
          >
            Copy Prompt
          </StudioButton>
          <StudioButton
            variant="secondary"
            size="sm"
            disabled={creatingVersion}
            onClick={() => void handleCreateNewVersion()}
          >
            + Version mới
          </StudioButton>
          <StudioButton
            variant="secondary"
            size="sm"
            disabled={saving}
            onClick={() => void handleSavePanels()}
          >
            {saving ? "Đang lưu..." : "Lưu Storyboard"}
          </StudioButton>
          <StudioButton
            size="sm"
            disabled={approving}
            onClick={() => void handleApproveAndNext()}
          >
            {approving ? "Đang duyệt..." : "Duyệt & Sang Vẽ tranh →"}
          </StudioButton>
        </div>
      </div>

      {hasGeneratedImages && (
        <div className="border-l-2 border-[var(--status-warn)] bg-surface px-4 py-3 text-xs text-ink-secondary">
          Phiên bản này đã có ảnh vẽ sẵn. Nếu chỉ muốn xem ảnh hoặc ghép slide,
          hãy chuyển thẳng sang bước{" "}
          <strong className="text-ink">02 Nhân vật &amp; Vẽ tranh</strong> hoặc{" "}
          <strong className="text-ink">03 Render &amp; Soi slide</strong>.
        </div>
      )}

      {/* Panels list */}
      <div className="divide-y divide-hairline border border-hairline bg-surface">
        {drafts.map((panel, idx) => {
          const charCount = panel.narration.trim().length;
          const isLong = charCount > NARRATION_WARN_LIMIT;

          return (
            <div key={panel.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-medium text-vermilion">
                    #{String(panel.panelNumber).padStart(2, "0")}
                  </span>
                  <span className="text-xs font-semibold text-ink">
                    Khung {panel.panelNumber}
                  </span>
                </div>

                <select
                  value={panel.cameraAngle}
                  onChange={(e) =>
                    updateDraft(idx, "cameraAngle", e.target.value)
                  }
                  className="rounded-md border border-line-strong bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink outline-none focus:border-vermilion"
                >
                  <option value="WIDE_SHOT">WIDE_SHOT (Toàn cảnh)</option>
                  <option value="MEDIUM_SHOT">MEDIUM_SHOT (Trung cảnh)</option>
                  <option value="CLOSE_UP">CLOSE_UP (Cận mặt)</option>
                  <option value="OVER_SHOULDER">OVER_SHOULDER (Qua vai)</option>
                  <option value="TOP_DOWN">TOP_DOWN (Từ trên xuống)</option>
                </select>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="sc-eyebrow">
                      Lời dẫn tiếng Việt (Narration)
                    </label>
                    <span
                      className={`font-mono text-[10px] ${
                        isLong
                          ? "text-[var(--status-warn)]"
                          : "text-ink-muted"
                      }`}
                    >
                      {charCount} / {NARRATION_RECOMMENDED_LIMIT} KÝ TỰ
                      {isLong ? " · HƠI DÀI" : ""}
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={panel.narration}
                    onChange={(e) =>
                      updateDraft(idx, "narration", e.target.value)
                    }
                    placeholder="VD: Tôi và cô ấy chia tay sau 5 năm bên nhau..."
                    className={`mt-1.5 w-full rounded-md border bg-canvas px-3 py-2 text-xs leading-relaxed text-ink outline-none focus:border-vermilion ${
                      isLong
                        ? "border-[var(--status-warn)]"
                        : "border-line-strong"
                    }`}
                  />
                </div>

                <div>
                  <label className="sc-eyebrow block">
                    Mô tả khung cảnh cho AI vẽ (Scene Description)
                  </label>
                  <textarea
                    rows={2}
                    value={panel.sceneDescription}
                    onChange={(e) =>
                      updateDraft(idx, "sceneDescription", e.target.value)
                    }
                    className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs leading-relaxed text-ink outline-none focus:border-vermilion"
                  />
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={panel.actionDescription}
                  onChange={(e) =>
                    updateDraft(idx, "actionDescription", e.target.value)
                  }
                  placeholder="Hành động..."
                  className="rounded-md border border-hairline bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
                />
                <input
                  type="text"
                  value={panel.expressionDescription}
                  onChange={(e) =>
                    updateDraft(idx, "expressionDescription", e.target.value)
                  }
                  placeholder="Biểu cảm khuôn mặt..."
                  className="rounded-md border border-hairline bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
                />
                <input
                  type="text"
                  value={panel.background}
                  onChange={(e) =>
                    updateDraft(idx, "background", e.target.value)
                  }
                  placeholder="Bối cảnh nền..."
                  className="rounded-md border border-hairline bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
