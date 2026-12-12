export type StoryStatus = "DRAFT" | "READY" | "ARCHIVED";

export type ComicStatus =
  "DRAFT" | "QUEUED" | "GENERATING" | "NEEDS_REVIEW" | "APPROVED" | "FAILED";

export type WorkflowStatus =
  "PENDING" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";

export type DiscoverySourceTypeDto =
  | "RSS"
  | "URLS"
  | "REDDIT"
  | "YOUTUBE_COMMENTS"
  | "YOUTUBE_TRANSCRIPT"
  | "SEED_MATRIX";

export interface DiscoverySourceResponseDto {
  id: string;
  name: string;
  type: DiscoverySourceTypeDto;
  config: Record<string, unknown>;
  category: string;
  language: string;
  isEnabled: boolean;
  autoScore: boolean;
  fetchFullArticle: boolean;
  lastFetchedAt?: string | null;
  lastError?: string | null;
  totalCollected: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoryScoreResultDto {
  overallScore: number;
  hookScore: number;
  visualScore: number;
  emotionScore: number;
  safetyPassed: boolean;
  tags: string[];
  reasoning: string;
  recommendedTone?: string;
}

export interface StoryDiscoveryMetadataDto {
  isCandidate: boolean;
  sourceId?: string;
  sourceType: string;
  sourceName: string;
  category?: string;
  cleanUrl?: string | null;
  contentHash: string;
  extractor?: string;
  engagementScore?: number;
  scoringStatus: "IDLE" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  score?: StoryScoreResultDto;
  decision: "PENDING" | "APPROVED" | "REJECTED";
  isBookmarked?: boolean;
  editorNote?: string;
  collectedAt: string;
  scoredAt?: string;
  reExtractedAt?: string;
  error?: string;
}

export interface CollectorSettingsDto {
  minContentLength: number;
  maxContentLength: number;
  blacklistKeywords: string[];
  includeKeywords: string[];
}

export interface MaintenanceQueuesResponseDto {
  timestamp: string;
  queues: Array<{
    name: string;
    counts: {
      waiting?: number;
      active?: number;
      completed?: number;
      failed?: number;
      delayed?: number;
    };
  }>;
}

export interface HealthDetailsResponseDto {
  status: string;
  uptimeSeconds: number;
  checks: {
    database: { status: string; latencyMs: number };
    redis: { status: string; latencyMs: number };
    storage: { status: string; path: string };
  };
}

export interface EmotionalBeatDto {
  beatOrder: number;
  stage: "HOOK" | "SETUP" | "ESCALATION" | "CLIMAX" | "PUNCHLINE";
  summary: string;
}

export interface CharacterDraftDto {
  id?: string;
  name: string;
  description?: string;
  appearance: {
    gender?: string;
    ageGroup?: string;
    hairStyle?: string;
    distinctiveFeatures?: string;
    [key: string]: unknown;
  };
  clothing?: {
    top?: string;
    bottom?: string;
    accessories?: string;
    colors?: string;
    [key: string]: unknown;
  };
  personality?: {
    traits?: string[];
    defaultExpression?: string;
    [key: string]: unknown;
  };
}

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
  openingHook?: string;
  tone?: string;
  recommendedPanelCount?: number;
  emotionalBeats?: EmotionalBeatDto[];
  llmTelemetry?: LlmTelemetryDto;
  error?: string;
  updatedAt?: string;
}

export interface CreateStoryDto {
  title: string;
  originalText: string;
  sourceUrl?: string;
  sourceTitle?: string;
  summary?: string;
  coreConflict?: string;
  ending?: string;
  language?: string;
}

export interface AdaptStoryRequestDto {
  provider?: "auto" | "gemini" | "openai" | "fallback";
  tone?: string;
  targetPanelCount?: number;
}

export interface UpdateStoryAdaptationDto {
  summary: string;
  openingHook: string;
  coreConflict: string;
  ending: string;
  tone?: string;
  recommendedPanelCount?: number;
  emotionalBeats: EmotionalBeatDto[];
  characters: CharacterDraftDto[];
}

export interface StoryResponseDto {
  id: string;
  title: string;
  sourceUrl?: string | null;
  sourceTitle?: string | null;
  originalText?: string | null;
  summary?: string | null;
  coreConflict?: string | null;
  ending?: string | null;
  language: string;
  status: StoryStatus | string;
  metadata?: {
    adaptation?: StoryAdaptationMetadataDto;
    discovery?: StoryDiscoveryMetadataDto;
    [key: string]: unknown;
  };
  characters?: CharacterDraftDto[];
  createdAt: string;
  updatedAt: string;
}

export interface DialogueLineDto {
  speaker: string;
  text: string;
  position?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
}

export interface PanelCharacterInputDto {
  characterId?: string;
  characterName?: string;
  action?: string | null;
  expression?: string | null;
}

export interface StoryboardPanelDraftDto {
  panelNumber: number;
  sceneDescription: string;
  actionDescription?: string;
  expressionDescription?: string;
  cameraAngle?: string;
  background?: string;
  narration?: string | null;
  dialogue?: DialogueLineDto[];
  characters?: PanelCharacterInputDto[];
}

export interface UpdateStoryboardPanelsDto {
  layoutType?: "VERTICAL" | "GRID" | "CAROUSEL";
  panels: StoryboardPanelDraftDto[];
}

export interface CreateComicDto {
  storyId: string;
  artStyleId?: string;
  title?: string;
  targetPanelCount?: number;
  autoGenerateStoryboard?: boolean;
}

export interface CreateComicResponseDto {
  comicId: string;
  workflowId: string | null;
  status: ComicStatus | WorkflowStatus | string;
}

export interface ArtStyleResponseDto {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  basePrompt?: string;
  negativePrompt?: string | null;
  isDefault: boolean;
  colorPalette?: Record<string, unknown> | null;
  visualRules?: {
    styleReferenceStorageKey?: string;
    styleReferenceUpdatedAt?: string;
    borderStyle?: string;
    boxStyle?: string;
    narrationPosition?: string;
    fontSize?: number;
    fontFamily?: string;
    [key: string]: unknown;
  } | null;
}

export interface ComicResponseDto {
  id: string;
  storyId: string;
  artStyleId: string;
  title: string;
  status: ComicStatus | string;
  createdAt: string;
  updatedAt: string;
  story?: {
    id: string;
    title: string;
  };
  artStyle?: {
    id: string;
    name: string;
    slug: string;
  };
  workflows?: Array<{
    id: string;
    status: WorkflowStatus | string;
    currentStep?: string | null;
    createdAt: string;
  }>;
  versions?: Array<{
    id: string;
    versionNumber: number;
    totalPanels: number;
    layoutType: string;
    panels?: Array<{
      id: string;
      status: string;
      assets?: Array<{
        id: string;
        type: string;
      }>;
    }>;
  }>;
}

export type ComicLibraryStageDto =
  "RENDERED" | "ARTWORK_ONLY" | "STORYBOARD_ONLY" | "NOT_STARTED";

export interface ComicLibraryItemDto {
  comic: Pick<
    ComicResponseDto,
    | "id"
    | "storyId"
    | "artStyleId"
    | "title"
    | "status"
    | "createdAt"
    | "updatedAt"
    | "story"
    | "artStyle"
    | "workflows"
  >;
  displayVersionId: string | null;
  displayVersionNumber: number | null;
  versionCount: number;
  totalPanels: number;
  generatedCount: number;
  renderedCount: number;
  thumbnailAssetId: string | null;
  recommendedHref: string;
}

export interface ComicLibraryResponseDto {
  items: ComicLibraryItemDto[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  stageCounts: Record<ComicLibraryStageDto, number>;
}

export interface WorkflowResponseDto {
  id: string;
  comicId: string;
  status: WorkflowStatus | string;
  currentStep?: string | null;
  input?: Record<string, unknown>;
  result?: Record<string, unknown> | null;
  error?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}
