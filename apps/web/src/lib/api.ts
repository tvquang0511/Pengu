import type {
  AdaptStoryRequestDto,
  ArtStyleResponseDto,
  CollectorSettingsDto,
  ComicResponseDto,
  CreateComicDto,
  CreateComicResponseDto,
  CreateStoryDto,
  DialogueLineDto,
  DiscoverySourceResponseDto,
  HealthDetailsResponseDto,
  MaintenanceQueuesResponseDto,
  StoryResponseDto,
  UpdateStoryAdaptationDto,
  UpdateStoryboardPanelsDto,
  WorkflowResponseDto,
} from "@/types/api";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export class ApiError extends Error {
  readonly statusCode: number;
  readonly errorCode?: string;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(params: {
    statusCode: number;
    message: string;
    errorCode?: string;
    requestId?: string;
    details?: unknown;
  }) {
    super(params.message);
    this.name = "ApiError";
    this.statusCode = params.statusCode;
    this.errorCode = params.errorCode;
    this.requestId = params.requestId;
    this.details = params.details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const rawText = await response.text().catch(() => "");
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    const rawMessage = parsed?.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(", ")
      : typeof rawMessage === "string" && rawMessage.trim().length > 0
        ? rawMessage
        : rawText || response.statusText || "Yêu cầu thất bại";

    throw new ApiError({
      statusCode: response.status,
      message,
      errorCode:
        typeof parsed?.errorCode === "string" ? parsed.errorCode : undefined,
      requestId:
        typeof parsed?.requestId === "string"
          ? parsed.requestId
          : (response.headers.get("x-request-id") ?? undefined),
      details: parsed?.details ?? parsed?.issues,
    });
  }

  return response.json() as Promise<T>;
}

export interface PanelAssetDetail {
  id: string;
  type: string;
  storageKey: string;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
  isSelected: boolean;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface PanelGenerationJobDetail {
  id: string;
  provider: string;
  modelName: string;
  status: string;
  attemptNumber: number;
  estimatedCost?: string | number | null;
  actualCost?: string | number | null;
}

export interface ComicPanelDetail {
  id: string;
  panelNumber: number;
  sceneDescription?: string | null;
  actionDescription?: string | null;
  expressionDescription?: string | null;
  cameraAngle?: string | null;
  background?: string | null;
  narration?: string | null;
  dialogue?: DialogueLineDto[];
  imagePrompt?: string | null;
  status: string;
  assets?: PanelAssetDetail[];
  generationJobs?: PanelGenerationJobDetail[];
  characters?: Array<{
    characterId: string;
    action?: string | null;
    expression?: string | null;
    character: {
      id: string;
      name: string;
    };
  }>;
}

export interface ComicVersionDetail {
  id: string;
  versionNumber: number;
  totalPanels: number;
  layoutType: string;
  panels: ComicPanelDetail[];
}

export interface ComicDetailResponse extends ComicResponseDto {
  story?: {
    id: string;
    title: string;
    characters?: Array<{ id: string; name: string }>;
  };
  versions?: ComicVersionDetail[];
}

export const apiClient = {
  getHealth: () =>
    request<{
      status: string;
      service: string;
      database: string;
      timestamp: string;
    }>("/health"),

  getAiStatus: () =>
    request<{
      defaultPriority: string[];
      configured: {
        gemini: boolean;
        openai: boolean;
        fallback: boolean;
      };
    }>("/stories/ai-status"),

  getArtStyles: () => request<ArtStyleResponseDto[]>("/art-styles"),

  getStories: () => request<StoryResponseDto[]>("/stories"),

  getStoryById: (id: string) => request<StoryResponseDto>(`/stories/${id}`),

  createStory: (payload: CreateStoryDto) =>
    request<StoryResponseDto>("/stories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  adaptStory: (id: string, payload?: Partial<AdaptStoryRequestDto>) =>
    request<{ storyId: string; status: string }>(`/stories/${id}/adapt`, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }),

  getAdaptationPrompt: (id: string, targetPanelCount = 12) =>
    request<{ storyId: string; prompt: string }>(
      `/stories/${id}/adaptation-prompt?targetPanelCount=${targetPanelCount}`,
    ),

  updateAdaptation: (id: string, payload: UpdateStoryAdaptationDto) =>
    request<StoryResponseDto>(`/stories/${id}/adaptation`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  approveStory: (id: string) =>
    request<StoryResponseDto>(`/stories/${id}/approve`, {
      method: "POST",
    }),

  getComics: () => request<ComicResponseDto[]>("/comics"),

  getComicById: (id: string) => request<ComicDetailResponse>(`/comics/${id}`),

  createComic: (payload: CreateComicDto) =>
    request<CreateComicResponseDto>("/comics", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createComicVersion: (
    comicId: string,
    payload: { targetPanelCount?: number; provider?: string },
  ) =>
    request<CreateComicResponseDto>(`/comics/${comicId}/versions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getStoryboardPrompt: (comicId: string, targetPanelCount = 12) =>
    request<{ comicId: string; prompt: string }>(
      `/comics/${comicId}/storyboard-prompt?targetPanelCount=${targetPanelCount}`,
    ),

  updateVersionPanels: (
    comicId: string,
    versionId: string,
    payload: UpdateStoryboardPanelsDto,
  ) =>
    request<ComicDetailResponse>(
      `/comics/${comicId}/versions/${versionId}/panels`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    ),

  approveStoryboardVersion: (comicId: string, versionId: string) =>
    request<ComicDetailResponse>(
      `/comics/${comicId}/versions/${versionId}/approve`,
      {
        method: "POST",
      },
    ),

  getWorkflow: (id: string) =>
    request<WorkflowResponseDto>(`/workflows/${id}`),

  // Discovery Sources (Stage 1 - Managed Content Sources)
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

  // Discovery (Content Intelligence - Sprint 4)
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
      {
        method: "POST",
      },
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

  getHealthDetails: () =>
    request<HealthDetailsResponseDto>("/health/details"),

  getMaintenanceQueues: () =>
    request<MaintenanceQueuesResponseDto>("/maintenance/queues"),

  retryFailedQueueJobs: (queueName: string) =>
    request<{ queue: string; retriedCount: number }>(
      `/maintenance/queues/${queueName}/retry-failed`,
      { method: "POST" },
    ),

  // Images & Assets (Sprint 5)
  getAssetContentUrl: (assetId: string) =>
    `${API_BASE_URL}/assets/${assetId}/content`,

  getCharacterReferenceUrl: (refId: string) =>
    `${API_BASE_URL}/characters/references/${refId}/content`,

  generateCharacterSheet: (characterId: string, provider = "auto") =>
    request<{ characterId: string; status: string }>(
      `/characters/${characterId}/reference-sheet`,
      {
        method: "POST",
        body: JSON.stringify({ provider }),
      },
    ),

  generateVersionImages: (
    comicId: string,
    versionId: string,
    provider = "auto",
  ) =>
    request<{
      comicId: string;
      comicVersionId: string;
      queuedPanels: number;
      status: string;
    }>(`/comics/${comicId}/versions/${versionId}/generate-images`, {
      method: "POST",
      body: JSON.stringify({ provider }),
    }),

  regeneratePanel: (
    panelId: string,
    payload?: { promptOverride?: string; provider?: string },
  ) =>
    request<{ panelId: string; status: string }>(
      `/panels/${panelId}/regenerate`,
      {
        method: "POST",
        body: JSON.stringify(payload ?? {}),
      },
    ),

  selectPanelAsset: (panelId: string, assetId: string) =>
    request<{ panelId: string; selectedAssetId: string }>(
      `/panels/${panelId}/select-asset`,
      {
        method: "POST",
        body: JSON.stringify({ assetId }),
      },
    ),

  getPanelPrompt: (panelId: string) =>
    request<{
      panelId: string;
      panelNumber: number;
      prompt: string;
      negativePrompt: string;
    }>(`/panels/${panelId}/prompt`),

  uploadPanelAsset: (
    panelId: string,
    payload: { imageBase64: string; mimeType?: string; fileName?: string },
  ) =>
    request<{ panelId: string; asset: PanelAssetDetail }>(
      `/panels/${panelId}/upload-asset`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  // Comic Rendering & Social Export (Sprint 6)
  getAssetDownloadUrl: (assetId: string) =>
    `${API_BASE_URL}/assets/${assetId}/download`,

  getVersionExportZipUrl: (comicId: string, versionId: string) =>
    `${API_BASE_URL}/comics/${comicId}/versions/${versionId}/export-zip`,

  getPublishPackage: (comicId: string) =>
    request<{
      comicId: string;
      comicVersionId: string;
      versionNumber: number;
      title: string;
      caption: string;
      hashtags: string[];
      totalPages: number;
      publishable: boolean;
      pages: Array<{
        id: string;
        pageNumber: number;
        width?: number | null;
        height?: number | null;
      }>;
    }>(`/comics/${comicId}/publish-package`),

  renderComicVersion: (
    comicId: string,
    versionId: string,
    layoutMode?: "CAROUSEL" | "GRID" | "VERTICAL",
  ) =>
    request<{
      comicId: string;
      comicVersionId: string;
      layoutMode: string;
      totalPages: number;
      pages: PanelAssetDetail[];
    }>(`/comics/${comicId}/versions/${versionId}/render`, {
      method: "POST",
      body: JSON.stringify(layoutMode ? { layoutMode } : {}),
    }),

  approveComic: (comicId: string) =>
    request<ComicDetailResponse>(`/comics/${comicId}/approve`, {
      method: "POST",
    }),
};
