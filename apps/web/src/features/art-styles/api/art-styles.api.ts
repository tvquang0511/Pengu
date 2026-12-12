import type { ArtStyleResponseDto } from "@/features/art-styles/types";
import { API_BASE_URL, request } from "@/shared/api/client";

export const artStylesApi = {
  getArtStyles: () => request<ArtStyleResponseDto[]>("/art-styles"),

  createArtStyle: (payload: {
    name: string;
    slug: string;
    description?: string;
    basePrompt: string;
    negativePrompt?: string;
    colorPalette?: Record<string, unknown>;
    visualRules?: Record<string, unknown>;
    isDefault?: boolean;
  }) =>
    request<ArtStyleResponseDto>("/art-styles", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateArtStyle: (
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      basePrompt: string;
      negativePrompt: string;
      colorPalette: Record<string, unknown>;
      visualRules: Record<string, unknown>;
      isDefault: boolean;
      isActive: boolean;
    }>,
  ) =>
    request<ArtStyleResponseDto>(`/art-styles/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getArtStyleReferenceUrl: (artStyleId: string, cacheBust?: string) =>
    `${API_BASE_URL}/art-styles/${artStyleId}/style-reference/content${cacheBust ? `?v=${encodeURIComponent(cacheBust)}` : ""}`,

  uploadArtStyleReference: (
    artStyleId: string,
    payload: { imageBase64: string; fileName?: string },
  ) =>
    request<{
      artStyleId: string;
      styleReferenceStorageKey: string;
      width: number;
      height: number;
    }>(`/art-styles/${artStyleId}/style-reference`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteArtStyleReference: (artStyleId: string) =>
    request<{ artStyleId: string; removed: boolean }>(
      `/art-styles/${artStyleId}/style-reference`,
      { method: "DELETE" },
    ),
};
