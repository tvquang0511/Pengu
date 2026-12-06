import "dotenv/config";
import { randomUUID } from "node:crypto";
import pg from "pg";

const CURATED_SOURCES = [
  // --- Vietnamese RSS ---
  {
    name: "VnExpress - Tâm sự",
    type: "RSS",
    category: "tinh-yeu",
    language: "vi",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: true,
    config: { feedUrl: "https://vnexpress.net/rss/tam-su.rss", limit: 10 },
  },
  {
    name: "Ngôi Sao - Tâm sự",
    type: "RSS",
    category: "tinh-yeu",
    language: "vi",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://ngoisao.vnexpress.net/rss/tam-su.rss",
      limit: 10,
    },
  },
  {
    name: "Dân Trí - Tình yêu & Giới tính",
    type: "RSS",
    category: "tinh-yeu",
    language: "vi",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://dantri.com.vn/rss/tinh-yeu-gioi-tinh.rss",
      limit: 10,
    },
  },
  {
    name: "VnExpress - Gia đình",
    type: "RSS",
    category: "gia-dinh",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: { feedUrl: "https://vnexpress.net/rss/gia-dinh.rss", limit: 10 },
  },
  {
    name: "Ngôi Sao - Gia đình",
    type: "RSS",
    category: "gia-dinh",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://ngoisao.vnexpress.net/rss/gia-dinh.rss",
      limit: 10,
    },
  },
  {
    name: "Dân Trí - Nhịp sống trẻ",
    type: "RSS",
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://dantri.com.vn/rss/nhip-song-tre.rss",
      limit: 10,
    },
  },
  {
    name: "Thanh Niên - Đời sống",
    type: "RSS",
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: { feedUrl: "https://thanhnien.vn/rss/doi-song.rss", limit: 10 },
  },
  {
    name: "Tuổi Trẻ - Nhịp sống trẻ",
    type: "RSS",
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://tuoitre.vn/rss/nhip-song-tre.rss",
      limit: 10,
    },
  },
  {
    name: "VietNamNet - Đời sống",
    type: "RSS",
    category: "gia-dinh",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: { feedUrl: "https://vietnamnet.vn/rss/doi-song.rss", limit: 10 },
  },
  {
    name: "Kênh 14 - Đời sống",
    type: "RSS",
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: { feedUrl: "https://kenh14.vn/doi-song.rss", limit: 10 },
  },
  {
    name: "Soha - Đời sống",
    type: "RSS",
    category: "doi-thuong",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: { feedUrl: "https://soha.vn/rss/doi-song.rss", limit: 10 },
  },
  {
    name: "Phụ Nữ Online - Tâm sự",
    type: "RSS",
    category: "tinh-yeu",
    language: "vi",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: true,
    config: {
      feedUrl: "https://www.phunuonline.com.vn/rss/tam-su.rss",
      limit: 10,
    },
  },

  // --- International Reddit (Auto-localized to Vietnamese) ---
  {
    name: "Reddit - r/unsentletters (Thư chưa gửi)",
    type: "REDDIT",
    category: "tinh-yeu",
    language: "en",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "unsentletters",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 100,
      minLength: 250,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/BreakUps (Chuyện chia tay)",
    type: "REDDIT",
    category: "tinh-yeu",
    language: "en",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "BreakUps",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 150,
      minLength: 300,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/TrueOffMyChest (Bí mật giấu kín)",
    type: "REDDIT",
    category: "tinh-yeu",
    language: "en",
    isEnabled: true,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "TrueOffMyChest",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 500,
      minLength: 300,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/offmychest (Tâm sự đời thực)",
    type: "REDDIT",
    category: "gia-dinh",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "offmychest",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 300,
      minLength: 300,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/heartbreak (Hậu chia tay)",
    type: "REDDIT",
    category: "tinh-yeu",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "heartbreak",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 80,
      minLength: 250,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/ExNoContact (Im lặng sau chia tay)",
    type: "REDDIT",
    category: "tinh-yeu",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "ExNoContact",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 100,
      minLength: 250,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/LongDistance (Chuyện yêu xa)",
    type: "REDDIT",
    category: "tinh-yeu",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "LongDistance",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 150,
      minLength: 250,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/confession (Thú nhận & Twist)",
    type: "REDDIT",
    category: "doi-thuong",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "confession",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 300,
      minLength: 300,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/relationship_advice (Mâu thuẫn tình cảm)",
    type: "REDDIT",
    category: "tinh-yeu",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "relationship_advice",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 500,
      minLength: 350,
      localizeToVi: true,
    },
  },
  {
    name: "Reddit - r/wholesome (Chữa lành & Ấm áp)",
    type: "REDDIT",
    category: "doi-thuong",
    language: "en",
    isEnabled: false,
    autoScore: true,
    fetchFullArticle: false,
    config: {
      subreddit: "wholesome",
      sort: "top",
      timeRange: "week",
      limit: 10,
      minUpvotes: 500,
      minLength: 200,
      localizeToVi: true,
    },
  },
];

async function main() {
  const databaseUrl = (process.env.DATABASE_URL ?? "").trim();
  if (!databaseUrl) {
    throw new Error("Missing DATABASE_URL in environment / apps/api/.env");
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    const existingRes = await client.query(
      'SELECT name, type, config FROM discovery_sources',
    );
    const existingNames = new Set(
      existingRes.rows.map((r) => String(r.name).trim().toLowerCase()),
    );
    const existingUrls = new Set(
      existingRes.rows
        .map((r) =>
          typeof r.config?.feedUrl === "string"
            ? r.config.feedUrl.trim().toLowerCase()
            : typeof r.config?.subreddit === "string"
              ? `reddit:${r.config.subreddit.trim().toLowerCase()}`
              : null,
        )
        .filter(Boolean),
    );

    let inserted = 0;
    let skipped = 0;

    for (const src of CURATED_SOURCES) {
      const key =
        src.type === "RSS"
          ? src.config.feedUrl.trim().toLowerCase()
          : `reddit:${src.config.subreddit.trim().toLowerCase()}`;

      if (
        existingNames.has(src.name.trim().toLowerCase()) ||
        existingUrls.has(key)
      ) {
        skipped++;
        continue;
      }

      await client.query(
        `INSERT INTO discovery_sources (
          id, name, type, config, category, language,
          "isEnabled", "autoScore", "fetchFullArticle",
          "totalCollected", "createdAt", "updatedAt"
        ) VALUES ($1, $2, $3::"DiscoverySourceType", $4::jsonb, $5, $6, $7, $8, $9, 0, NOW(), NOW())`,
        [
          randomUUID(),
          src.name,
          src.type,
          JSON.stringify(src.config),
          src.category,
          src.language,
          src.isEnabled,
          src.autoScore,
          src.fetchFullArticle,
        ],
      );
      inserted++;
    }

    console.log(
      `Seeded discovery_sources: +${inserted} inserted, ${skipped} already existed (total curated: ${CURATED_SOURCES.length}).`,
    );
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
