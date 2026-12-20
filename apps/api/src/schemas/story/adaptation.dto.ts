import { z } from "zod";
import {
  StoryDirectionEnum,
  type StoryDirectionId,
} from "../../modules/comics/directions/story-direction.types.js";

export const EmotionalBeatStageEnum = z.enum([
  "HOOK",
  "SETUP",
  "ESCALATION",
  "CLIMAX",
  "PUNCHLINE",
]);

export const EmotionalBeatSchema = z.object({
  beatOrder: z.number().int().min(1),
  stage: EmotionalBeatStageEnum,
  summary: z.string().min(1),
});

export type EmotionalBeatDto = z.infer<typeof EmotionalBeatSchema>;

export const CharacterDraftSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(255),
  description: z.string().optional().default(""),
  appearance: z
    .object({
      gender: z.string().optional().default("unspecified"),
      ageGroup: z.string().optional().default("young adult"),
      hairStyle: z.string().optional().default("simple messy black hair"),
      distinctiveFeatures: z.string().optional().default("minimalist dot eyes"),
    })
    .passthrough(),
  clothing: z
    .object({
      top: z.string().optional().default("simple casual shirt"),
      bottom: z.string().optional().default("simple pants"),
      accessories: z.string().optional().default("none"),
      colors: z.string().optional().default("pastel"),
    })
    .passthrough()
    .optional()
    .default({
      top: "simple casual shirt",
      bottom: "simple pants",
      accessories: "none",
      colors: "pastel",
    }),
  personality: z
    .object({
      traits: z.array(z.string()).optional().default([]),
      defaultExpression: z.string().optional().default("neutral"),
    })
    .passthrough()
    .optional()
    .default({
      traits: [],
      defaultExpression: "neutral",
    }),
});

export type CharacterDraftDto = z.infer<typeof CharacterDraftSchema>;

export const StoryAdaptationResultSchema = z.object({
  summary: z.string().min(1),
  openingHook: z.string().min(1),
  coreConflict: z.string().min(1),
  ending: z.string().min(1),
  tone: z.string().optional().default("slice-of-life"),
  recommendedPanelCount: z.number().int().min(1).max(30).default(10),
  emotionalBeats: z.array(EmotionalBeatSchema).min(1),
  characters: z.array(CharacterDraftSchema).default([]),
});

export type StoryAdaptationResult = z.infer<typeof StoryAdaptationResultSchema>;

export const AdaptStoryRequestSchema = z.object({
  provider: z.enum(["auto", "gemini", "openai", "fallback"]).optional().default("auto"),
  tone: z.string().max(100).optional(),
  targetPanelCount: z.number().int().min(1).max(30).optional().default(12),
  direction: StoryDirectionEnum.optional(),
});

export type AdaptStoryRequestDto = z.infer<typeof AdaptStoryRequestSchema>;

export const UpdateStoryAdaptationSchema = z.object({
  summary: z.string().min(1),
  openingHook: z.string().min(1),
  coreConflict: z.string().min(1),
  ending: z.string().min(1),
  tone: z.string().optional(),
  targetDirection: StoryDirectionEnum.optional(),
  recommendedPanelCount: z.number().int().min(1).max(30).optional(),
  emotionalBeats: z.array(EmotionalBeatSchema).min(1),
  characters: z.array(CharacterDraftSchema).default([]),
});

export type UpdateStoryAdaptationDto = z.infer<typeof UpdateStoryAdaptationSchema>;

export interface LlmTelemetryDto {
  provider: string;
  model: string;
  promptVersion: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
}

export interface StoryAdaptationMetadataDto {
  adaptationStatus: "IDLE" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  targetDirection?: StoryDirectionId;
  openingHook?: string;
  tone?: string;
  recommendedPanelCount?: number;
  emotionalBeats?: EmotionalBeatDto[];
  llmTelemetry?: LlmTelemetryDto;
  error?: string;
  updatedAt?: string;
}
