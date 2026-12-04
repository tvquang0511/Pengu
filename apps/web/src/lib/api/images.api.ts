import { API_BASE_URL, request } from "./client";
import type { PanelAssetDetail } from "./comics.api";

export interface ExtensionJobPayload {
  jobVersion: string;
  apiBaseUrl: string;
  comicId: string;
  comicTitle: string;
  versionId: string;
  versionNumber: number;
  artStyleName: string;
  styleReferenceUrl?: string | null;
  pacing: {
    beforeSubmitDelayMs: [number, number];
    betweenPanelsDelayMs: [number, number];
    generationTimeoutMs: number;
  };
  panels: Array<{
    panelId: string;
    panelNumber: number;
    narration: string;
    turnPrompt: string;
  }>;
}

export interface PublishPackageResponse {
  comicId: string;
  comicVersionId: string;
  versionNumber: number;
  title: string;
  caption: string;
  hashtags: string[];
  totalPages: number;
  publishable: boolean;
  pages: Array<{
    id: string;
    pageNumber: number;
    width?: number | null;
    height?: number | null;
  }>;
}

export const imagesApi = {
  getImagesProviderStatus: () =>
    request<{
      defaultPriority: string[];
      configured: Record<string, boolean>;
    }>("/images/status"),

  getAssetContentUrl: (assetId: string) =>
    `${API_BASE_URL}/assets/${assetId}/content`,

  getCharacterReferenceUrl: (refId: string) =>
    `${API_BASE_URL}/characters/references/${refId}/content`,

  getAssetDownloadUrl: (assetId: string) =>
    `${API_BASE_URL}/assets/${assetId}/download`,

  getVersionExportZipUrl: (comicId: string, versionId: string) =>
    `${API_BASE_URL}/comics/${comicId}/versions/${versionId}/export-zip`,

  generateCharacterSheet: (characterId: string, provider = "auto") =>
    request<{ characterId: string; status: string }>(
      `/characters/${characterId}/reference-sheet`,
      {
        method: "POST",
        body: JSON.stringify({ provider }),
      },
    ),

  generateVersionImages: (
    comicId: string,
    versionId: string,
    provider = "auto",
  ) =>
    request<{
      comicId: string;
      comicVersionId: string;
      queuedPanels: number;
      status: string;
    }>(`/comics/${comicId}/versions/${versionId}/generate-images`, {
      method: "POST",
      body: JSON.stringify({ provider }),
    }),

  regeneratePanel: (
    panelId: string,
    payload?: { promptOverride?: string; provider?: string },
  ) =>
    request<{ panelId: string; status: string }>(
      `/panels/${panelId}/regenerate`,
      {
        method: "POST",
        body: JSON.stringify(payload ?? {}),
      },
    ),

  selectPanelAsset: (panelId: string, assetId: string) =>
    request<{ panelId: string; selectedAssetId: string }>(
      `/panels/${panelId}/select-asset`,
      {
        method: "POST",
        body: JSON.stringify({ assetId }),
      },
    ),

  getVersionBatchPrompt: (comicId: string, versionId: string) =>
    request<{
      comicId: string;
      versionId: string;
      totalPanels: number;
      artStyleName: string;
      masterPrompt: string;
    }>(`/comics/${comicId}/versions/${versionId}/batch-prompt`),

  getVersionExtensionJob: (comicId: string, versionId: string) =>
    request<ExtensionJobPayload>(
      `/comics/${comicId}/versions/${versionId}/extension-job`,
    ),

  getPanelPrompt: (panelId: string) =>
    request<{
      panelId: string;
      panelNumber: number;
      prompt: string;
      negativePrompt: string;
    }>(`/panels/${panelId}/prompt`),

  uploadPanelAsset: (
    panelId: string,
    payload: { imageBase64: string; mimeType?: string; fileName?: string },
  ) =>
    request<{ panelId: string; asset: PanelAssetDetail }>(
      `/panels/${panelId}/upload-asset`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  getPublishPackage: (comicId: string, versionId?: string) => {
    const qs = versionId ? `?versionId=${encodeURIComponent(versionId)}` : "";
    return request<PublishPackageResponse>(
      `/comics/${comicId}/publish-package${qs}`,
    );
  },

  renderComicVersion: (
    comicId: string,
    versionId: string,
    layoutMode?: "CAROUSEL" | "GRID" | "VERTICAL",
  ) =>
    request<{
      comicId: string;
      comicVersionId: string;
      layoutMode: string;
      totalPages: number;
      pages: PanelAssetDetail[];
    }>(`/comics/${comicId}/versions/${versionId}/render`, {
      method: "POST",
      body: JSON.stringify(layoutMode ? { layoutMode } : {}),
    }),
};
