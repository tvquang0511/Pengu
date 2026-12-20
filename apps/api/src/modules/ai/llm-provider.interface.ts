import type { StoryDirectionId } from "../comics/directions/story-direction.types.js";
import type {
  LlmTelemetryDto,
  StoryAdaptationResult,
  StoryScoreResultDto,
  StoryboardResultDto,
} from "../../schemas/index.js";
import type {
  StoryLocalizationPromptInput,
  StoryLocalizationResultDto,
} from "./prompts/story-localization.prompt.js";
import type {
  StorySeedGenerationResultDto,
  StorySeedPromptInput,
} from "./prompts/story-seed.prompt.js";
import type {
  TrendStoryRemixPromptInput,
  TrendStoryRemixResultDto,
} from "./prompts/trend-story-remix.prompt.js";
import type {
  ViralTrendSynthesisPromptInput,
  ViralTrendSynthesisResultDto,
} from "./prompts/viral-trend-synthesis.prompt.js";

export type { StoryLocalizationPromptInput, StoryLocalizationResultDto };
export type { StorySeedPromptInput, StorySeedGenerationResultDto };
export type { ViralTrendSynthesisPromptInput, ViralTrendSynthesisResultDto };
export type { TrendStoryRemixPromptInput, TrendStoryRemixResultDto };

export type LlmProviderName = "gemini" | "openai" | "fallback";

export interface LlmLocalizationOutput {
  result: StoryLocalizationResultDto;
  telemetry: LlmTelemetryDto;
}

export interface LlmSeedGenerationOutput {
  result: StorySeedGenerationResultDto;
  telemetry: LlmTelemetryDto;
}

export interface LlmViralTrendSynthesisOutput {
  result: ViralTrendSynthesisResultDto;
  telemetry: LlmTelemetryDto;
}

export interface LlmTrendStoryRemixOutput {
  result: TrendStoryRemixResultDto;
  telemetry: LlmTelemetryDto;
}

export interface StoryAdaptationPromptInput {
  title: string;
  originalText: string;
  language?: string;
  tone?: string;
  targetPanelCount?: number;
  direction?: StoryDirectionId;
}

export interface LlmAdaptationOutput {
  result: StoryAdaptationResult;
  telemetry: LlmTelemetryDto;
}

export interface StoryboardPromptInput {
  title: string;
  originalText: string;
  summary?: string | null;
  coreConflict?: string | null;
  ending?: string | null;
  openingHook?: string | null;
  language?: string;
  targetPanelCount: number;
  artStyleName?: string;
  direction?: StoryDirectionId;
  visualMode?: "CHARACTER_COMIC" | "SYMBOLIC_ABSTRACT";
  accentColorName?: string;
  characters: Array<{
    id: string;
    name: string;
    description?: string | null;
  }>;
}

export interface LlmStoryboardOutput {
  result: StoryboardResultDto;
  telemetry: LlmTelemetryDto;
}

export interface StoryScoringPromptInput {
  title: string;
  originalText: string;
  sourceTitle?: string | null;
}

export interface LlmScoringOutput {
  result: StoryScoreResultDto;
  telemetry: LlmTelemetryDto;
}

export interface LlmProvider {
  readonly name: LlmProviderName;
  isConfigured(): boolean;
  adaptStory(input: StoryAdaptationPromptInput): Promise<LlmAdaptationOutput>;
  generateStoryboard(input: StoryboardPromptInput): Promise<LlmStoryboardOutput>;
  scoreStory(input: StoryScoringPromptInput): Promise<LlmScoringOutput>;
  localizeStory(
    input: StoryLocalizationPromptInput,
  ): Promise<LlmLocalizationOutput>;
  generateStoryFromSeed(
    input: StorySeedPromptInput,
  ): Promise<LlmSeedGenerationOutput>;
  synthesizeViralTrends(
    input: ViralTrendSynthesisPromptInput,
  ): Promise<LlmViralTrendSynthesisOutput>;
  remixTrendIntoStory(
    input: TrendStoryRemixPromptInput,
  ): Promise<LlmTrendStoryRemixOutput>;
}
