import type {
  AdaptStoryRequestDto,
  CreateStoryDto,
  UpdateStoryAdaptationDto,
} from "@/features/stories/types";
import type { StoryResponseDto } from "@/shared/types/story";
import { request } from "@/shared/api/client";

export const storiesApi = {
  getAiStatus: () =>
    request<{
      defaultPriority: string[];
      configured: {
        gemini: boolean;
        openai: boolean;
        fallback: boolean;
      };
    }>("/stories/ai-status"),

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
};
