import { AsyncLocalStorage } from "node:async_hooks";

export type AiTaskKey =
  | "AGENT_PLANNER"
  | "STORY_SCORE"
  | "TREND_SYNTHESIS"
  | "STORY_LOCALIZE"
  | "STORY_ADAPT"
  | "STORYBOARD_WRITE"
  | "STORYBOARD_LINT_FIX"
  | "SOCIAL_CAPTION"
  | "PANEL_IMAGE"
  | "CHARACTER_SHEET";

export interface AiRouteOverride {
  credentialId?: string | null;
  provider?: string | null;
  model?: string | null;
  strict?: boolean;
}

export interface ResolvedAiRouteRuntime {
  taskKey: AiTaskKey;
  category: "LLM" | "IMAGE";
  tier:
    | "STEP_OVERRIDE"
    | "RUN_OVERRIDE"
    | "TASK_DEFAULT"
    | "GLOBAL_DEFAULT"
    | "SYSTEM_ENV";
  credentialId?: string;
  credentialLabel?: string;
  provider?: string;
  apiKey?: string;
  baseUrl?: string;
  modelOverride?: string;
  extraConfig?: Record<string, unknown>;
  strict?: boolean;
}

export interface AiExecutionContextData {
  ownerId?: string;
  correlationId?: string;
  comicId?: string;
  operation?: string;
  allowBudgetOverride?: boolean;
  taskKey?: AiTaskKey;
  runRoutingOverrides?: Partial<Record<AiTaskKey, AiRouteOverride>>;
  stepOverride?: AiRouteOverride;
  resolvedRoute?: ResolvedAiRouteRuntime;
}

const storage = new AsyncLocalStorage<AiExecutionContextData>();

export function runWithAiContext<T>(
  ctx: AiExecutionContextData,
  fn: () => T,
): T {
  const parent = storage.getStore() ?? {};
  return storage.run({ ...parent, ...ctx }, fn);
}

export function getAiExecutionContext(): AiExecutionContextData {
  return storage.getStore() ?? {};
}
