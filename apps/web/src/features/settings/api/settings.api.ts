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

export const settingsApi = {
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
