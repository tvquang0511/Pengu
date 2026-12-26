export type VelocityTier = "EMERGING" | "RISING" | "EVERGREEN";
export type OutlierTier = "S" | "A" | "B" | null;
export type HookArchetype =
  | "CONFESSION_PAIN"
  | "PLOT_TWIST_OPEN"
  | "UNSENT_LETTER"
  | "HEALING_LISTICLE"
  | "NOSTALGIA_OBJECT"
  | "POV_RELATABLE";

export interface PostSignalMetrics {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves?: number;
}

export interface VelocityResult {
  velocityPerHour: number;
  velocityScore: number; // 0..100
  velocityTier: VelocityTier;
  ageHours: number;
}

export function computeVelocityScore(
  views: number,
  publishedAt?: string,
  nowMs: number = Date.now(),
): VelocityResult {
  const safeViews = Math.max(0, Number(views) || 0);
  let ageHours = 72; // default 3 days if timestamp missing
  if (publishedAt) {
    const parsedMs = new Date(publishedAt).getTime();
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      ageHours = Math.max(0.25, (nowMs - parsedMs) / 3_600_000);
    }
  }

  const velocityPerHour = safeViews / Math.pow(ageHours + 2, 1.35);
  // Log-scale calibration: ~1000/h => ~75, ~5000/h => ~90, ~20000/h => 100
  const normalized =
    velocityPerHour <= 0
      ? 0
      : Math.min(
          100,
          Math.max(0, Math.round((Math.log10(velocityPerHour + 1) / 4.2) * 100)),
        );

  const velocityTier: VelocityTier =
    normalized >= 80 ? "EMERGING" : normalized >= 50 ? "RISING" : "EVERGREEN";

  return {
    velocityPerHour: Number(velocityPerHour.toFixed(2)),
    velocityScore: normalized,
    velocityTier,
    ageHours: Number(ageHours.toFixed(1)),
  };
}

export function computeEmotionalResonanceIndex(
  metrics: PostSignalMetrics,
): number {
  const views = Math.max(0, Number(metrics.views) || 0);
  const likes = Math.max(0, Number(metrics.likes) || 0);
  const comments = Math.max(0, Number(metrics.comments) || 0);
  const shares = Math.max(0, Number(metrics.shares) || 0);
  const saves = Math.max(0, Number(metrics.saves) || 0);

  const weighted = saves * 4.0 + shares * 3.5 + comments * 2.5 + likes * 1.0;
  if (views > 0) {
    return Number(((weighted / views) * 1000).toFixed(1));
  }
  // For text-first platforms without view counts (Facebook, Threads, X):
  // scale weighted engagement softly into a comparable 0..250 range
  return Number((Math.log10(weighted + 1) * 45).toFixed(1));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export interface MadOutlierItem<T> {
  item: T;
  views: number;
  ratio: number;
  madZScore: number;
  tier: OutlierTier;
}

export function detectMadOutliers<T extends { metrics: { views: number; likes?: number } }>(
  posts: T[],
  minRatio = 2.5,
): {
  baselineMedianViews: number;
  madLog: number;
  outliers: Array<MadOutlierItem<T>>;
} {
  if (posts.length === 0) {
    return { baselineMedianViews: 0, madLog: 0, outliers: [] };
  }

  const metricValues = posts.map((p) =>
    p.metrics.views > 0 ? p.metrics.views : (p.metrics.likes ?? 0) * 10,
  );
  const baselineMedianViews = Math.max(1, Math.round(median(metricValues)));

  const logValues = metricValues.map((v) => Math.log(Math.max(v, 1) + 1));
  const medLog = median(logValues);
  const absDevs = logValues.map((x) => Math.abs(x - medLog));
  const madLog = median(absDevs);
  const safeMad = Math.max(madLog, 0.18);

  const outliers: Array<MadOutlierItem<T>> = [];

  for (let i = 0; i < posts.length; i++) {
    const v = metricValues[i];
    const ratio = Number((v / baselineMedianViews).toFixed(2));
    const madZScore = Number(
      ((0.6745 * (logValues[i] - medLog)) / safeMad).toFixed(2),
    );

    let tier: OutlierTier = null;
    if (madZScore >= 3.5 || ratio >= 5.0) {
      tier = "S";
    } else if (madZScore >= 2.5 || ratio >= Math.max(3.0, minRatio)) {
      tier = "A";
    } else if (madZScore >= 1.8 || ratio >= minRatio) {
      tier = "B";
    }

    if (tier) {
      outliers.push({
        item: posts[i],
        views: v,
        ratio,
        madZScore,
        tier,
      });
    }
  }

  outliers.sort((a, b) => b.madZScore - a.madZScore || b.ratio - a.ratio);

  return {
    baselineMedianViews,
    madLog: Number(madLog.toFixed(3)),
    outliers,
  };
}

const VI_STOPWORDS = new Set([
  "la", "va", "cua", "nhung", "nhu", "mot", "cho", "khi", "khong", "duoc",
  "trong", "nguoi", "minh", "ban", "toi", "anh", "em", "nay", "kia", "thi",
  "ma", "de", "voi", "tu", "den", "da", "se", "dang", "rat", "qua", "the",
  "and", "for", "with", "that", "this", "from", "your", "have", "about",
]);

function tokenizeForCluster(text: string, hashtags: string[] = []): Set<string> {
  const normalized = `${text} ${hashtags.join(" ")}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ");

  const tokens = normalized
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !VI_STOPWORDS.has(w));

  return new Set(tokens);
}

export function matchCrossPlatformCluster(
  topicTitle: string,
  hashtags: string[],
  currentPlatform: string,
  recentTrends: Array<{
    platform: string;
    topicTitle: string;
    hashtags: unknown;
    viralMetrics?: Record<string, unknown> | null;
  }>,
): {
  clusterKey: string;
  crossPlatforms: string[];
  crossPlatformMultiplier: number;
} {
  const currentTokens = tokenizeForCluster(topicTitle, hashtags);
  const matchedPlatforms = new Set<string>([currentPlatform.toUpperCase()]);
  let matchedClusterKey: string | null = null;

  for (const trend of recentTrends) {
    const trendTags = Array.isArray(trend.hashtags)
      ? (trend.hashtags as string[])
      : [];
    const otherTokens = tokenizeForCluster(trend.topicTitle, trendTags);
    if (currentTokens.size === 0 || otherTokens.size === 0) continue;

    let intersection = 0;
    for (const tok of currentTokens) {
      if (otherTokens.has(tok)) intersection++;
    }
    const union = currentTokens.size + otherTokens.size - intersection;
    const jaccard = union > 0 ? intersection / union : 0;

    if (jaccard >= 0.32) {
      matchedPlatforms.add(trend.platform.toUpperCase());
      const existingKey = trend.viralMetrics?.clusterKey;
      if (typeof existingKey === "string" && existingKey) {
        matchedClusterKey = existingKey;
      }
    }
  }

  const fallbackKey =
    Array.from(currentTokens).slice(0, 4).sort().join("-") || "general-trend";
  const crossPlatforms = Array.from(matchedPlatforms);
  const crossPlatformMultiplier = crossPlatforms.length >= 2 ? 1.35 : 1.0;

  return {
    clusterKey: matchedClusterKey ?? fallbackKey,
    crossPlatforms,
    crossPlatformMultiplier,
  };
}

export function classifyHookArchetype(text: string): {
  hookArchetype: HookArchetype;
  recommendedDirection: string;
} {
  const lower = text.toLowerCase();
  if (/(tin nhắn|nhắn tin|block|đã xem|seen|lá thư|gửi em|gửi anh)/i.test(lower)) {
    return {
      hookArchetype: "UNSENT_LETTER",
      recommendedDirection: "TEXT_MESSAGE_DIARY",
    };
  }
  if (/(3 điều|5 điều|7 điều|những điều|bài học|cách để|đừng bao giờ)/i.test(lower)) {
    return {
      hookArchetype: "HEALING_LISTICLE",
      recommendedDirection: "LISTICLE_HEALING",
    };
  }
  if (/(chiếc áo|cây đàn|cuốn sổ|tấm ảnh|chiếc nhẫn|món quà|căn phòng cũ)/i.test(lower)) {
    return {
      hookArchetype: "NOSTALGIA_OBJECT",
      recommendedDirection: "SINGLE_OBJECT_TIMELINE",
    };
  }
  if (/(pov|góc nhìn|cảm giác khi|khoảnh khắc bạn)/i.test(lower)) {
    return {
      hookArchetype: "POV_RELATABLE",
      recommendedDirection: "POV_FIRST_PERSON",
    };
  }
  if (/(tưởng rằng|ngờ đâu|hoá ra|hóa ra|sự thật là|cuối cùng)/i.test(lower)) {
    return {
      hookArchetype: "PLOT_TWIST_OPEN",
      recommendedDirection: "CHARACTER_COMIC",
    };
  }
  return {
    hookArchetype: "CONFESSION_PAIN",
    recommendedDirection: "SYMBOLIC_ABSTRACT",
  };
}

export function computeCompositeViralScore(params: {
  velocityScore: number;
  resonanceIndex: number;
  outlierTier: OutlierTier;
  crossPlatformMultiplier: number;
}): number {
  const eriNormalized = Math.min(100, Math.round((params.resonanceIndex / 180) * 100));
  const outlierBonus =
    params.outlierTier === "S"
      ? 20
      : params.outlierTier === "A"
        ? 12
        : params.outlierTier === "B"
          ? 6
          : 0;

  const base =
    params.velocityScore * 0.45 + eriNormalized * 0.4 + outlierBonus;
  return Math.min(100, Math.round(base * params.crossPlatformMultiplier));
}
