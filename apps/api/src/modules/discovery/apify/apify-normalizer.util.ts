export type ApifySocialPlatform = "FACEBOOK" | "TIKTOK" | "INSTAGRAM";

export interface NormalizedSocialPost {
  platform: ApifySocialPlatform;
  externalId: string;
  url: string | null;
  author: string | null;
  text: string;
  topComments: string[];
  hashtags: string[];
  metrics: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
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
  const url =
    toStr(item.webVideoUrl) ||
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
    else if (/facebook\.com|fb\.com/i.test(url)) platform = "FACEBOOK";
  } else if (!platformHint) {
    if ("playCount" in item || "diggCount" in item) platform = "TIKTOK";
    else if ("shortCode" in item || "likesCount" in item) platform = "INSTAGRAM";
  }

  const rawText = cleanSocialText(
    toStr(item.text) ||
      toStr(item.caption) ||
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
    item.playCount ?? item.videoViewCount ?? item.viewsCount ?? item.views,
  );
  const likes = toNum(
    item.diggCount ??
      item.likeCount ??
      item.likesCount ??
      item.likes ??
      item.reactionsCount ??
      item.topReactionsCount,
  );
  const comments = toNum(
    item.commentCount ?? item.commentsCount ?? item.comments,
  );
  const shares = toNum(item.shareCount ?? item.sharesCount ?? item.shares);

  const engagementScore =
    platform === "FACEBOOK"
      ? likes + comments * 2 + shares * 4
      : Math.round(views * 0.02 + likes + comments * 3 + shares * 5);

  const authorMeta = item.authorMeta as Record<string, unknown> | undefined;
  const userObj = item.user as Record<string, unknown> | undefined;
  const author =
    toStr(authorMeta?.name) ||
    toStr(authorMeta?.nickName) ||
    toStr(item.authorUsername) ||
    toStr(item.authorNickname) ||
    toStr(item.ownerUsername) ||
    toStr(item.pageName) ||
    toStr(userObj?.name) ||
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
    metrics: { views, likes, comments, shares },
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
