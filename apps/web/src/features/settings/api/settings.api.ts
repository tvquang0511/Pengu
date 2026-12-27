import type {
  HealthDetailsResponseDto,
  MaintenanceQueuesResponseDto,
} from "@/shared/types/system";
import { request } from "@/shared/api/client";

export interface AiCredentialDto {
  id: string;
  ownerId: string;
  label: string;
  category: "LLM" | "IMAGE" | string;
  provider: string;
  maskedKey: string;
  baseUrl: string | null;
  model: string | null;
  extraConfig: Record<string, unknown>;
  isEnabled: boolean;
  isDefault: boolean;
  lastTestedAt: string | null;
  lastTestStatus: string | null;
  lastTestError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiUsageSummaryDto {
  windowStartIso: string;
  resetHourUtc: number;
  dailyBudgetUsd: number;
  todaySpentUsd: number;
  remainingBudgetUsd: number;
  percentBudgetUsed: number;
  dailyMaxImages: number;
  todayImages: number;
  todayTokens: number;
  todayCalls: number;
  maxCallsPerRun: number;
  monthSpentUsd: number;
  isWarning: boolean;
  isBlocked: boolean;
  byProvider: Array<{
    provider: string;
    category: string;
    calls: number;
    tokens: number;
    images: number;
    usd: number;
  }>;
  recentLogs: Array<{
    id: string;
    category: string;
    provider: string;
    model: string;
    operation: string;
    inputTokens: number;
    outputTokens: number;
    imageCount: number;
    estimatedUsd: number;
    durationMs: number;
    status: string;
    errorMessage: string | null;
    createdAt: string;
  }>;
}

export interface BrandKitDto {
  id: string;
  ownerId: string;
  name: string;
  tagline: string | null;
  toneOfVoice: string;
  targetAudience: string | null;
  defaultDirection: string;
  defaultArtStyleId: string | null;
  defaultArtStyleName: string | null;
  defaultPanelCount: number;
  watermarkText: string | null;
  hashtagBank: string[];
  defaultFacebookAccountId: string | null;
  defaultFacebookAccountName: string | null;
  defaultInstagramAccountId: string | null;
  defaultInstagramAccountName: string | null;
  postingNotes: string | null;
  isDefault: boolean;
  isVirtual?: boolean;
  createdAt: string;
  updatedAt: string;
}

export const settingsApi = {
  getAiUsageSummary: () => request<AiUsageSummaryDto>("/ai/usage/summary"),

  getBrandKits: () => request<BrandKitDto[]>("/brand-kits"),

  getDefaultBrandKit: () => request<BrandKitDto>("/brand-kits/default"),

  createBrandKit: (payload: Record<string, unknown>) =>
    request<BrandKitDto>("/brand-kits", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateBrandKit: (id: string, payload: Record<string, unknown>) =>
    request<BrandKitDto>(`/brand-kits/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteBrandKit: (id: string) =>
    request<{ deletedId: string }>(`/brand-kits/${id}`, {
      method: "DELETE",
    }),

  generateComicCaption: (
    comicId: string,
    payload: {
      platform: "FACEBOOK" | "INSTAGRAM" | "TIKTOK";
      versionId?: string;
      brandKitId?: string;
      customNote?: string;
    },
  ) =>
    request<{
      platform: "FACEBOOK" | "INSTAGRAM" | "TIKTOK";
      brandKitName: string;
      provider: string;
      hook: string;
      body: string;
      cta: string;
      hashtags: string[];
      fullCaption: string;
    }>(`/comics/${comicId}/captions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getComicCaptionPrompt: (
    comicId: string,
    params: {
      platform: "FACEBOOK" | "INSTAGRAM" | "TIKTOK";
      versionId?: string;
      brandKitId?: string;
    },
  ) => {
    const qs = new URLSearchParams({ platform: params.platform });
    if (params.versionId) qs.set("versionId", params.versionId);
    if (params.brandKitId) qs.set("brandKitId", params.brandKitId);
    return request<{
      comicId: string;
      platform: string;
      brandKitName: string;
      prompt: string;
    }>(`/comics/${comicId}/caption-prompt?${qs.toString()}`);
  },

  getAiCredentials: () =>
    request<{
      credentials: AiCredentialDto[];
      llmStatus: {
        activeProvider?: string;
        activeKeySource?: "BYOK" | "SYSTEM_ENV";
        activeCredentialLabel?: string | null;
        defaultPriority: string[];
        models?: { openai?: string; gemini?: string };
        openaiBaseUrl?: string;
        configured: { gemini: boolean; openai: boolean; fallback: boolean };
      };
    }>("/ai/credentials"),

  createAiCredential: (payload: {
    label: string;
    category: "LLM" | "IMAGE";
    provider: string;
    apiKey: string;
    baseUrl?: string;
    model?: string;
    extraConfig?: Record<string, unknown>;
    isDefault?: boolean;
  }) =>
    request<AiCredentialDto>("/ai/credentials", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateAiCredential: (
    id: string,
    payload: Partial<{
      label: string;
      apiKey: string;
      baseUrl: string;
      model: string;
      extraConfig: Record<string, unknown>;
      isEnabled: boolean;
      isDefault: boolean;
    }>,
  ) =>
    request<AiCredentialDto>(`/ai/credentials/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteAiCredential: (id: string) =>
    request<{ deletedId: string }>(`/ai/credentials/${id}`, {
      method: "DELETE",
    }),

  testAiCredential: (id: string) =>
    request<{
      id: string;
      ok: boolean;
      status: "OK" | "FAILED";
      latencyMs: number;
      detail: string | null;
    }>(`/ai/credentials/${id}/test`, {
      method: "POST",
    }),

  getHealth: () =>
    request<{
      status: string;
      service: string;
      database: string;
      timestamp: string;
    }>("/health"),

  getHealthDetails: () =>
    request<HealthDetailsResponseDto>("/health/details"),

  getMaintenanceQueues: () =>
    request<MaintenanceQueuesResponseDto>("/maintenance/queues"),

  retryFailedQueueJobs: (queueName: string) =>
    request<{ queue: string; retriedCount: number }>(
      `/maintenance/queues/${queueName}/retry-failed`,
      { method: "POST" },
    ),

  cleanupUnusedStorageAssets: (includeOldPanelImages = false) =>
    request<{
      deletedFiles: number;
      freedBytes: number;
      freedMb: number;
      storageDriver: string;
    }>(
      `/maintenance/storage/cleanup${includeOldPanelImages ? "?includeOldPanelImages=true" : ""}`,
      { method: "POST" },
    ),
};
