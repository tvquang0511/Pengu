export type ApifyActorTier = "BUDGET" | "PRO" | "EXPENSIVE";

export type ApifyPlatform =
  | "TIKTOK"
  | "INSTAGRAM"
  | "FACEBOOK"
  | "THREADS"
  | "TWITTER"
  | "GOOGLE_TRENDS"
  | "WEB";

export type ApifyActorStage = "SCOUT" | "ENRICH" | "BOTH";

export interface ApifyActorSpec {
  key: string;
  actorId: string;
  label: string;
  platform: ApifyPlatform;
  tier: ApifyActorTier;
  stage: ApifyActorStage;
  estimatedCostPer1k: string;
  defaultMaxItems: number;
  maxSafeItems: number;
  description: string;
  costWarning?: string;
}

export const APIFY_ACTOR_CATALOG: readonly ApifyActorSpec[] = [
  // --- TIKTOK ---
  {
    key: "tiktok_search_budget",
    actorId: "a8lETyMNCF1YNLmWZ",
    label: "TikTok Search Scraper (Rẻ · Nhanh)",
    platform: "TIKTOK",
    tier: "BUDGET",
    stage: "SCOUT",
    estimatedCostPer1k: "~$0.40 / 1k video",
    defaultMaxItems: 20,
    maxSafeItems: 40,
    description:
      "Quét nhanh diện rộng theo hashtag/từ khóa (Stage 1 Scout). Rẻ nhất, hợp chạy hàng ngày.",
  },
  {
    key: "tiktok_full_pro",
    actorId: "clockworks~tiktok-scraper",
    label: "TikTok Full Scraper (Profile + Photo Mode)",
    platform: "TIKTOK",
    tier: "PRO",
    stage: "BOTH",
    estimatedCostPer1k: "~$2.50–4.00 / 1k video",
    defaultMaxItems: 15,
    maxSafeItems: 30,
    description:
      "Lấy sâu profile đối thủ, âm thanh trending và ảnh gốc của TikTok Photo Mode (Slideshow).",
  },
  {
    key: "tiktok_comments_enrich",
    actorId: "clockworks~tiktok-comments-scraper",
    label: "TikTok Comments Miner (Stage 2)",
    platform: "TIKTOK",
    tier: "PRO",
    stage: "ENRICH",
    estimatedCostPer1k: "~$1.50–3.00 / 1k comment",
    defaultMaxItems: 30,
    maxSafeItems: 60,
    description:
      "Đào top bình luận tâm sự dưới các video TikTok nổ view (chỉ nên chạy Stage 2 cho bài điểm cao).",
  },

  // --- INSTAGRAM ---
  {
    key: "instagram_scraper_pro",
    actorId: "apify~instagram-scraper",
    label: "Instagram Scraper (Carousel & Reels)",
    platform: "INSTAGRAM",
    tier: "PRO",
    stage: "SCOUT",
    estimatedCostPer1k: "~$2.30 / 1k bài",
    defaultMaxItems: 15,
    maxSafeItems: 25,
    description:
      "Quét hashtag, profile đối thủ, bài Carousel và Reels trên Instagram.",
  },
  {
    key: "instagram_comments_enrich",
    actorId: "apify~instagram-comment-scraper",
    label: "Instagram Comment Miner (Stage 2)",
    platform: "INSTAGRAM",
    tier: "PRO",
    stage: "ENRICH",
    estimatedCostPer1k: "~$2.00 / 1k comment",
    defaultMaxItems: 30,
    maxSafeItems: 50,
    description:
      "Đào bình luận đồng cảm dưới bài Carousel/Reel viral để mở rộng góc kể chuyện.",
  },

  // --- FACEBOOK ---
  {
    key: "facebook_posts_pro",
    actorId: "apify~facebook-posts-scraper",
    label: "Facebook Page Posts (Confession)",
    platform: "FACEBOOK",
    tier: "PRO",
    stage: "SCOUT",
    estimatedCostPer1k: "~$3.00–5.00 / 1k bài",
    defaultMaxItems: 15,
    maxSafeItems: 25,
    description:
      "Quét bài Confession công khai từ các Fanpage tâm sự, đẩy thẳng về Hộp duyệt.",
  },
  {
    key: "facebook_groups_expensive",
    actorId: "apify~facebook-groups-scraper",
    label: "Facebook Public Groups (Đắt · Mạnh)",
    platform: "FACEBOOK",
    tier: "EXPENSIVE",
    stage: "SCOUT",
    estimatedCostPer1k: "~$5.00–10.00 / 1k bài",
    defaultMaxItems: 12,
    maxSafeItems: 15,
    description:
      "Săn bài từ các Group tâm sự công khai — chất lượng chuyện thật sâu hơn Fanpage rất nhiều.",
    costWarning:
      "Actor tầng EXPENSIVE (dùng Residential Proxy). Nên giới hạn tối đa 10–15 bài/lần để tránh tốn credit.",
  },
  {
    key: "facebook_comments_expensive",
    actorId: "apify~facebook-comments-scraper",
    label: "Facebook Comments Miner (Đắt · Stage 2)",
    platform: "FACEBOOK",
    tier: "EXPENSIVE",
    stage: "ENRICH",
    estimatedCostPer1k: "~$4.00–6.00 / 1k comment",
    defaultMaxItems: 25,
    maxSafeItems: 40,
    description:
      "Đào các comment kể chuyện thật dưới bài confession nhiều tương tác.",
    costWarning:
      "Actor tầng EXPENSIVE. Chỉ nên chạy Stage 2 cho các bài có tương tác rất cao.",
  },

  // --- THREADS ---
  {
    key: "threads_scraper_pro",
    actorId: "apidojo~threads-scraper",
    label: "Threads Scraper (Tâm sự Gen Z VN)",
    platform: "THREADS",
    tier: "PRO",
    stage: "SCOUT",
    estimatedCostPer1k: "~$1.50–3.00 / 1k bài",
    defaultMaxItems: 20,
    maxSafeItems: 35,
    description:
      "Mỏ vàng tâm sự ngắn & chữa lành của Gen Z Việt Nam — hợp 100% với Doodle Trừu tượng & Nhật ký tin nhắn.",
  },

  // --- X / TWITTER ---
  {
    key: "twitter_scraper_budget",
    actorId: "apidojo~tweet-scraper",
    label: "X / Twitter Thread Scraper (Rẻ)",
    platform: "TWITTER",
    tier: "BUDGET",
    stage: "SCOUT",
    estimatedCostPer1k: "~$0.40–1.00 / 1k tweet",
    defaultMaxItems: 20,
    maxSafeItems: 40,
    description:
      "Săn thread kể chuyện quốc tế, tâm lý học, healing quotes để dịch song ngữ.",
  },

  // --- GOOGLE TRENDS ---
  {
    key: "google_trends_budget",
    actorId: "apify~google-trends-scraper",
    label: "Google Trends Realtime VN (Rẻ)",
    platform: "GOOGLE_TRENDS",
    tier: "BUDGET",
    stage: "SCOUT",
    estimatedCostPer1k: "~$0.50 / 1k truy vấn",
    defaultMaxItems: 15,
    maxSafeItems: 25,
    description:
      "Bắt sóng từ khóa nóng tại Việt Nam trước khi bùng lên TikTok 24–48 giờ.",
  },

  // --- ANTI-BOT DEEP WEB ---
  {
    key: "website_crawler_expensive",
    actorId: "apify~website-content-crawler",
    label: "Deep Web Anti-Bot Crawler (Rất đắt)",
    platform: "WEB",
    tier: "EXPENSIVE",
    stage: "BOTH",
    estimatedCostPer1k: "~$8.00–15.00 / 1k trang",
    defaultMaxItems: 5,
    maxSafeItems: 10,
    description:
      "Playwright + Residential Proxy vượt tường Cloudflare cho diễn đàn/blog mà Readability/Jina không cào được.",
    costWarning:
      "Actor RẤT ĐẮT (chạy headless browser + proxy). Chỉ dùng cho tối đa 5–10 URL khó cào.",
  },
];

export function findActorByIdOrKey(actorIdOrKey?: string): ApifyActorSpec | undefined {
  const q = (actorIdOrKey ?? "").trim();
  if (!q) return undefined;
  const normalized = q.replace(/\//g, "~");
  return APIFY_ACTOR_CATALOG.find(
    (a) => a.key === q || a.actorId === q || a.actorId === normalized,
  );
}

export function getDefaultActorForPlatform(
  platform: ApifyPlatform,
  stage: "SCOUT" | "ENRICH" = "SCOUT",
): ApifyActorSpec {
  const exact = APIFY_ACTOR_CATALOG.find(
    (a) =>
      a.platform === platform && (a.stage === stage || a.stage === "BOTH"),
  );
  if (exact) return exact;
  return (
    APIFY_ACTOR_CATALOG.find((a) => a.platform === platform) ??
    APIFY_ACTOR_CATALOG[0]
  );
}

export function getEnrichCommentActor(
  platform: string,
): ApifyActorSpec | null {
  const upper = platform.toUpperCase();
  if (upper === "TIKTOK") {
    return findActorByIdOrKey("tiktok_comments_enrich") ?? null;
  }
  if (upper === "INSTAGRAM") {
    return findActorByIdOrKey("instagram_comments_enrich") ?? null;
  }
  if (upper === "FACEBOOK") {
    return findActorByIdOrKey("facebook_comments_expensive") ?? null;
  }
  return null;
}
