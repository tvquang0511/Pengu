import type {
  LlmTelemetryDto,
  StoryAdaptationResult,
} from "@storycanvas/contracts";

export type LlmProviderName = "gemini" | "openai" | "fallback";

export interface StoryAdaptationPromptInput {
  title: string;
  originalText: string;
  language?: string;
  tone?: string;
  targetPanelCount?: number;
}

export interface LlmAdaptationOutput {
  result: StoryAdaptationResult;
  telemetry: LlmTelemetryDto;
}

export interface LlmProvider {
  readonly name: LlmProviderName;
  isConfigured(): boolean;
  adaptStory(input: StoryAdaptationPromptInput): Promise<LlmAdaptationOutput>;
}
