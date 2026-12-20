export type StoryStatus = "DRAFT" | "READY" | "ARCHIVED";

export interface DirectionRecommendationItemDto {
  direction:
    | "CHARACTER_COMIC"
    | "SYMBOLIC_ABSTRACT"
    | "POV_FIRST_PERSON"
    | "SINGLE_OBJECT_TIMELINE"
    | "TEXT_MESSAGE_DIARY"
    | "LISTICLE_HEALING";
  fitScore: number;
  recommendedPanels?: number;
  reason: string;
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
  directionRecommendations?: DirectionRecommendationItemDto[];
}

export interface CandidateLocalizationMetadataDto {
  status: "NOT_STARTED" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  source: {
    title: string;
    text: string;
    language: string;
  };
  translation?: {
    title: string;
    text: string;
    language: "vi";
    culturalNotes?: string;
    provider: string;
    model?: string;
    promptVersion: string;
    sourceHash: string;
    translatedAt: string;
    editedAt?: string;
  };
  activeVersion: "source" | "translation";
  rightsStatus: "UNKNOWN" | "AUTHORIZED" | "NOT_ALLOWED";
  scoreStale?: boolean;
  isOutdated?: boolean;
  error?: string | null;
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
  localization?: CandidateLocalizationMetadataDto;
  collectedAt: string;
  scoredAt?: string;
  reExtractedAt?: string;
  error?: string;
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
  targetDirection?: string;
  openingHook?: string;
  tone?: string;
  recommendedPanelCount?: number;
  emotionalBeats?: EmotionalBeatDto[];
  llmTelemetry?: LlmTelemetryDto;
  error?: string;
  updatedAt?: string;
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
    directionRecommendations?: DirectionRecommendationItemDto[];
    [key: string]: unknown;
  };
  characters?: CharacterDraftDto[];
  createdAt: string;
  updatedAt: string;
}
