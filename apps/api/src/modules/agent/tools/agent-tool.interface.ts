import { z } from "zod";
import type { AiRouteOverride, AiTaskKey } from "../../ai/ai-execution-context.js";

export const AiOverrideInputSchema = z
  .object({
    credentialId: z.string().uuid().optional(),
    provider: z.string().max(40).optional(),
    model: z.string().max(150).optional(),
    strict: z.boolean().optional(),
  })
  .optional()
  .describe(
    "Tùy chọn ghi đè mềm API/Model cho riêng bước gọi tool này (bỏ trống để dùng mặc định theo Settings/Run).",
  );

export interface AgentRunStateData {
  messages?: Array<{
    role: "user" | "assistant" | "tool";
    content: string;
    toolName?: string;
  }>;
  approvedCheckpoints?: string[];
  captions?: Record<
    string,
    {
      platform: string;
      caption: string;
      hashtags: string[];
      cta?: string;
      provider?: string;
    }
  >;
  asyncPollCount?: number;
  pendingApify?: {
    sourceId: string;
    sourceName: string;
    apifyRunId?: string;
    startedAt: string;
    pollCount: number;
  } | null;
  lastLint?: {
    overallScore: number;
    passed: boolean;
    errorCount: number;
    warningCount: number;
    autoFixRounds: number;
  };
  lastToolSignature?: string;
  consecutiveSameToolCount?: number;
  selectedDirection?: string;
  selectedPanelCount?: number;
  brandKitName?: string;
}

export interface AgentToolContext {
  runId: string;
  ownerId: string;
  stepNumber: number;
  autonomyMode: string;
  artworkStrategy: string;
  brandKitId: string | null;
  storyId: string | null;
  comicId: string | null;
  comicVersionId: string | null;
  routingOverrides: Partial<Record<AiTaskKey, AiRouteOverride>>;
  state: AgentRunStateData;
  updateRunPatch: (patch: {
    storyId?: string;
    comicId?: string;
    comicVersionId?: string;
    currentPhase?: string;
    pendingCheckpoint?: string | null;
    checkpointSummary?: string | null;
    finalSummary?: string | null;
  }) => void;
}

export interface AgentToolResult<T = Record<string, unknown>> {
  ok: boolean;
  summary: string;
  data?: T;
  errorCode?: string;
  retryable?: boolean;
  yieldState?: "WAITING_ASYNC" | "WAITING_APPROVAL" | "COMPLETED";
  checkpoint?: "STORYBOARD" | "ARTWORK_EXTENSION" | "PUBLISH";
  phase?: string;
}

export interface JsonSchemaProperty {
  type: "string" | "number" | "integer" | "boolean" | "array" | "object";
  description?: string;
  enum?: string[];
  items?: JsonSchemaProperty;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
}

export interface AgentToolDefinition<TInput = any> {
  name: string;
  description: string;
  phase: string;
  inputSchema: z.ZodType<TInput>;
  parametersJsonSchema: {
    type: "object";
    properties: Record<string, JsonSchemaProperty>;
    required?: string[];
  };
  execute: (
    input: TInput,
    ctx: AgentToolContext,
  ) => Promise<AgentToolResult>;
}
