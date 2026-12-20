import type {
  CharacterDraftDto,
  EmotionalBeatDto,
} from "@/shared/types/story";

export type {
  CharacterDraftDto,
  EmotionalBeatDto,
  LlmTelemetryDto,
  StoryAdaptationMetadataDto,
  StoryDiscoveryMetadataDto,
  StoryResponseDto,
  StoryScoreResultDto,
  StoryStatus,
} from "@/shared/types/story";

export interface CreateStoryDto {
  title: string;
  originalText: string;
  sourceUrl?: string;
  sourceTitle?: string;
  summary?: string;
  coreConflict?: string;
  ending?: string;
  language?: string;
}

export interface AdaptStoryRequestDto {
  provider?: "auto" | "gemini" | "openai" | "fallback";
  tone?: string;
  targetPanelCount?: number;
  direction?: string;
}

export interface UpdateStoryAdaptationDto {
  summary: string;
  openingHook: string;
  coreConflict: string;
  ending: string;
  tone?: string;
  targetDirection?: string;
  recommendedPanelCount?: number;
  emotionalBeats: EmotionalBeatDto[];
  characters: CharacterDraftDto[];
}
