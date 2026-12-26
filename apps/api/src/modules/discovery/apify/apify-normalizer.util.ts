export type ApifySocialPlatform =
  | "FACEBOOK"
  | "TIKTOK"
  | "INSTAGRAM"
  | "THREADS"
  | "TWITTER"
  | "GOOGLE_TRENDS"
  | "WEB";

export interface NormalizedSocialPost {
  platform: ApifySocialPlatform;
  externalId: string;
  url: string | null;
  author: string | null;
  text: string;
  topComments: string[];
  hashtags: string[];
  slideImages?: string[];
  metrics: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
  };
  engagementScore: number;
  publishedAt?: string;
}

export interface ViralFilterThresholds {
  minLength?: number;
  minViews?: number;
  minLikes?: number;
  minShares?: number;
  minEngagementScore?: number;
}

function toNum(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.replace(/[,.\s]/g, "");
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function toStr(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

function cleanSocialText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractHashtags(text: string, rawTags?: unknown): string[] {
  const tags = new Set<string>();

  if (Array.isArray(rawTags)) {
    for (const item of rawTags) {
      if (typeof item === "string" && item.trim()) {
        tags.add(item.trim().replace(/^#/, ""));
      } else if (item && typeof item === "object") {
        const name = toStr((item as Record<string, unknown>).name);
        if (name) tags.add(name.replace(/^#/, ""));
      }
    }
  }

  const matches = text.match(/#([\p{L}\p{N}_]+)/gu) ?? [];
  for (const m of matches) {
    tags.add(m.slice(1));
  }

  return Array.from(tags).slice(0, 12);
}

function extractTopComments(rawComments: unknown): string[] {
  if (!Array.isArray(rawComments)) return [];
  const results: string[] = [];

  for (const item of rawComments) {
    if (typeof item === "string" && item.trim().length >= 15) {
      results.push(item.trim().slice(0, 400));
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const text = toStr(obj.text ?? obj.comment ?? obj.message);
      if (text.length >= 15) {
        results.push(text.slice(0, 400));
      }
    }
    if (results.length >= 5) break;
  }

  return results;
}

export function normalizeApifyDatasetItem(
  item: Record<string, unknown>,
  platformHint?: ApifySocialPlatform,
): NormalizedSocialPost | null {
  const stats =
    (item.stats as Record<string, unknown> | undefined) ??
    (item.statsV2 as Record<string, unknown> | undefined) ??
    (item.statistics as Record<string, unknown> | undefined) ??
    {};

  const url =
    toStr(item.webVideoUrl) ||
    toStr(item.videoUrl) ||
    toStr(item.shareUrl) ||
    toStr(item.url) ||
    toStr(item.postUrl) ||
    toStr(item.topLevelUrl) ||
    toStr(item.facebookUrl) ||
    (toStr(item.shortCode)
      ? `https://www.instagram.com/p/${toStr(item.shortCode)}/`
      : "") ||
    null;

  let platform: ApifySocialPlatform = platformHint ?? "FACEBOOK";
  if (!platformHint && url) {
    if (/tiktok\.com/i.test(url)) platform = "TIKTOK";
    else if (/instagram\.com/i.test(url)) platform = "INSTAGRAM";
    else if (/threads\.net|threads\.com/i.test(url)) platform = "THREADS";
    else if (/twitter\.com|x\.com/i.test(url)) platform = "TWITTER";
    else if (/facebook\.com|fb\.com/i.test(url)) platform = "FACEBOOK";
  } else if (!platformHint) {
    if (
      "playCount" in item ||
      "diggCount" in item ||
      "playCount" in stats ||
      "desc" in item
    ) {
      platform = "TIKTOK";
    } else if ("shortCode" in item || "likesCount" in item) {
      platform = "INSTAGRAM";
    }
  }

  const rawText = cleanSocialText(
    toStr(item.text) ||
      toStr(item.desc) ||
      toStr(item.caption) ||
      toStr(item.title) ||
      toStr(item.message) ||
      toStr(item.description) ||
      toStr(item.postText),
  );

  const topComments = extractTopComments(
    item.latestComments ?? item.topComments ?? item.commentsList,
  );

  if (!rawText && topComments.length === 0) {
    return null;
  }

  const views = toNum(
    item.playCount ??
      stats.playCount ??
      item.videoViewCount ??
      item.viewsCount ??
      item.views ??
      stats.views,
  );
  const likes = toNum(
    item.diggCount ??
      stats.diggCount ??
      item.likeCount ??
      stats.likeCount ??
      item.likesCount ??
      item.likes ??
      item.reactionsCount ??
      item.topReactionsCount,
  );
  const comments = toNum(
    item.commentCount ??
      stats.commentCount ??
      item.commentsCount ??
      item.comments,
  );
  const shares = toNum(
    item.shareCount ??
      stats.shareCount ??
      item.sharesCount ??
      item.shares ??
      item.retweetCount ??
      item.repostCount,
  );
  const saves = toNum(
    item.collectCount ??
      stats.collectCount ??
      item.bookmarkCount ??
      item.savesCount ??
      item.saves,
  );

  const rawSlideImages: string[] = [];
  const imagePost = item.imagePost as { images?: Array<{ imageURL?: { urlList?: string[] } }> } | undefined;
  if (Array.isArray(imagePost?.images)) {
    for (const img of imagePost.images) {
      const u = img?.imageURL?.urlList?.[0];
      if (typeof u === "string" && u) rawSlideImages.push(u);
    }
  } else if (Array.isArray(item.images)) {
    for (const img of item.images) {
      if (typeof img === "string" && img.startsWith("http")) {
        rawSlideImages.push(img);
      }
    }
  }

  const engagementScore =
    platform === "FACEBOOK" || platform === "THREADS" || platform === "TWITTER"
      ? likes + comments * 2 + shares * 4 + saves * 4
      : Math.round(
          views * 0.02 + likes + comments * 3 + shares * 5 + saves * 4,
        );

  const authorMeta = item.authorMeta as Record<string, unknown> | undefined;
  const authorObj =
    item.author && typeof item.author === "object"
      ? (item.author as Record<string, unknown>)
      : undefined;
  const userObj = item.user as Record<string, unknown> | undefined;
  const author =
    toStr(authorMeta?.name) ||
    toStr(authorMeta?.nickName) ||
    toStr(authorObj?.uniqueId) ||
    toStr(authorObj?.username) ||
    toStr(authorObj?.nickname) ||
    toStr(item.authorUsername) ||
    toStr(item.authorNickname) ||
    toStr(item.ownerUsername) ||
    toStr(item.pageName) ||
    toStr(userObj?.name) ||
    toStr(userObj?.uniqueId) ||
    toStr(item.author) ||
    null;

  const rawDate =
    item.createTimeISO ??
    item.createdAt ??
    item.timestamp ??
    item.time ??
    item.publishedAt ??
    (typeof item.createTime === "number"
      ? new Date(item.createTime * 1000).toISOString()
      : typeof item.createTimeUnix === "number"
        ? new Date(item.createTimeUnix * 1000).toISOString()
        : undefined);

  const publishedAt =
    typeof rawDate === "string" && rawDate.trim() ? rawDate.trim() : undefined;

  const externalId =
    toStr(item.id) ||
    toStr(item.postId) ||
    toStr(item.shortCode) ||
    url ||
    `${platform}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    platform,
    externalId,
    url,
    author,
    text: rawText,
    topComments,
    hashtags: extractHashtags(rawText, item.hashtags),
    ...(rawSlideImages.length > 0 ? { slideImages: rawSlideImages.slice(0, 12) } : {}),
    metrics: { views, likes, comments, shares, saves },
    engagementScore,
    publishedAt,
  };
}

export function normalizeAndFilterViralPosts(
  rawItems: Array<Record<string, unknown>>,
  platformHint?: ApifySocialPlatform,
  thresholds: ViralFilterThresholds = {},
): NormalizedSocialPost[] {
  const normalized = rawItems
    .map((item) => normalizeApifyDatasetItem(item, platformHint))
    .filter((item): item is NormalizedSocialPost => item !== null);

  const filtered = normalized.filter((post) => {
    if (thresholds.minLength && post.text.length < thresholds.minLength) {
      return false;
    }

    if (post.platform === "FACEBOOK") {
      const minEng = thresholds.minEngagementScore ?? 0;
      return post.engagementScore >= minEng;
    }

    if (post.platform === "TIKTOK") {
      const minViews = thresholds.minViews ?? 0;
      const minShares = thresholds.minShares ?? 0;
      if (minViews === 0 && minShares === 0) return true;
      const engagementRate =
        post.metrics.views > 0
          ? (post.metrics.likes +
              post.metrics.comments +
              post.metrics.shares * 2) /
            post.metrics.views
          : 0;
      return (
        post.metrics.views >= minViews ||
        (minShares > 0 && post.metrics.shares >= minShares) ||
        (post.metrics.views >= 2000 && engagementRate >= 0.035)
      );
    }

    if (post.platform === "INSTAGRAM") {
      const minLikes = thresholds.minLikes ?? 0;
      return (
        post.metrics.likes >= minLikes || post.topComments.length >= 2
      );
    }

    return true;
  });

  // Sort by engagementScore descending so the most viral items always surface first
  return filtered.sort((a, b) => b.engagementScore - a.engagementScore);
}

export interface CompetitorOutlierPost extends NormalizedSocialPost {
  outlierRatio: number;
  baselineMedian: number;
  metricUsed: "views" | "engagement";
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function detectCompetitorOutliers(
  rawItems: Array<Record<string, unknown>>,
  platformHint?: ApifySocialPlatform,
  options?: { minMultiplier?: number },
): {
  outliers: CompetitorOutlierPost[];
  allPosts: NormalizedSocialPost[];
  medianViews: number;
  medianEngagement: number;
} {
  const minMultiplier = Math.max(1.2, Number(options?.minMultiplier ?? 2.5));
  const allPosts = rawItems
    .map((item) => normalizeApifyDatasetItem(item, platformHint))
    .filter((item): item is NormalizedSocialPost => item !== null);

  if (allPosts.length === 0) {
    return {
      outliers: [],
      allPosts: [],
      medianViews: 0,
      medianEngagement: 0,
    };
  }

  const globalMedianViews = Math.round(
    computeMedian(allPosts.map((p) => p.metrics.views)),
  );
  const globalMedianEngagement = Math.round(
    computeMedian(allPosts.map((p) => p.engagementScore)),
  );

  // Group by author so multi-competitor sources measure each creator against their own baseline
  const byAuthor = new Map<string, NormalizedSocialPost[]>();
  for (const post of allPosts) {
    const key = (post.author ?? "__default__").toLowerCase();
    const bucket = byAuthor.get(key) ?? [];
    bucket.push(post);
    byAuthor.set(key, bucket);
  }

  const outliers: CompetitorOutlierPost[] = [];

  for (const group of byAuthor.values()) {
    // Only use per-author baseline when the author has >= 3 posts; otherwise use global dataset median
    const useAuthorGroup = group.length >= 3;
    const baseViews = useAuthorGroup
      ? computeMedian(group.map((p) => p.metrics.views))
      : globalMedianViews;
    const baseEng = useAuthorGroup
      ? computeMedian(group.map((p) => p.engagementScore))
      : globalMedianEngagement;
    const useViews = baseViews > 0;
    const baseline = Math.max(1, useViews ? baseViews : baseEng);

    for (const post of group) {
      const value = useViews ? post.metrics.views : post.engagementScore;
      const ratio = value / baseline;
      if (ratio >= minMultiplier && value > 0) {
        outliers.push({
          ...post,
          outlierRatio: Math.round(ratio * 10) / 10,
          baselineMedian: Math.round(baseline),
          metricUsed: useViews ? "views" : "engagement",
        });
      }
    }
  }

  outliers.sort(
    (a, b) =>
      b.outlierRatio - a.outlierRatio ||
      b.engagementScore - a.engagementScore,
  );

  return {
    outliers,
    allPosts,
    medianViews: globalMedianViews,
    medianEngagement: globalMedianEngagement,
  };
}
