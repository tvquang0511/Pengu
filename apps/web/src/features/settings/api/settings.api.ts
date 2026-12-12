import type {
  HealthDetailsResponseDto,
  MaintenanceQueuesResponseDto,
} from "@/shared/types/system";
import { request } from "@/shared/api/client";

export const settingsApi = {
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
