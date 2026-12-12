import type {
  ArtStyleResponseDto,
  ComicLibraryResponseDto,
  ComicLibraryStageDto,
  ComicStatus,
  ComicResponseDto,
  CreateComicDto,
  CreateComicResponseDto,
  DialogueLineDto,
  UpdateStoryboardPanelsDto,
  WorkflowResponseDto,
} from "@/types/api";
import { API_BASE_URL, request } from "./client";

export interface PanelAssetDetail {
  id: string;
  type: string;
  storageKey: string;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
  isSelected: boolean;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface PanelGenerationJobDetail {
  id: string;
  provider: string;
  modelName: string;
  status: string;
  attemptNumber: number;
  estimatedCost?: string | number | null;
  actualCost?: string | number | null;
}

export interface ComicPanelDetail {
  id: string;
  panelNumber: number;
  sceneDescription?: string | null;
  actionDescription?: string | null;
  expressionDescription?: string | null;
  cameraAngle?: string | null;
  background?: string | null;
  narration?: string | null;
  dialogue?: DialogueLineDto[];
  imagePrompt?: string | null;
  status: string;
  assets?: PanelAssetDetail[];
  generationJobs?: PanelGenerationJobDetail[];
  characters?: Array<{
    characterId: string;
    action?: string | null;
    expression?: string | null;
    character: {
      id: string;
      name: string;
    };
  }>;
}

export interface ComicVersionDetail {
  id: string;
  versionNumber: number;
  totalPanels: number;
  layoutType: string;
  panels: ComicPanelDetail[];
}

export interface CharacterReferenceDetail {
  id: string;
  storageKey: string;
  referenceType?: string;
  isPrimary?: boolean;
}

export interface ComicDetailResponse extends Omit<
  ComicResponseDto,
  "versions"
> {
  story?: {
    id: string;
    title: string;
    characters?: Array<{
      id: string;
      name: string;
      description?: string | null;
      references?: CharacterReferenceDetail[];
    }>;
  };
  versions?: ComicVersionDetail[];
}

export const comicsApi = {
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

  getComics: () => request<ComicResponseDto[]>("/comics"),

  getComicLibrary: (params: {
    page: number;
    pageSize: number;
    q?: string;
    status?: ComicStatus;
    stage?: ComicLibraryStageDto;
    artStyleId?: string;
    createdFrom?: string;
    createdTo?: string;
    sort?: "updatedAt_desc" | "createdAt_desc" | "createdAt_asc" | "title_asc";
  }) => {
    const query = new URLSearchParams({
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    if (params.q) query.set("q", params.q);
    if (params.status) query.set("status", params.status);
    if (params.stage) query.set("stage", params.stage);
    if (params.artStyleId) query.set("artStyleId", params.artStyleId);
    if (params.createdFrom) query.set("createdFrom", params.createdFrom);
    if (params.createdTo) query.set("createdTo", params.createdTo);
    if (params.sort) query.set("sort", params.sort);
    return request<ComicLibraryResponseDto>(`/comics/library?${query}`);
  },

  getComicById: (id: string) => request<ComicDetailResponse>(`/comics/${id}`),

  createComic: (payload: CreateComicDto) =>
    request<CreateComicResponseDto>("/comics", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createComicVersion: (
    comicId: string,
    payload: { targetPanelCount?: number; provider?: string },
  ) =>
    request<CreateComicResponseDto>(`/comics/${comicId}/versions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getStoryboardPrompt: (comicId: string, targetPanelCount = 12) =>
    request<{ comicId: string; prompt: string }>(
      `/comics/${comicId}/storyboard-prompt?targetPanelCount=${targetPanelCount}`,
    ),

  importStoryboardVersion: (comicId: string, payload: unknown) =>
    request<ComicDetailResponse>(`/comics/${comicId}/versions/import`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateVersionPanels: (
    comicId: string,
    versionId: string,
    payload: UpdateStoryboardPanelsDto,
  ) =>
    request<ComicDetailResponse>(
      `/comics/${comicId}/versions/${versionId}/panels`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    ),

  updateSinglePanel: (
    comicId: string,
    versionId: string,
    panelId: string,
    payload: { narration?: string | null; sceneDescription?: string },
  ) =>
    request<ComicPanelDetail>(
      `/comics/${comicId}/versions/${versionId}/panels/${panelId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    ),

  approveStoryboardVersion: (comicId: string, versionId: string) =>
    request<ComicDetailResponse>(
      `/comics/${comicId}/versions/${versionId}/approve`,
      {
        method: "POST",
      },
    ),

  approveComic: (comicId: string) =>
    request<ComicDetailResponse>(`/comics/${comicId}/approve`, {
      method: "POST",
    }),

  updateComicArtStyle: (comicId: string, artStyleId: string) =>
    request<ComicDetailResponse>(`/comics/${comicId}/art-style`, {
      method: "PATCH",
      body: JSON.stringify({ artStyleId }),
    }),

  deleteComicVersion: (comicId: string, versionId: string) =>
    request<ComicDetailResponse>(`/comics/${comicId}/versions/${versionId}`, {
      method: "DELETE",
    }),

  getWorkflow: (id: string) => request<WorkflowResponseDto>(`/workflows/${id}`),
};
