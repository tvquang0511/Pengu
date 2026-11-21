import { z } from "zod";

export const StoryScoreResultSchema = z.object({
  overallScore: z.number().min(0).max(100),
  hookScore: z.number().min(0).max(100),
  visualScore: z.number().min(0).max(100),
  emotionScore: z.number().min(0).max(100),
  safetyPassed: z.boolean().default(true),
  tags: z.array(z.string().min(1).max(50)).max(8).default([]),
  reasoning: z.string().min(1).max(500),
  recommendedTone: z.string().optional().default("slice-of-life"),
});

export type StoryScoreResultDto = z.infer<typeof StoryScoreResultSchema>;

export const CollectFromRssSchema = z.object({
  feedUrl: z.string().url(),
  sourceName: z.string().max(150).optional(),
  limit: z.number().int().min(1).max(30).default(10),
  autoScore: z.boolean().optional().default(true),
  language: z.string().max(10).optional().default("vi"),
});

export type CollectFromRssDto = z.infer<typeof CollectFromRssSchema>;

export const CollectFromUrlsSchema = z.object({
  urls: z.array(z.string().url()).min(1).max(20),
  sourceName: z.string().max(150).optional(),
  autoScore: z.boolean().optional().default(true),
  language: z.string().max(10).optional().default("vi"),
});

export type CollectFromUrlsDto = z.infer<typeof CollectFromUrlsSchema>;

export const CandidateDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  autoAdapt: z.boolean().optional().default(true),
});

export type CandidateDecisionDto = z.infer<typeof CandidateDecisionSchema>;

export interface StoryDiscoveryMetadataDto {
  isCandidate: boolean;
  sourceType: "rss" | "url" | "manual";
  sourceName: string;
  contentHash: string;
  scoringStatus: "IDLE" | "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  score?: StoryScoreResultDto;
  decision: "PENDING" | "APPROVED" | "REJECTED";
  collectedAt: string;
  scoredAt?: string;
  error?: string;
}
