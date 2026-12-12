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

export interface CollectorSettingsDto {
  minContentLength: number;
  maxContentLength: number;
  blacklistKeywords: string[];
  includeKeywords: string[];
}
