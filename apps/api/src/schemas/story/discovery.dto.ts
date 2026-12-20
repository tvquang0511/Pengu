import { z } from "zod";
import { DirectionRecommendationItemSchema } from "../../modules/comics/directions/story-direction.types.js";

export const DiscoverySourceTypeSchema = z.enum([
  "RSS",
  "URLS",
  "REDDIT",
  "YOUTUBE_COMMENTS",
  "YOUTUBE_TRANSCRIPT",
  "SEED_MATRIX",
  "APIFY_FB_CONFESSION",
  "APIFY_TREND_RADAR",
  "APIFY_COMPETITOR",
]);

export type DiscoverySourceTypeDto = z.infer<typeof DiscoverySourceTypeSchema>;

export const CreateDiscoverySourceSchema = z.object({
  name: z.string().min(2).max(150),
  type: DiscoverySourceTypeSchema,
  config: z.record(z.string(), z.unknown()),
  category: z.string().max(80).optional().default("tinh-yeu"),
  language: z.string().max(10).optional().default("vi"),
  isEnabled: z.boolean().optional().default(true),
  autoScore: z.boolean().optional().default(true),
  fetchFullArticle: z.boolean().optional().default(true),
});

export type CreateDiscoverySourceDto = z.infer<
  typeof CreateDiscoverySourceSchema
>;

export const UpdateDiscoverySourceSchema = z.object({
  name: z.string().min(2).max(150).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  category: z.string().max(80).optional(),
  language: z.string().max(10).optional(),
  isEnabled: z.boolean().optional(),
  autoScore: z.boolean().optional(),
  fetchFullArticle: z.boolean().optional(),
});

export type UpdateDiscoverySourceDto = z.infer<
  typeof UpdateDiscoverySourceSchema
>;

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

export const StoryScoreResultSchema = z.object({
  overallScore: z.number().min(0).max(100),
  hookScore: z.number().min(0).max(100),
  visualScore: z.number().min(0).max(100),
  emotionScore: z.number().min(0).max(100),
  safetyPassed: z.boolean().default(true),
  tags: z.array(z.string().min(1).max(50)).max(8).default([]),
  reasoning: z.string().min(1).max(500),
  recommendedTone: z.string().optional().default("slice-of-life"),
  directionRecommendations: z
    .array(DirectionRecommendationItemSchema)
    .max(3)
    .optional(),
});

export type StoryScoreResultDto = z.infer<typeof StoryScoreResultSchema>;

export const CollectFromRssSchema = z.object({
  feedUrl: z.string().url(),
  sourceName: z.string().max(150).optional(),
  limit: z.number().int().min(1).max(30).default(10),
  autoScore: z.boolean().optional().default(true),
  fetchFullArticle: z.boolean().optional().default(true),
  language: z.string().max(10).optional().default("vi"),
  category: z.string().max(80).optional(),
});

export type CollectFromRssDto = z.infer<typeof CollectFromRssSchema>;

export const CollectFromUrlsSchema = z.object({
  urls: z.array(z.string().url()).min(1).max(20),
  sourceName: z.string().max(150).optional(),
  autoScore: z.boolean().optional().default(true),
  language: z.string().max(10).optional().default("vi"),
  category: z.string().max(80).optional(),
});

export type CollectFromUrlsDto = z.infer<typeof CollectFromUrlsSchema>;

export const CandidateDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  autoAdapt: z.boolean().optional().default(true),
});

export type CandidateDecisionDto = z.infer<typeof CandidateDecisionSchema>;

export interface StoryDiscoveryMetadataDto {
  isCandidate: boolean;
  sourceId?: string;
  sourceType:
    | "rss"
    | "url"
    | "manual"
    | "RSS"
    | "URLS"
    | "REDDIT"
    | "YOUTUBE_COMMENTS"
    | "YOUTUBE_TRANSCRIPT"
    | "SEED_MATRIX"
    | "APIFY_FB_CONFESSION"
    | "APIFY_TREND_RADAR"
    | "APIFY_COMPETITOR"
    | "INGEST";
  sourceName: string;
  category?: string;
  cleanUrl?: string | null;
  contentHash: string;
  extractor?: string;
  engagementScore?: number;
  scoringStatus: "IDLE" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  score?: StoryScoreResultDto;
  decision: "PENDING" | "APPROVED" | "REJECTED";
  collectedAt: string;
  scoredAt?: string;
  error?: string;
}
