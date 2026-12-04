"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useComicWorkspace } from "@/components/comics/ComicWorkspaceContext";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, type ComicPanelDetail } from "@/lib/api";
import { StudioButton } from "@/shared/ui/primitives";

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
        <p className="text-ink-secondary">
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
    <div>
      {/* Toolbar matching prototype Comics.tsx line 89 */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="mr-4 grow">Kịch bản khung</h2>
        <StudioButton
          variant="secondary"
          onClick={() => void handleCopyStoryboardPrompt()}
        >
          Copy Prompt
        </StudioButton>
        <StudioButton
          variant="secondary"
          disabled={creatingVersion}
          onClick={() => void handleCreateNewVersion()}
        >
          + Version mới
        </StudioButton>
        <StudioButton
          variant="secondary"
          disabled={saving}
          onClick={() => void handleSavePanels()}
        >
          {saving ? "Đang lưu..." : "Lưu"}
        </StudioButton>
        <StudioButton
          disabled={approving}
          onClick={() => void handleApproveAndNext()}
        >
          {approving ? "Đang duyệt..." : "Duyệt & Sang Vẽ tranh →"}
        </StudioButton>
      </div>

      {hasGeneratedImages && (
        <div className="mb-4 border-l-2 border-[var(--status-warn)] bg-surface px-4 py-3 text-ink-secondary">
          Phiên bản này đã có ảnh vẽ sẵn. Nếu chỉ muốn xem ảnh hoặc ghép slide,
          hãy chuyển thẳng sang bước{" "}
          <strong className="text-ink">02 Vẽ tranh</strong> hoặc{" "}
          <strong className="text-ink">03 Render &amp; Soi slide</strong>.
        </div>
      )}

      {/* Panels list matching prototype Comics.tsx line 90 */}
      <div className="sc-panel divide-y divide-hairline">
        {drafts.map((panel, idx) => {
          const charCount = panel.narration.trim().length;
          const isLong = charCount > NARRATION_WARN_LIMIT;

          return (
            <article key={panel.id} className="p-4 sm:p-5">
              <div className="mb-4 flex items-center gap-4">
                <strong className="font-mono text-ink">
                  #{String(panel.panelNumber).padStart(2, "0")}
                </strong>
                <select
                  aria-label={`Góc máy khung ${panel.panelNumber}`}
                  value={panel.cameraAngle}
                  onChange={(e) =>
                    updateDraft(idx, "cameraAngle", e.target.value)
                  }
                >
                  <option value="WIDE_SHOT">WIDE_SHOT (Toàn cảnh)</option>
                  <option value="MEDIUM_SHOT">MEDIUM_SHOT (Trung cảnh)</option>
                  <option value="CLOSE_UP">CLOSE_UP (Cận mặt)</option>
                  <option value="OVER_SHOULDER">OVER_SHOULDER (Qua vai)</option>
                  <option value="TOP_DOWN">TOP_DOWN (Từ trên xuống)</option>
                </select>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid content-start gap-2">
                  <span>Lời dẫn tiếng Việt</span>
                  <textarea
                    rows={4}
                    value={panel.narration}
                    onChange={(e) =>
                      updateDraft(idx, "narration", e.target.value)
                    }
                    placeholder="VD: Tôi và cô ấy chia tay sau 5 năm bên nhau..."
                    className="w-full"
                  />
                  <span
                    className={`font-mono ${
                      isLong
                        ? "text-[var(--status-warn)]"
                        : "text-ink-secondary"
                    }`}
                  >
                    {charCount} / {NARRATION_RECOMMENDED_LIMIT} KÝ TỰ
                  </span>
                </label>

                <div className="grid gap-3">
                  <label className="grid gap-2">
                    <span>Mô tả cảnh</span>
                    <textarea
                      rows={3}
                      value={panel.sceneDescription}
                      onChange={(e) =>
                        updateDraft(idx, "sceneDescription", e.target.value)
                      }
                      className="w-full"
                    />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="grid gap-2">
                      <span>Hành động</span>
                      <input
                        type="text"
                        value={panel.actionDescription}
                        onChange={(e) =>
                          updateDraft(idx, "actionDescription", e.target.value)
                        }
                        className="min-w-0 w-full"
                      />
                    </label>
                    <label className="grid gap-2">
                      <span>Biểu cảm</span>
                      <input
                        type="text"
                        value={panel.expressionDescription}
                        onChange={(e) =>
                          updateDraft(
                            idx,
                            "expressionDescription",
                            e.target.value,
                          )
                        }
                        className="min-w-0 w-full"
                      />
                    </label>
                    <label className="grid gap-2">
                      <span>Bối cảnh</span>
                      <input
                        type="text"
                        value={panel.background}
                        onChange={(e) =>
                          updateDraft(idx, "background", e.target.value)
                        }
                        className="min-w-0 w-full"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
