"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useComicWorkspace } from "@/components/comics/ComicWorkspaceContext";
import { PanelUploadControls } from "@/components/studio/PanelUploadControls";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient, type ComicPanelDetail } from "@/lib/api";

export default function ComicArtworkPage() {
  const { comicId, comic, activeVersion, refreshComic } = useComicWorkspace();
  const toast = useToast();

  const [provider, setProvider] = useState("auto");
  const [generatingAll, setGeneratingAll] = useState(false);
  const [showCharacters, setShowCharacters] = useState(false);
  const [filterMode, setFilterMode] = useState<"ALL" | "ISSUES">("ALL");
  const [regenPanelId, setRegenPanelId] = useState<string | null>(null);
  const [promptOverrides, setPromptOverrides] = useState<Record<string, string>>(
    {},
  );
  const [editingPromptPanelId, setEditingPromptPanelId] = useState<
    string | null
  >(null);

  const panels = useMemo(() => activeVersion?.panels ?? [], [activeVersion]);

  const filteredPanels = useMemo(() => {
    if (filterMode === "ALL") return panels;
    return panels.filter((p) => {
      const panelAssets = (p.assets ?? []).filter(
        (a) => a.type === "PANEL_IMAGE",
      );
      const selected =
        panelAssets.find((a) => a.isSelected) ?? panelAssets[0];
      const prov = (selected?.metadata?.provider as string | undefined) ?? "";
      return (
        !selected ||
        p.status === "FAILED" ||
        prov === "fallback"
      );
    });
  }, [panels, filterMode]);

  async function handleGenerateAll() {
    if (!activeVersion) return;
    setGeneratingAll(true);
    try {
      const res = await apiClient.generateVersionImages(
        comicId,
        activeVersion.id,
        provider,
      );
      toast.info(
        `Đã xếp hàng vẽ ${res.queuedPanels} khung tranh (${provider}). Hệ thống sẽ tự cập nhật ảnh khi vẽ xong...`,
      );
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Không thể xếp hàng vẽ ảnh");
    } finally {
      setGeneratingAll(false);
    }
  }

  async function handleRegeneratePanel(panel: ComicPanelDetail) {
    setRegenPanelId(panel.id);
    try {
      const customPrompt = promptOverrides[panel.id]?.trim();
      await apiClient.regeneratePanel(panel.id, {
        provider,
        promptOverride: customPrompt || undefined,
      });
      toast.info(`Đã xếp hàng vẽ lại Khung #${panel.panelNumber}...`);
      setEditingPromptPanelId(null);
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Vẽ lại panel thất bại");
    } finally {
      setRegenPanelId(null);
    }
  }

  async function handleSelectAsset(panelId: string, assetId: string) {
    try {
      await apiClient.selectPanelAsset(panelId, assetId);
      toast.success("Đã đổi ảnh đang chọn cho khung tranh!");
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Đổi ảnh thất bại");
    }
  }

  async function handleGenerateCharacterSheet(characterId: string) {
    try {
      await apiClient.generateCharacterSheet(characterId, provider);
      toast.info("Đã xếp hàng vẽ Character Reference Sheet...");
      await refreshComic();
    } catch (error) {
      toast.fromError(error, "Không thể vẽ Character Sheet");
    }
  }

  if (!activeVersion) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
        Chưa có Storyboard version nào để vẽ tranh.
      </div>
    );
  }

  const characters = comic?.story?.characters ?? [];

  return (
    <div className="space-y-5">
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="auto">Provider: Tự động (Cloudflare → Gemini → Fallback)</option>
            <option value="cloudflare">Cloudflare Flux-1-Schnell (0đ)</option>
            <option value="gemini">Google Gemini / Imagen</option>
            <option value="openai">OpenAI Image</option>
            <option value="fallback">Local Doodle SVG (0đ, tức thì)</option>
          </select>

          <button
            type="button"
            disabled={generatingAll}
            onClick={handleGenerateAll}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {generatingAll ? "Đang xếp hàng..." : `Vẽ toàn bộ ${panels.length} ảnh`}
          </button>

          {characters.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCharacters((v) => !v)}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700"
            >
              {showCharacters ? "Ẩn" : "Hiện"} Nhân vật ({characters.length})
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-zinc-200 p-0.5 text-xs dark:border-zinc-700">
            <button
              type="button"
              onClick={() => setFilterMode("ALL")}
              className={`rounded-md px-2.5 py-1 font-medium ${
                filterMode === "ALL"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              Tất cả ({panels.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("ISSUES")}
              className={`rounded-md px-2.5 py-1 font-medium ${
                filterMode === "ISSUES"
                  ? "bg-amber-600 text-white"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              Cần sửa / Fallback
            </button>
          </div>

          <Link
            href={`/comics/${comicId}/render`}
            className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Sang bước Render →
          </Link>
        </div>
      </div>

      {/* Collapsible Character Sheets */}
      {showCharacters && characters.length > 0 && (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">
            Bảng tham chiếu nhân vật (Character Sheets)
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {characters.map((ch) => {
              const primaryRef = ch.references?.[0];
              return (
                <div
                  key={ch.id}
                  className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800"
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-950">
                    {primaryRef ? (
                      <img
                        src={apiClient.getCharacterReferenceUrl(primaryRef.id)}
                        alt={ch.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-lg text-zinc-400">
                        👤
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold">{ch.name}</div>
                    <div className="truncate text-[11px] text-zinc-500">
                      {ch.description || "Nhân vật"}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleGenerateCharacterSheet(ch.id)}
                      className="mt-1.5 rounded border border-zinc-300 px-2 py-0.5 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700"
                    >
                      Vẽ Sheet
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Panels Artwork Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredPanels.map((panel) => {
          const panelAssets = (panel.assets ?? []).filter(
            (a) => a.type === "PANEL_IMAGE",
          );
          const selectedAsset =
            panelAssets.find((a) => a.isSelected) ?? panelAssets[0];
          const assetProvider =
            (selectedAsset?.metadata?.provider as string | undefined) ?? "";

          return (
            <div
              key={panel.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              {/* Card Header */}
              <div className="flex items-center justify-between border-b border-zinc-100 px-3.5 py-2.5 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
                    {panel.panelNumber}
                  </span>
                  <span className="text-xs font-semibold">
                    Khung #{panel.panelNumber}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {assetProvider && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        assetProvider === "fallback"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {assetProvider}
                    </span>
                  )}
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {panel.status}
                  </span>
                </div>
              </div>

              {/* Image Preview */}
              <div className="relative aspect-square w-full bg-zinc-50 dark:bg-zinc-950">
                {selectedAsset ? (
                  <img
                    src={apiClient.getAssetContentUrl(selectedAsset.id)}
                    alt={`Panel #${panel.panelNumber}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-xs text-zinc-400">
                    {panel.status === "GENERATING" ? (
                      <span className="animate-pulse font-medium text-indigo-600">
                        Đang vẽ khung #{panel.panelNumber}...
                      </span>
                    ) : (
                      <span>Chưa có ảnh thô</span>
                    )}
                  </div>
                )}
              </div>

              {/* Narration & Controls */}
              <div className="flex flex-1 flex-col justify-between p-3.5">
                <p className="line-clamp-2 text-xs text-zinc-700 dark:text-zinc-300">
                  {panel.narration || panel.sceneDescription || "—"}
                </p>

                {/* Asset history switcher if multiple generations exist */}
                {panelAssets.length > 1 && (
                  <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
                    {panelAssets.map((a, idx) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => void handleSelectAsset(panel.id, a.id)}
                        className={`h-10 w-10 shrink-0 overflow-hidden rounded-md border-2 transition ${
                          a.id === selectedAsset?.id
                            ? "border-indigo-600"
                            : "border-transparent opacity-60 hover:opacity-100"
                        }`}
                        title={`Chọn bản vẽ #${panelAssets.length - idx}`}
                      >
                        <img
                          src={apiClient.getAssetContentUrl(a.id)}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick Prompt Override */}
                {editingPromptPanelId === panel.id && (
                  <div className="mt-2.5 space-y-1.5">
                    <textarea
                      rows={3}
                      value={promptOverrides[panel.id] ?? panel.imagePrompt ?? ""}
                      onChange={(e) =>
                        setPromptOverrides((prev) => ({
                          ...prev,
                          [panel.id]: e.target.value,
                        }))
                      }
                      placeholder="Nhập prompt tiếng Anh tùy chỉnh cho riêng tấm này..."
                      className="w-full rounded-lg border border-indigo-300 p-2 text-[11px] outline-none dark:border-indigo-800 dark:bg-zinc-950"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingPromptPanelId(null)}
                        className="rounded px-2 py-1 text-[11px] text-zinc-500 hover:bg-zinc-100"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={regenPanelId === panel.id}
                        onClick={() => void handleRegeneratePanel(panel)}
                        className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                      >
                        Vẽ lại theo prompt này
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 space-y-2 border-t border-zinc-100 pt-2.5 dark:border-zinc-800">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={regenPanelId === panel.id}
                      onClick={() => void handleRegeneratePanel(panel)}
                      className="flex-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      {regenPanelId === panel.id ? "Đang xếp hàng..." : "↻ Vẽ lại"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPromptPanelId((cur) =>
                          cur === panel.id ? null : panel.id,
                        )
                      }
                      className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      Sửa prompt
                    </button>
                  </div>

                  <PanelUploadControls
                    panelId={panel.id}
                    panelNumber={panel.panelNumber}
                    onUploaded={refreshComic}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
