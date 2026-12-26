export type DiscoverySourceTypeDto =
  | "RSS"
  | "URLS"
  | "REDDIT"
  | "YOUTUBE_COMMENTS"
  | "YOUTUBE_TRANSCRIPT"
  | "SEED_MATRIX"
  | "APIFY_FB_CONFESSION"
  | "APIFY_TREND_RADAR"
  | "APIFY_COMPETITOR";

export interface ViralTrendBriefDto {
  id: string;
  sourceId?: string | null;
  apifyRunId?: string | null;
  platform: string;
  topicTitle: string;
  emotionalCore: string;
  hookTemplates: string[];
  visualMotifs: string[];
  recommendedVisualMode: string;
  hashtags: string[];
  viralMetrics?: {
    isCompetitorOutlier?: boolean;
    maxOutlierRatio?: number;
    baselineMedianViews?: number;
    outlierCount?: number;
    sampleCount?: number;
    avgViews?: number;
    maxViews?: number;
    topShareCount?: number;
    aiModel?: string;
    velocityScore?: number;
    velocityTier?: "EMERGING" | "RISING" | "EVERGREEN" | string;
    resonanceIndex?: number;
    outlierTier?: "S" | "A" | "B" | null;
    madZScore?: number;
    compositeViralScore?: number;
    clusterKey?: string;
    crossPlatforms?: string[];
    crossPlatformMultiplier?: number;
    hookArchetype?: string;
    recommendedDirection?: string;
    photoModeSlideCount?: number;
    stage2EnrichRunId?: string;
    samplePosts?: Array<{
      url?: string | null;
      author?: string | null;
      snippet?: string;
      views?: number;
      likes?: number;
      shares?: number;
      outlierRatio?: number;
    }>;
  };
  status: "NEW" | "USED" | "ARCHIVED" | string;
  generatedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApifyActorSpecDto {
  key: string;
  actorId: string;
  label: string;
  platform:
    | "TIKTOK"
    | "INSTAGRAM"
    | "FACEBOOK"
    | "THREADS"
    | "TWITTER"
    | "GOOGLE_TRENDS"
    | "WEB";
  tier: "BUDGET" | "PRO" | "EXPENSIVE";
  stage: "SCOUT" | "ENRICH" | "BOTH";
  estimatedCostPer1k: string;
  defaultMaxItems: number;
  maxSafeItems: number;
  description: string;
  costWarning?: string;
}

export interface ApifyBudgetSummaryDto {
  monthlyBudgetUsd: number;
  monthSpentUsd: number;
  remainingUsd: number;
  percentUsed: number;
  isWarning: boolean;
  isBlocked: boolean;
  tierMaxUsd: Record<"BUDGET" | "PRO" | "EXPENSIVE", number>;
  pendingRunsCount: number;
}

export interface ApifyStatusDto {
  configured: boolean;
  hasWebhookSecret: boolean;
  webhookUrl: string | null;
  supportedActors: Record<string, string>;
  actorCatalog?: ApifyActorSpecDto[];
  budget?: ApifyBudgetSummaryDto;
}

export interface DiscoveryIntegrationsStatusDto {
  youtube: {
    configured: boolean;
  };
  ingestWebhook: {
    configured: boolean;
    endpointUrl: string;
  };
  telegramBot: {
    configured: boolean;
    hasWebhookSecret: boolean;
    allowedChatCount: number;
    webhookUrl: string;
  };
}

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

export interface CollectorSettingsDto {
  minContentLength: number;
  maxContentLength: number;
  blacklistKeywords: string[];
  includeKeywords: string[];
}
