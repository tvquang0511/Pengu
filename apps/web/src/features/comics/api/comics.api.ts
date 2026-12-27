import type {
  ComicDetailResponse,
  ComicLibraryResponseDto,
  ComicLibraryStageDto,
  ComicPanelDetail,
  ComicStatus,
  ComicResponseDto,
  CreateComicDto,
  CreateComicResponseDto,
  UpdateStoryboardPanelsDto,
  WorkflowResponseDto,
} from "@/features/comics/types";
import { request } from "@/shared/api/client";

export const comicsApi = {
  getComics: () => request<ComicResponseDto[]>("/comics"),

  getComicLibrary: (params: {
    page: number;
    pageSize: number;
    q?: string;
    status?: ComicStatus;
    stage?: ComicLibraryStageDto;
    artStyleId?: string;
    direction?: string;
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
    if (params.direction) query.set("direction", params.direction);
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

  lintStoryboardVersion: (
    comicId: string,
    versionId: string,
    payload?: { mode?: "rules" | "full" },
  ) =>
    request<any>(`/comics/${comicId}/versions/${versionId}/lint`, {
      method: "POST",
      body: JSON.stringify(payload ?? { mode: "rules" }),
    }),

  autoFixStoryboardVersion: (
    comicId: string,
    versionId: string,
    payload?: { scope?: "auto" | "text_only" | "full" },
  ) =>
    request<{
      previousScore: number;
      newScore: number;
      passed: boolean;
      scopeUsed: "text_only" | "full";
      autoFixCount: number;
      remainingRounds: number;
      fixedPanelNumbers: number[];
      lintReport: any;
    }>(`/comics/${comicId}/versions/${versionId}/auto-fix`, {
      method: "POST",
      body: JSON.stringify(payload ?? { scope: "auto" }),
    }),

  approveComic: (comicId: string) =>
    request<ComicDetailResponse>(`/comics/${comicId}/approve`, {
      method: "POST",
    }),

  updateComicArtStyle: (comicId: string, artStyleId: string) =>
    request<ComicDetailResponse>(`/comics/${comicId}/art-style`, {
      method: "PATCH",
      body: JSON.stringify({ artStyleId }),
    }),

  updateComicDirection: (comicId: string, direction: string) =>
    request<ComicDetailResponse>(`/comics/${comicId}/direction`, {
      method: "PATCH",
      body: JSON.stringify({ direction }),
    }),

  deleteComicVersion: (comicId: string, versionId: string) =>
    request<ComicDetailResponse>(`/comics/${comicId}/versions/${versionId}`, {
      method: "DELETE",
    }),

  getWorkflow: (id: string) => request<WorkflowResponseDto>(`/workflows/${id}`),
};
