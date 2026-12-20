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

function normalizeBeatStage(raw: unknown): z.infer<typeof EmotionalBeatStageEnum> {
  const s = String(raw ?? "")
    .trim()
    .toUpperCase();
  if (
    s === "HOOK" ||
    s === "SETUP" ||
    s === "ESCALATION" ||
    s === "CLIMAX" ||
    s === "PUNCHLINE"
  ) {
    return s;
  }
  if (s.includes("HOOK") || s.includes("INTRO") || s.includes("OPEN")) {
    return "HOOK";
  }
  if (
    s.includes("SETUP") ||
    s.includes("CONTEXT") ||
    s.includes("BACKGROUND") ||
    s.includes("BUILD")
  ) {
    return "SETUP";
  }
  if (
    s.includes("CLIMAX") ||
    s.includes("PEAK") ||
    s.includes("TURN") ||
    s.includes("CRISIS")
  ) {
    return "CLIMAX";
  }
  if (
    s.includes("PUNCH") ||
    s.includes("END") ||
    s.includes("RESOL") ||
    s.includes("TWIST") ||
    s.includes("OUTRO") ||
    s.includes("CONCLU") ||
    s.includes("MESSAGE") ||
    s.includes("TAKEAWAY")
  ) {
    return "PUNCHLINE";
  }
  return "ESCALATION";
}

export const EmotionalBeatSchema = z.object({
  beatOrder: z.coerce.number().int().min(1).default(1),
  stage: z.preprocess(normalizeBeatStage, EmotionalBeatStageEnum),
  summary: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().min(1),
  ),
});

export type EmotionalBeatDto = z.infer<typeof EmotionalBeatSchema>;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const CharacterDraftSchema = z.object({
  id: z.preprocess(
    (v) => (typeof v === "string" && UUID_REGEX.test(v) ? v : undefined),
    z.string().uuid().optional(),
  ),
  name: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().min(1).max(255),
  ),
  description: z.preprocess(
    (v) => (typeof v === "string" ? v : ""),
    z.string().optional().default(""),
  ),
  appearance: z.preprocess(
    (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}),
    z
      .object({
        gender: z.string().optional().default("unspecified"),
        ageGroup: z.string().optional().default("young adult"),
        hairStyle: z.string().optional().default("simple messy black hair"),
        distinctiveFeatures: z
          .string()
          .optional()
          .default("minimalist dot eyes"),
      })
      .passthrough(),
  ),
  clothing: z.preprocess(
    (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}),
    z
      .object({
        top: z.string().optional().default("simple casual shirt"),
        bottom: z.string().optional().default("simple pants"),
        accessories: z.string().optional().default("none"),
        colors: z.string().optional().default("pastel"),
      })
      .passthrough(),
  ),
  personality: z.preprocess(
    (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}),
    z
      .object({
        traits: z.preprocess(
          (t) => (Array.isArray(t) ? t.map(String) : []),
          z.array(z.string()).default([]),
        ),
        defaultExpression: z.string().optional().default("neutral"),
      })
      .passthrough(),
  ),
});

export type CharacterDraftDto = z.infer<typeof CharacterDraftSchema>;

function preprocessEmotionalBeats(raw: unknown): unknown {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === "object")
    .map((item, idx) => {
      const obj = item as Record<string, unknown>;
      return {
        ...obj,
        beatOrder: obj.beatOrder ?? idx + 1,
        summary: obj.summary ?? obj.description ?? obj.text ?? "",
      };
    })
    .filter((item) => typeof item.summary === "string" && item.summary.trim().length > 0);
}

export const StoryAdaptationResultSchema = z.object({
  summary: z.string().min(1),
  openingHook: z.string().min(1),
  coreConflict: z.string().min(1),
  ending: z.string().min(1),
  tone: z.string().optional().default("slice-of-life"),
  recommendedPanelCount: z.coerce.number().int().min(1).max(30).default(10),
  emotionalBeats: z.preprocess(
    preprocessEmotionalBeats,
    z.array(EmotionalBeatSchema).default([]),
  ),
  characters: z.preprocess(
    (v) => (Array.isArray(v) ? v : []),
    z.array(CharacterDraftSchema).default([]),
  ),
});

export type StoryAdaptationResult = z.infer<typeof StoryAdaptationResultSchema>;

export const AdaptStoryRequestSchema = z.object({
  provider: z
    .enum(["auto", "gemini", "openai", "fallback"])
    .optional()
    .default("auto"),
  tone: z.string().max(100).optional(),
  targetPanelCount: z.coerce.number().int().min(1).max(30).optional().default(12),
  direction: StoryDirectionEnum.optional(),
});

export type AdaptStoryRequestDto = z.infer<typeof AdaptStoryRequestSchema>;

export const UpdateStoryAdaptationSchema = z.object({
  summary: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().min(1),
  ),
  openingHook: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    z.string().min(1),
  ),
  coreConflict: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "Xung đột chính"),
    z.string().min(1),
  ),
  ending: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "Cái kết"),
    z.string().min(1),
  ),
  tone: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined),
    z.string().optional(),
  ),
  targetDirection: StoryDirectionEnum.optional(),
  recommendedPanelCount: z.coerce.number().int().min(1).max(30).optional(),
  emotionalBeats: z.preprocess(
    preprocessEmotionalBeats,
    z.array(EmotionalBeatSchema).default([]),
  ),
  characters: z.preprocess(
    (v) => (Array.isArray(v) ? v : []),
    z.array(CharacterDraftSchema).default([]),
  ),
});

export type UpdateStoryAdaptationDto = z.infer<
  typeof UpdateStoryAdaptationSchema
>;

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
