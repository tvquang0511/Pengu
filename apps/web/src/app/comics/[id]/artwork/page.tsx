"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useComicWorkspace } from "@/components/comics/ComicWorkspaceContext";
import { useToast } from "@/components/ui/ToastProvider";
import { CharacterSheetsBar } from "@/features/comics/components/CharacterSheetsBar";
import { ExternalAiBridgePanel } from "@/features/comics/components/ExternalAiBridgePanel";
import { PanelArtworkCard } from "@/features/comics/components/PanelArtworkCard";
import { API_IMAGE_PROVIDERS } from "@/features/comics/config/image-providers";
import { apiClient, type ComicPanelDetail } from "@/lib/api";

export default function ComicArtworkPage() {
  const { comicId, comic, activeVersion, refreshComic } = useComicWorkspace();
  const toast = useToast();

  const [provider, setProvider] = useState("auto");
  const [generatingAll, setGeneratingAll] = useState(false);
  const [showCharacters, setShowCharacters] = useState(false);
  const [filterMode, setFilterMode] = useState<"ALL" | "ISSUES">("ALL");
  const [regenPanelId, setRegenPanelId] = useState<string | null>(null);

  const panels = useMemo(() => activeVersion?.panels ?? [], [activeVersion]);

  const filteredPanels = useMemo(() => {
    if (filterMode === "ALL") return panels;
    return panels.filter((p) => {
      const panelAssets = (p.assets ?? []).filter(
        (a) => a.type === "PANEL_IMAGE",
      );
      const selected = panelAssets.find((a) => a.isSelected) ?? panelAssets[0];
      const prov = (selected?.metadata?.provider as string | undefined) ?? "";
      return !selected || p.status === "FAILED" || prov === "fallback";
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

  async function handleRegeneratePanel(
    panel: ComicPanelDetail,
    promptOverride?: string,
  ) {
    setRegenPanelId(panel.id);
    try {
      await apiClient.regeneratePanel(panel.id, {
        provider,
        promptOverride,
      });
      toast.info(`Đã xếp hàng vẽ lại Khung #${panel.panelNumber}...`);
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
      <ExternalAiBridgePanel
        comicId={comicId}
        versionId={activeVersion.id}
        panels={panels}
        onUploaded={refreshComic}
      />

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-950"
          >
            {API_IMAGE_PROVIDERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={generatingAll}
            onClick={() => void handleGenerateAll()}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {generatingAll
              ? "Đang xếp hàng..."
              : `Vẽ toàn bộ ${panels.length} ảnh`}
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

      {showCharacters && (
        <CharacterSheetsBar
          characters={characters}
          onGenerateSheet={handleGenerateCharacterSheet}
        />
      )}

      {/* Panels Artwork Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredPanels.map((panel) => (
          <PanelArtworkCard
            key={panel.id}
            panel={panel}
            regenerating={regenPanelId === panel.id}
            onRegenerate={handleRegeneratePanel}
            onSelectAsset={handleSelectAsset}
            onUploaded={refreshComic}
          />
        ))}
      </div>
    </div>
  );
}
