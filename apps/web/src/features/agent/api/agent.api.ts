import { request } from "@/shared/api/client";

export interface AgentPersonaDto {
  id: string;
  code: string;
  name: string;
  tagline: string;
  recommendedDirection: string;
  defaultPanelCount: number;
  toneSummary: string;
  instructionPreset: string;
}

export interface HumanizedStepPresentation {
  friendlyLabel: string;
  friendlySummary: string;
  creditsUsed: number;
  isUserMessage: boolean;
}

export interface AgentStepDto {
  id: string;
  runId: string;
  stepNumber: number;
  phase: string;
  thought: string | null;
  toolName: string;
  toolInput: Record<string, unknown>;
  toolOutput: Record<string, unknown> | null;
  status: "OK" | "ERROR" | "YIELD" | "BLOCKED" | string;
  durationMs: number;
  provider: string | null;
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  estimatedUsd: number;
  createdAt: string;
  presentation?: HumanizedStepPresentation;
}

export interface AgentProgressStageDto {
  key: string;
  num: string;
  label: string;
  status: "done" | "active" | "pending";
}

export interface AgentRunDto {
  id: string;
  ownerId: string;
  goalType: "FULL_PIPELINE" | "FROM_STORY" | "DISCOVERY_TRIAGE" | string;
  autonomyMode:
    | "COPILOT_CHECKPOINTS"
    | "SEMI_AUTO_PUBLISH_GATE"
    | "FULL_AUTONOMOUS"
    | string;
  artworkStrategy: "API_AUTO" | "PAUSE_FOR_WEB_EXTENSION" | string;
  status:
    | "QUEUED"
    | "RUNNING"
    | "WAITING_ASYNC"
    | "WAITING_APPROVAL"
    | "COMPLETED"
    | "FAILED"
    | "CANCELLED"
    | string;
  currentPhase: string;
  userInstruction: string | null;
  brandKitId: string | null;
  routingOverrides: Record<
    string,
    { credentialId?: string | null; provider?: string | null; model?: string | null }
  >;
  storyId: string | null;
  comicId: string | null;
  comicVersionId: string | null;
  pendingCheckpoint: string | null;
  checkpointSummary: string | null;
  stateJson: {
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
    lastLint?: {
      overallScore: number;
      passed: boolean;
      errorCount: number;
      warningCount: number;
      autoFixRounds: number;
    };
    brandKitName?: string;
    selectedDirection?: string;
  };
  finalSummary: string | null;
  errorMessage: string | null;
  stepCount: number;
  maxSteps: number;
  totalTokens: number;
  estimatedUsd: number;
  creditsUsed?: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  steps?: AgentStepDto[];
  story?: { id: string; title: string; status: string; language: string } | null;
  comic?: {
    id: string;
    title: string;
    direction: string;
    status: string;
  } | null;
}

export interface AgentWorkspacePanelDto {
  id: string;
  panelNumber: number;
  sceneDescription: string;
  narration: string;
  dialogue: Array<{ speaker?: string; text?: string; position?: string }>;
  imagePrompt: string;
  status: string;
  panelImageAssetId: string | null;
  renderedSlideAssetId: string | null;
}

export interface ExtensionPresenceDto {
  online: boolean;
  activeStreams: number;
  lastSeenAt: string | null;
}

export interface AgentWorkspaceDto {
  run: AgentRunDto & { creditsUsed: number; steps: AgentStepDto[] };
  progressStages: AgentProgressStageDto[];
  activeTask?: {
    stage: string;
    label: string;
    startedAt: string;
  } | null;
  failedAtStage?: string | null;
  lastErrorContext?: {
    stage: string;
    message: string;
    provider?: string;
    model?: string;
  } | null;
  plan?: {
    intent: string;
    sourceMode: string;
    targetPanelCount: number;
    direction: string;
  } | null;
  mode?: string;
  extensionPresence?: ExtensionPresenceDto;
  story: {
    id: string;
    title: string;
    summary: string | null;
    language: string;
    status: string;
    openingHook: string | null;
    direction: string | null;
    previewText: string;
  } | null;
  comic: {
    id: string;
    title: string;
    direction: string;
    status: string;
    artStyleName: string | null;
  } | null;
  version: {
    id: string;
    versionNumber: number;
    totalPanels: number;
    lintReport: {
      overallScore: number;
      passed: boolean;
      errorCount: number;
      warningCount: number;
      issues?: Array<{
        panelNumber?: number;
        severity: string;
        code: string;
        message: string;
      }>;
    } | null;
  } | null;
  panels: AgentWorkspacePanelDto[];
  captions: Record<
    string,
    {
      platform: string;
      caption: string;
      hashtags: string[];
      cta?: string;
      provider?: string;
    }
  >;
  socialAccounts: Array<{
    id: string;
    platform: string;
    displayName: string;
  }>;
}

export interface AgentScheduleDto {
  id: string;
  ownerId: string;
  name: string;
  cronExpr: string;
  timezone: string;
  isEnabled: boolean;
  goalType: string;
  autonomyMode: string;
  artworkStrategy: string;
  brandKitId: string | null;
  routingOverrides: Record<string, unknown>;
  userInstruction: string | null;
  lastRunAt: string | null;
  lastRunId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PickerStoryItem {
  id: string;
  title: string;
  language: string;
  decision?: string;
  score?: { overall?: number };
  directionRecommendations?: Array<{
    direction: string;
    recommendedPanelCount?: number;
  }>;
  originalText?: string;
}

export const agentApi = {
  listPersonas: () =>
    request<{ items: AgentPersonaDto[] }>("/agent/personas"),

  listRuns: (status?: string) =>
    request<{ items: AgentRunDto[]; total: number }>(
      `/agent/runs${status && status !== "ALL" ? `?status=${encodeURIComponent(status)}` : ""}`,
    ),

  getRun: (id: string) =>
    request<AgentRunDto>(`/agent/runs/${encodeURIComponent(id)}`),

  getWorkspace: (id: string) =>
    request<AgentWorkspaceDto>(
      `/agent/runs/${encodeURIComponent(id)}/workspace`,
    ),

  startRun: (payload: Record<string, unknown>) =>
    request<AgentRunDto>("/agent/runs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  sendMessage: (id: string, message: string) =>
    request<AgentRunDto>(`/agent/runs/${encodeURIComponent(id)}/message`, {
      method: "POST",
      body: JSON.stringify({ message }),
    }),

  quickEditPanel: (
    runId: string,
    panelId: string,
    payload: {
      narration?: string;
      sceneDescription?: string;
      dialogueText?: string;
    },
  ) =>
    request<unknown>(
      `/agent/runs/${encodeURIComponent(runId)}/panels/${encodeURIComponent(panelId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    ),

  approveCheckpoint: (
    id: string,
    payload: {
      decision: "APPROVE" | "REJECT";
      note?: string;
      scheduledAt?: string;
      accountIds?: string[];
    },
  ) =>
    request<AgentRunDto>(`/agent/runs/${encodeURIComponent(id)}/approve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  resumeRun: (
    id: string,
    note?: string,
    routingOverrides?: Record<
      string,
      { credentialId?: string | null; provider?: string | null; model?: string | null }
    >,
  ) =>
    request<AgentRunDto>(`/agent/runs/${encodeURIComponent(id)}/resume`, {
      method: "POST",
      body: JSON.stringify({ note, routingOverrides }),
    }),

  getExtensionStatus: () =>
    request<ExtensionPresenceDto>("/agent/extension/status"),

  dispatchExtension: (id: string) =>
    request<{
      dispatched: boolean;
      panelCount: number;
      presence: ExtensionPresenceDto;
    }>(`/agent/runs/${encodeURIComponent(id)}/dispatch-extension`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  cancelRun: (id: string) =>
    request<AgentRunDto>(`/agent/runs/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  listSchedules: () =>
    request<{ items: AgentScheduleDto[] }>("/agent/schedules"),

  createSchedule: (payload: Record<string, unknown>) =>
    request<AgentScheduleDto>("/agent/schedules", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateSchedule: (id: string, payload: Record<string, unknown>) =>
    request<AgentScheduleDto>(
      `/agent/schedules/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    ),

  deleteSchedule: (id: string) =>
    request<{ deleted: boolean }>(
      `/agent/schedules/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    ),

  triggerSchedule: (id: string) =>
    request<AgentRunDto>(
      `/agent/schedules/${encodeURIComponent(id)}/trigger`,
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    ),

  listPickableStories: () =>
    request<PickerStoryItem[]>("/discovery/candidates?decision=ALL"),
};
