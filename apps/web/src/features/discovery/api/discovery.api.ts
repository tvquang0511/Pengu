import type {
  ApifyStatusDto,
  CollectorSettingsDto,
  DiscoveryIntegrationsStatusDto,
  DiscoverySourceResponseDto,
  ViralTrendBriefDto,
} from "@/features/discovery/types";
import type { StoryResponseDto } from "@/shared/types/story";
import { request } from "@/shared/api/client";

export const discoveryApi = {
  getDiscoverySources: () =>
    request<DiscoverySourceResponseDto[]>("/discovery/sources"),

  createDiscoverySource: (payload: {
    name: string;
    type:
      | "RSS"
      | "URLS"
      | "REDDIT"
      | "YOUTUBE_COMMENTS"
      | "YOUTUBE_TRANSCRIPT"
      | "APIFY_FB_CONFESSION"
      | "APIFY_TREND_RADAR"
      | "APIFY_COMPETITOR";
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
      async?: boolean;
      runId?: string;
      datasetId?: string;
      status?: string;
      message?: string;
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

  collectFromReddit: (payload: {
    subreddit: string;
    sort?: "top" | "hot" | "new";
    timeRange?: "day" | "week" | "month" | "year" | "all";
    limit?: number;
    minUpvotes?: number;
    minLength?: number;
    localizeToVi?: boolean;
    autoScore?: boolean;
    category?: string;
    sourceName?: string;
  }) =>
    request<{
      collectedCount: number;
      skippedDuplicates: number;
      filteredOutCount?: number;
      items: StoryResponseDto[];
    }>("/discovery/collect/reddit", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  collectFromYoutubeComments: (payload: {
    videoUrlOrId?: string;
    videoUrls?: string[];
    minLikes?: number;
    minLength?: number;
    maxResults?: number;
    autoScore?: boolean;
    category?: string;
    sourceName?: string;
  }) =>
    request<{
      collectedCount: number;
      skippedDuplicates: number;
      filteredOutCount?: number;
      items: StoryResponseDto[];
    }>("/discovery/collect/youtube-comments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  collectFromYoutubeTranscript: (payload: {
    videoUrlOrId?: string;
    videoUrls?: string[];
    preferredLanguage?: string;
    maxChars?: number;
    autoScore?: boolean;
    category?: string;
    sourceName?: string;
  }) =>
    request<{
      collectedCount: number;
      skippedDuplicates: number;
      filteredOutCount?: number;
      items: StoryResponseDto[];
    }>("/discovery/collect/youtube-transcript", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getDiscoveryIntegrationsStatus: () =>
    request<DiscoveryIntegrationsStatusDto>("/discovery/integrations/status"),

  getSeedMatrix: () =>
    request<{
      characterPairs: Array<{ id: string; label: string; description: string }>;
      adversities: Array<{ id: string; label: string; description: string }>;
      visualAnchors: Array<{ id: string; label: string; description: string }>;
      endingTones: Array<{
        id: string;
        label: string;
        description: string;
        instruction: string;
      }>;
    }>("/discovery/seed-matrix"),

  buildSeedPrompt: (payload: {
    characterPairId?: string;
    adversityId?: string;
    visualAnchorId?: string;
    endingToneId?: string;
    customNote?: string;
  }) =>
    request<{
      seed: {
        seedKey: string;
        characterPair: { id: string; label: string };
        adversity: { id: string; label: string };
        visualAnchor: { id: string; label: string };
        endingTone: { id: string; label: string };
      };
      prompt: string;
    }>("/discovery/seed-prompt", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateFromSeeds: (payload: {
    count?: number;
    characterPairId?: string;
    adversityId?: string;
    visualAnchorId?: string;
    endingToneId?: string;
    customNote?: string;
    autoScore?: boolean;
    provider?: "auto" | "gemini" | "openai" | "fallback";
  }) =>
    request<{
      collectedCount: number;
      skippedDuplicates: number;
      filteredOutCount?: number;
      items: StoryResponseDto[];
    }>("/discovery/generate-from-seeds", {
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

  getCandidateLocalizationPrompt: (id: string) =>
    request<{ storyId: string; sourceLanguage: string; prompt: string }>(
      `/discovery/candidates/${id}/localization-prompt`,
    ),

  localizeCandidate: (
    id: string,
    payload?: {
      provider?: "auto" | "gemini" | "openai" | "fallback";
      confirmRights?: boolean;
      forceRetranslate?: boolean;
    },
  ) =>
    request<StoryResponseDto>(`/discovery/candidates/${id}/localization`, {
      method: "POST",
      body: JSON.stringify({ targetLanguage: "vi", ...(payload ?? {}) }),
    }),

  updateCandidateLocalization: (
    id: string,
    payload: {
      title?: string;
      text?: string;
      culturalNotes?: string;
      activeVersion?: "source" | "translation";
      rightsStatus?: "UNKNOWN" | "AUTHORIZED" | "NOT_ALLOWED";
    },
  ) =>
    request<StoryResponseDto>(`/discovery/candidates/${id}/localization`, {
      method: "PATCH",
      body: JSON.stringify(payload),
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

  getApifyStatus: () => request<ApifyStatusDto>("/discovery/apify/status"),

  syncApifySource: (
    id: string,
    payload?: { datasetId?: string; runId?: string },
  ) =>
    request<{
      sourceId: string;
      runId: string;
      status: string;
      mode?: string;
      collectedCount: number;
      trendsCreated: number;
      skippedDuplicates?: number;
      usageTotalUsd?: number;
      message?: string;
    }>(`/discovery/sources/${id}/sync-apify`, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),

  syncAllPendingApifyRuns: () =>
    request<{
      checkedCount: number;
      syncedCount: number;
      stillRunningCount: number;
      failedCount: number;
      totalCollected: number;
      totalTrendsCreated: number;
      details: Array<{
        sourceId: string;
        sourceName: string;
        status: string;
        collectedCount: number;
        trendsCreated: number;
        message?: string;
      }>;
    }>("/discovery/apify/sync-pending", {
      method: "POST",
    }),

  enrichTrendComments: (
    id: string,
    payload?: { postUrl?: string; maxComments?: number },
  ) =>
    request<{
      trendId: string;
      runId: string;
      actorId: string;
      actorLabel: string;
      tier: string;
      estimatedCostPer1k: string;
      maxTotalChargeUsd: number;
      message: string;
    }>(`/discovery/trends/${id}/enrich-comments`, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),

  getViralTrends: (params?: { platform?: string; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.platform) query.set("platform", params.platform);
    if (params?.status) query.set("status", params.status);
    const qs = query.toString();
    return request<ViralTrendBriefDto[]>(
      `/discovery/trends${qs ? `?${qs}` : ""}`,
    );
  },

  updateViralTrendStatus: (
    id: string,
    status: "NEW" | "USED" | "ARCHIVED",
  ) =>
    request<ViralTrendBriefDto>(`/discovery/trends/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  buildTrendRemixPrompt: (id: string, customNote?: string) =>
    request<{ trendId: string; topicTitle: string; prompt: string }>(
      `/discovery/trends/${id}/remix-prompt`,
      {
        method: "POST",
        body: JSON.stringify({ customNote }),
      },
    ),

  generateStoryFromTrend: (
    id: string,
    payload?: { customNote?: string; autoScore?: boolean },
  ) =>
    request<{
      trendId: string;
      collectedCount: number;
      story: StoryResponseDto | null;
      suggestedHook: string;
    }>(`/discovery/trends/${id}/generate-story`, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),
};
