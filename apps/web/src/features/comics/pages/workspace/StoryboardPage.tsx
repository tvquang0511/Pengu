"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { useComicWorkspace } from "@/features/comics/context/ComicWorkspaceContext";
import { useToast } from "@/providers/ToastProvider";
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
const SYMBOLIC_PLACEMENTS = new Set(["TEXT_TOP", "TEXT_CENTER", "TEXT_BOTTOM"]);

export default function ComicStoryboardPage() {
  const { comicId, comic, activeVersion, refreshComic } = useComicWorkspace();
  const isSymbolicMode =
    (comic?.artStyle?.visualRules as Record<string, unknown> | undefined)
      ?.visualMode === "SYMBOLIC_ABSTRACT";
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const initialPanelsParam = Number(searchParams.get("panels") ?? "");
  const [targetPanelCount, setTargetPanelCount] = useState<number>(
    Number.isFinite(initialPanelsParam) &&
      initialPanelsParam >= 4 &&
      initialPanelsParam <= 20
      ? initialPanelsParam
      : 10,
  );
  const [drafts, setDrafts] = useState<EditablePanel[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonDraft, setJsonDraft] = useState("");
  const [importingJson, setImportingJson] = useState(false);
  const [importAsNewVersion, setImportAsNewVersion] = useState(true);

  useEffect(() => {
    if (!activeVersion) {
      setDrafts([]);
      setIsDirty(false);
      return;
    }
    if (activeVersion.totalPanels > 0) {
      setTargetPanelCount(activeVersion.totalPanels);
    }
    setIsDirty(false);
    setDrafts(
      activeVersion.panels.map((p: ComicPanelDetail) => ({
        id: p.id,
        panelNumber: p.panelNumber,
        narration: p.narration ?? "",
        sceneDescription: p.sceneDescription ?? "",
        actionDescription: p.actionDescription ?? "",
        expressionDescription: p.expressionDescription ?? "",
        cameraAngle: isSymbolicMode
          ? SYMBOLIC_PLACEMENTS.has(p.cameraAngle ?? "")
            ? (p.cameraAngle as string)
            : "TEXT_TOP"
          : (p.cameraAngle ?? "MEDIUM_SHOT"),
        background: p.background ?? "",
      })),
    );
  }, [activeVersion, isSymbolicMode]);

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
    setIsDirty(true);
    setDrafts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    );
  }

  function moveDraft(idx: number, direction: -1 | 1) {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= drafts.length) return;
    setIsDirty(true);
    setDrafts((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, picked);
      return copy.map((p, i) => ({ ...p, panelNumber: i + 1 }));
    });
  }

  function insertDraftAfter(idx: number) {
    if (drafts.length >= 20) {
      toast.warning("Tối đa 20 khung cho một phiên bản Storyboard.");
      return;
    }
    setIsDirty(true);
    setDrafts((prev) => {
      const copy = [...prev];
      copy.splice(idx + 1, 0, {
        id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        panelNumber: idx + 2,
        narration: "",
        sceneDescription: "",
        actionDescription: "",
        expressionDescription: "",
        cameraAngle: isSymbolicMode ? "TEXT_TOP" : "MEDIUM_SHOT",
        background: "",
      });
      return copy.map((p, i) => ({ ...p, panelNumber: i + 1 }));
    });
  }

  function removeDraftAt(idx: number) {
    if (drafts.length <= 4) {
      toast.warning("Storyboard cần tối thiểu 4 khung tranh.");
      return;
    }
    setIsDirty(true);
    setDrafts((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((p, i) => ({ ...p, panelNumber: i + 1 })),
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
      setIsDirty(false);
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
      if (isDirty) {
        if (
          hasGeneratedImages &&
          !window.confirm(
            "Bạn có thay đổi Storyboard chưa lưu trên Version đã có ảnh. Lưu thay đổi trước khi sang Vẽ tranh sẽ bỏ liên kết ảnh cũ. Tiếp tục lưu & duyệt?",
          )
        ) {
          setApproving(false);
          return;
        }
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
        setIsDirty(false);
      }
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
        targetPanelCount,
        provider: "auto",
      });
      toast.info(
        `Đã xếp hàng gọi AI sinh Storyboard (${targetPanelCount} khung)...`,
      );
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Gọi AI sinh Storyboard thất bại");
    } finally {
      setCreatingVersion(false);
    }
  }

  async function handleCopyStoryboardPrompt() {
    try {
      const res = await apiClient.getStoryboardPrompt(
        comicId,
        targetPanelCount,
      );
      await navigator.clipboard.writeText(res.prompt);
      toast.success(
        `Đã copy prompt Storyboard (${targetPanelCount} khung) vào clipboard.`,
        "Dán vào ChatGPT / Gemini Web, sau đó copy JSON trả về bấm Nhập JSON.",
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

  async function handleImportStoryboardJson() {
    if (!jsonDraft.trim()) {
      toast.warning("Hãy dán JSON Storyboard từ ChatGPT / Gemini Web trước.");
      return;
    }

    const shouldCreateNew = !activeVersion || importAsNewVersion;
    if (
      !shouldCreateNew &&
      hasGeneratedImages &&
      !window.confirm(
        "Version hiện tại đã có ảnh vẽ sẵn. Ghi đè Storyboard sẽ bỏ liên kết ảnh cũ trong DB. Bạn có muốn tiếp tục?",
      )
    ) {
      return;
    }

    setImportingJson(true);
    try {
      const cleaned = jsonDraft
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const rawParsed = JSON.parse(cleaned) as unknown;
      const payload = Array.isArray(rawParsed)
        ? { layoutType: "CAROUSEL", panels: rawParsed }
        : rawParsed;

      if (shouldCreateNew) {
        await apiClient.importStoryboardVersion(comicId, payload);
        toast.success("Đã nhập JSON & tạo phiên bản Storyboard mới.");
      } else if (activeVersion) {
        await apiClient.updateVersionPanels(
          comicId,
          activeVersion.id,
          payload as Parameters<typeof apiClient.updateVersionPanels>[2],
        );
        toast.success(
          `Đã cập nhật Storyboard v${activeVersion.versionNumber} từ JSON.`,
        );
      }

      setJsonDraft("");
      setShowJsonImport(false);
      penguReact("STORYBOARD_READY");
      await refreshComic();
    } catch (error) {
      if (error instanceof SyntaxError) {
        toast.error(
          "JSON không hợp lệ",
          "Kiểm tra lại định dạng JSON (chỉ dán khối {...} hoặc [...] do AI trả về).",
        );
      } else {
        toast.fromError(error, "Nhập JSON Storyboard thất bại");
      }
    } finally {
      setImportingJson(false);
    }
  }

  const jsonImportBox = showJsonImport ? (
    <section className="sc-panel mb-5 grid gap-3 p-4 sm:p-5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <EyebrowLabel index="JSON">NHẬP STORYBOARD TỪ CHATGPT / GEMINI</EyebrowLabel>
          <p className="mt-1 text-xs text-ink-secondary">
            Dán nguyên khối JSON (có chứa mảng <code>panels</code>) mà ChatGPT
            hoặc Gemini Web trả về từ prompt đã copy.
          </p>
        </div>
        <StudioButton
          variant="secondary"
          size="sm"
          onClick={() => void handlePasteClipboardJson()}
        >
          Dán từ Clipboard
        </StudioButton>
      </div>

      <textarea
        rows={8}
        value={jsonDraft}
        onChange={(e) => setJsonDraft(e.target.value)}
        placeholder={'{\n  "layoutType": "CAROUSEL",\n  "panels": [ ... ]\n}'}
        className="w-full font-mono text-xs"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        {activeVersion ? (
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
            <input
              type="checkbox"
              checked={importAsNewVersion}
              onChange={(e) => setImportAsNewVersion(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>
              Tạo thành Version mới (khuyên dùng để giữ nguyên v
              {activeVersion.versionNumber})
            </span>
          </label>
        ) : (
          <span className="font-mono text-xs text-ink-secondary">
            Sẽ tạo thành phiên bản v1
          </span>
        )}

        <div className="flex flex-wrap gap-2">
          <StudioButton
            variant="secondary"
            disabled={importingJson}
            onClick={() => setShowJsonImport(false)}
          >
            Đóng
          </StudioButton>
          <StudioButton
            disabled={importingJson || !jsonDraft.trim()}
            onClick={() => void handleImportStoryboardJson()}
          >
            {importingJson
              ? "Đang nhập..."
              : activeVersion && !importAsNewVersion
                ? `Ghi đè v${activeVersion.versionNumber}`
                : "Nhập JSON & Tạo Storyboard"}
          </StudioButton>
        </div>
      </div>
    </section>
  ) : null;

  if (!activeVersion) {
    const isGenerating =
      comic?.status === "QUEUED" || comic?.status === "GENERATING";

    return (
      <div className="grid gap-5">
        <div className="sc-panel p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <EyebrowLabel index="01">CHỌN CÁCH TẠO STORYBOARD</EyebrowLabel>
            <span
              className={`border px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.1em] ${
                isSymbolicMode
                  ? "border-vermilion/50 text-vermilion"
                  : "border-hairline text-ink-secondary"
              }`}
            >
              {isSymbolicMode
                ? "CHẾ ĐỘ: DOODLE BIỂU TƯỢNG"
                : "CHẾ ĐỘ: KHÓA NHÂN VẬT"}
            </span>
          </div>
          <h2 className="mt-2">
            {isGenerating
              ? "AI đang chia Storyboard thành từng khung tranh..."
              : "Chưa có phiên bản Storyboard nào"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-ink-secondary">
            {isGenerating
              ? "Hệ thống đang chạy ngầm trên hàng đợi, trang sẽ tự cập nhật sau vài giây."
              : "Bạn có thể copy prompt dán sang ChatGPT / Gemini Web (miễn phí, không tốn quota API) rồi nhập JSON ngược lại, hoặc bấm gọi AI API tự động."}
          </p>

          <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-hairline pt-5">
            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>Số khung tranh</span>
              <input
                type="number"
                min={4}
                max={20}
                value={targetPanelCount}
                onChange={(e) =>
                  setTargetPanelCount(
                    Math.max(4, Math.min(20, Number(e.target.value) || 10)),
                  )
                }
                className="min-h-11 w-24 border border-hairline bg-canvas px-3 font-mono text-sm text-ink"
              />
            </label>

            <StudioButton
              variant="secondary"
              disabled={isGenerating}
              onClick={() => void handleCopyStoryboardPrompt()}
            >
              1. Copy Prompt Storyboard
            </StudioButton>

            <StudioButton
              variant="primary"
              disabled={isGenerating}
              onClick={() => setShowJsonImport((v) => !v)}
            >
              {showJsonImport ? "Ẩn ô nhập JSON" : "2. Nhập JSON Storyboard"}
            </StudioButton>

            <StudioButton
              variant="secondary"
              disabled={creatingVersion || isGenerating}
              onClick={() => void handleCreateNewVersion()}
            >
              {creatingVersion || isGenerating
                ? "AI đang sinh..."
                : "Hoặc: Gọi AI API tự động"}
            </StudioButton>
          </div>
        </div>

        {jsonImportBox}
      </div>
    );
  }

  return (
    <div>
      {/* Toolbar matching prototype Comics.tsx line 89 */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="mr-4 flex grow flex-wrap items-center gap-3">
          <h2>Kịch bản khung</h2>
          <span
            className={`border px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.1em] ${
              isSymbolicMode
                ? "border-vermilion/50 text-vermilion"
                : "border-hairline text-ink-secondary"
            }`}
          >
            {isSymbolicMode
              ? "CHẾ ĐỘ: DOODLE BIỂU TƯỢNG"
              : "CHẾ ĐỘ: KHÓA NHÂN VẬT"}
          </span>
          {isDirty && (
            <span className="border border-[var(--status-warn)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--status-warn)]">
              CHƯA LƯU ({drafts.length} KHUNG)
            </span>
          )}
        </div>
        <StudioButton
          variant="secondary"
          onClick={() => void handleCopyStoryboardPrompt()}
        >
          Copy Prompt
        </StudioButton>
        <StudioButton
          variant="secondary"
          onClick={() => setShowJsonImport((v) => !v)}
        >
          {showJsonImport ? "Đóng nhập JSON" : "Nhập JSON"}
        </StudioButton>
        <StudioButton
          variant="secondary"
          disabled={creatingVersion}
          onClick={() => void handleCreateNewVersion()}
        >
          {creatingVersion ? "Đang gọi AI..." : "+ Gọi AI Version mới"}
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

      {jsonImportBox}

      {hasGeneratedImages && (
        <div className="mb-4 border border-hairline bg-surface px-4 py-3 text-ink-secondary">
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
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <strong className="font-mono text-ink">
                    #{String(panel.panelNumber).padStart(2, "0")}
                  </strong>
                  <select
                    aria-label={
                      isSymbolicMode
                        ? `Bố cục chữ khung ${panel.panelNumber}`
                        : `Góc máy khung ${panel.panelNumber}`
                    }
                    value={
                      isSymbolicMode
                        ? SYMBOLIC_PLACEMENTS.has(panel.cameraAngle)
                          ? panel.cameraAngle
                          : "TEXT_TOP"
                        : panel.cameraAngle
                    }
                    onChange={(e) =>
                      updateDraft(idx, "cameraAngle", e.target.value)
                    }
                  >
                    {isSymbolicMode ? (
                      <>
                        <option value="TEXT_TOP">
                          TEXT_TOP (Chữ ở trên · Hình bên dưới)
                        </option>
                        <option value="TEXT_CENTER">
                          TEXT_CENTER (Chữ chính giữa · Hình tối giản ở đáy)
                        </option>
                        <option value="TEXT_BOTTOM">
                          TEXT_BOTTOM (Hình ở trên · Chữ chốt bên dưới)
                        </option>
                      </>
                    ) : (
                      <>
                        <option value="WIDE_SHOT">WIDE_SHOT (Toàn cảnh)</option>
                        <option value="MEDIUM_SHOT">
                          MEDIUM_SHOT (Trung cảnh)
                        </option>
                        <option value="CLOSE_UP">CLOSE_UP (Cận mặt)</option>
                        <option value="OVER_SHOULDER">
                          OVER_SHOULDER (Qua vai)
                        </option>
                        <option value="TOP_DOWN">
                          TOP_DOWN (Từ trên xuống)
                        </option>
                      </>
                    )}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveDraft(idx, -1)}
                    title="Đẩy khung này lên trên"
                    className="min-h-9 border border-hairline px-2.5 text-ink-secondary transition hover:border-vermilion hover:text-ink disabled:opacity-40"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={idx === drafts.length - 1}
                    onClick={() => moveDraft(idx, 1)}
                    title="Đẩy khung này xuống dưới"
                    className="min-h-9 border border-hairline px-2.5 text-ink-secondary transition hover:border-vermilion hover:text-ink disabled:opacity-40"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => insertDraftAfter(idx)}
                    title="Chèn thêm 1 khung mới ngay bên dưới"
                    className="min-h-9 border border-hairline px-2.5 text-ink-secondary transition hover:border-vermilion hover:text-ink"
                  >
                    + Chèn khung
                  </button>
                  <button
                    type="button"
                    disabled={drafts.length <= 4}
                    onClick={() => removeDraftAt(idx)}
                    title="Xóa khung này"
                    className="min-h-9 border border-hairline px-2.5 text-ink-secondary transition hover:border-[var(--status-danger)] hover:text-[var(--status-danger)] disabled:opacity-40"
                  >
                    Xóa
                  </button>
                </div>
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
