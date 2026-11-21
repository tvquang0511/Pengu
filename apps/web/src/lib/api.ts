import type {
  AdaptStoryRequestDto,
  ArtStyleResponseDto,
  ComicResponseDto,
  CreateComicDto,
  CreateComicResponseDto,
  CreateStoryDto,
  StoryResponseDto,
  UpdateStoryAdaptationDto,
  WorkflowResponseDto,
} from "@storycanvas/contracts";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `API Error (${response.status}): ${errorBody || response.statusText}`,
    );
  }

  return response.json() as Promise<T>;
}

export const apiClient = {
  getHealth: () =>
    request<{
      status: string;
      service: string;
      database: string;
      timestamp: string;
    }>("/health"),

  getAiStatus: () =>
    request<{
      defaultPriority: string[];
      configured: {
        gemini: boolean;
        openai: boolean;
        fallback: boolean;
      };
    }>("/stories/ai-status"),

  getArtStyles: () => request<ArtStyleResponseDto[]>("/art-styles"),

  getStories: () => request<StoryResponseDto[]>("/stories"),

  getStoryById: (id: string) => request<StoryResponseDto>(`/stories/${id}`),

  createStory: (payload: CreateStoryDto) =>
    request<StoryResponseDto>("/stories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  adaptStory: (id: string, payload?: Partial<AdaptStoryRequestDto>) =>
    request<{ storyId: string; status: string }>(`/stories/${id}/adapt`, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),

  getAdaptationPrompt: (id: string, targetPanelCount = 12) =>
    request<{ storyId: string; prompt: string }>(
      `/stories/${id}/adaptation-prompt?targetPanelCount=${targetPanelCount}`,
    ),

  updateAdaptation: (id: string, payload: UpdateStoryAdaptationDto) =>
    request<StoryResponseDto>(`/stories/${id}/adaptation`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  approveStory: (id: string) =>
    request<StoryResponseDto>(`/stories/${id}/approve`, {
      method: "POST",
    }),

  getComics: () => request<ComicResponseDto[]>("/comics"),

  getComicById: (id: string) =>
    request<
      ComicResponseDto & {
        versions?: Array<{
          id: string;
          versionNumber: number;
          totalPanels: number;
          layoutType: string;
          panels: Array<{
            id: string;
            panelNumber: number;
            sceneDescription?: string | null;
            actionDescription?: string | null;
            cameraAngle?: string | null;
            narration?: string | null;
            status: string;
          }>;
        }>;
      }
    >(`/comics/${id}`),

  createComic: (payload: CreateComicDto) =>
    request<CreateComicResponseDto>("/comics", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getWorkflow: (id: string) =>
    request<WorkflowResponseDto>(`/workflows/${id}`),
};
