export type CollectorSourceType =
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

export interface CollectedItem {
  title: string;
  originalText: string;
  sourceUrl: string | null;
  cleanUrl: string | null;
  sourceName: string;
  sourceType: CollectorSourceType;
  language: string;
  category?: string;
  author?: string;
  publishedAt?: string;
  engagementScore?: number;
  metadata?: Record<string, unknown>;
}

export interface PreFilterOptions {
  minContentLength?: number;
  maxContentLength?: number;
  blacklistKeywords?: string[];
  includeKeywords?: string[];
}

export interface PreFilterRejection {
  item: CollectedItem;
  reason: string;
}

export interface PreFilterResult {
  accepted: CollectedItem[];
  rejected: PreFilterRejection[];
}

export interface DeduplicationCandidate {
  cleanUrl?: string | null;
  contentHash?: string | null;
  title?: string | null;
}

export interface DeduplicationResult {
  unique: Array<CollectedItem & { contentHash: string }>;
  duplicates: Array<{ item: CollectedItem; reason: "url" | "hash" | "title" }>;
}

export interface RssCollectorConfig {
  feedUrl: string;
  sourceName?: string;
  limit?: number;
  language?: string;
  category?: string;
  fetchFullArticle?: boolean;
  fullArticleThreshold?: number;
  maxConcurrency?: number;
}

export interface UrlBatchCollectorConfig {
  urls: string[];
  sourceName?: string;
  language?: string;
  category?: string;
  maxConcurrency?: number;
}

export interface RedditCollectorConfig {
  subreddit: string;
  sort?: "top" | "hot" | "new";
  timeRange?: "day" | "week" | "month" | "year" | "all";
  limit?: number;
  minUpvotes?: number;
  minLength?: number;
  includeNsfw?: boolean;
  localizeToVi?: boolean;
  sourceName?: string;
  language?: string;
  category?: string;
}

export interface YoutubeCommentsCollectorConfig {
  videoUrlOrId?: string;
  videoUrls?: string[];
  minLikes?: number;
  minLength?: number;
  maxResults?: number;
  apiKey?: string;
  sourceName?: string;
  language?: string;
  category?: string;
}

export interface YoutubeTranscriptCollectorConfig {
  videoUrlOrId?: string;
  videoUrls?: string[];
  preferredLanguage?: string;
  maxChars?: number;
  sourceName?: string;
  language?: string;
  category?: string;
}

export interface ContentCollector<TConfig = Record<string, unknown>> {
  readonly type: CollectorSourceType;
  collect(config: TConfig): Promise<CollectedItem[]>;
}
