import type {
  CollectorSettingsDto,
  DiscoverySourceResponseDto,
  HealthDetailsResponseDto,
  MaintenanceQueuesResponseDto,
  StoryResponseDto,
} from "@/types/api";
import { request } from "./client";

export const discoveryApi = {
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

  getDiscoverySources: () =>
    request<DiscoverySourceResponseDto[]>("/discovery/sources"),

  createDiscoverySource: (payload: {
    name: string;
    type: "RSS" | "URLS";
    config: Record<string, unknown>;
    category?: string;
    language?: string;
    autoScore?: boolean;
    fetchFullArticle?: boolean;
  }) =>
    request<DiscoverySourceResponseDto>("/discovery/sources", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateDiscoverySource: (
    id: string,
    payload: Partial<{
      name: string;
      config: Record<string, unknown>;
      category: string;
      language: string;
      isEnabled: boolean;
      autoScore: boolean;
      fetchFullArticle: boolean;
    }>,
  ) =>
    request<DiscoverySourceResponseDto>(`/discovery/sources/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteDiscoverySource: (id: string) =>
    request<{ deletedId: string }>(`/discovery/sources/${id}`, {
      method: "DELETE",
    }),

  runDiscoverySource: (id: string) =>
    request<{
      sourceId: string;
      sourceName: string;
      collectedCount: number;
      skippedDuplicates: number;
      filteredOutCount: number;
    }>(`/discovery/sources/${id}/run`, {
      method: "POST",
    }),

  runAllDiscoverySources: () =>
    request<{
      sourcesRun: number;
      totalCollected: number;
      totalSkippedDuplicates: number;
      summaries: Array<{
        sourceId: string;
        sourceName: string;
        status: "OK" | "FAILED";
        collectedCount: number;
        skippedDuplicates: number;
        filteredOutCount: number;
        error?: string;
      }>;
    }>("/discovery/sources/run-all", {
      method: "POST",
    }),

  getDiscoveryCandidates: (params?: {
    minScore?: number;
    decision?: string;
    search?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.minScore) query.set("minScore", String(params.minScore));
    if (params?.decision) query.set("decision", params.decision);
    if (params?.search) query.set("search", params.search);
    const qs = query.toString();
    return request<StoryResponseDto[]>(
      `/discovery/candidates${qs ? `?${qs}` : ""}`,
    );
  },

  collectFromRss: (payload: {
    feedUrl: string;
    sourceName?: string;
    limit?: number;
    autoScore?: boolean;
  }) =>
    request<{
      collectedCount: number;
      skippedDuplicates: number;
      items: StoryResponseDto[];
    }>("/discovery/collect/rss", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  collectFromUrls: (payload: {
    urls: string[];
    sourceName?: string;
    autoScore?: boolean;
  }) =>
    request<{
      collectedCount: number;
      skippedDuplicates: number;
      items: StoryResponseDto[];
    }>("/discovery/collect/urls", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  scoreCandidate: (id: string) =>
    request<{ storyId: string; status: string }>(
      `/discovery/candidates/${id}/score`,
      { method: "POST" },
    ),

  decideCandidate: (
    id: string,
    payload: { decision: "APPROVED" | "REJECTED"; autoAdapt?: boolean },
  ) =>
    request<StoryResponseDto>(`/discovery/candidates/${id}/decision`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createManualCandidate: (payload: {
    title: string;
    originalText: string;
    sourceUrl?: string;
    sourceName?: string;
    category?: string;
    autoScore?: boolean;
  }) =>
    request<StoryResponseDto>("/discovery/candidates/manual", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateCandidate: (
    id: string,
    payload: Partial<{
      title: string;
      originalText: string;
      isBookmarked: boolean;
      editorNote: string;
    }>,
  ) =>
    request<StoryResponseDto>(`/discovery/candidates/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteCandidate: (id: string) =>
    request<{ deletedId: string }>(`/discovery/candidates/${id}`, {
      method: "DELETE",
    }),

  reExtractCandidate: (id: string, forceJina = false) =>
    request<StoryResponseDto>(`/discovery/candidates/${id}/re-extract`, {
      method: "POST",
      body: JSON.stringify({ forceJina }),
    }),

  bulkCandidateAction: (payload: {
    ids: string[];
    action: "APPROVE" | "REJECT" | "DELETE" | "RESCORE";
    autoAdapt?: boolean;
  }) =>
    request<{
      action: string;
      processedCount: number;
      skippedLinkedCount?: number;
    }>("/discovery/candidates/bulk", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getCollectorSettings: () =>
    request<CollectorSettingsDto>("/discovery/settings"),

  updateCollectorSettings: (payload: Partial<CollectorSettingsDto>) =>
    request<CollectorSettingsDto>("/discovery/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
