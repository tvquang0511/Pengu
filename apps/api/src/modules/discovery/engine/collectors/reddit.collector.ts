import { stripHtml } from "../extractors/article-extractor.js";
import type {
  CollectedItem,
  ContentCollector,
  RedditCollectorConfig,
} from "../types.js";
import { cleanUrl } from "../utils/url-cleaner.js";
import { parseRssOrAtomXml } from "./rss.collector.js";

interface RedditListingChild {
  data?: {
    id?: string;
    title?: string;
    selftext?: string;
    is_self?: boolean;
    stickied?: boolean;
    over_18?: boolean;
    ups?: number;
    score?: number;
    num_comments?: number;
    author?: string;
    permalink?: string;
    url?: string;
    created_utc?: number;
    subreddit?: string;
  };
}

interface RedditListingResponse {
  data?: {
    children?: RedditListingChild[];
  };
}

const REDDIT_USER_AGENT =
  "PenguStoryCollector/1.0 (+https://pengu.io.vn; educational comic discovery)";

function normalizeSubreddit(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(?:www\.|old\.)?reddit\.com\/r\//i, "")
    .replace(/^\/?r\//i, "")
    .replace(/\/.*$/, "")
    .trim();
}

function cleanRedditSelfText(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x200B;/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isRemovedText(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return (
    !lower ||
    lower === "[removed]" ||
    lower === "[deleted]" ||
    lower.startsWith("[removed]")
  );
}

export class RedditCollector implements ContentCollector<RedditCollectorConfig> {
  readonly type = "REDDIT" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async collect(config: RedditCollectorConfig): Promise<CollectedItem[]> {
    const subreddit = normalizeSubreddit(config.subreddit ?? "");
    if (!subreddit) {
      throw new Error("Thiếu tên subreddit hợp lệ (ví dụ: unsentletters).");
    }

    const sort = config.sort ?? "top";
    const timeRange = config.timeRange ?? "week";
    const limit = Math.min(Math.max(config.limit ?? 15, 1), 50);
    const minUpvotes = Math.max(config.minUpvotes ?? 100, 0);
    const minLength = Math.max(config.minLength ?? 250, 40);
    const includeNsfw = config.includeNsfw ?? false;
    const localizeToVi = config.localizeToVi ?? true;
    const sourceName = config.sourceName?.trim() || `r/${subreddit}`;
    const language = config.language?.trim() || "en";
    const category = config.category?.trim() || "tinh-yeu";

    const query =
      sort === "top"
        ? `t=${encodeURIComponent(timeRange)}&limit=${limit}&raw_json=1`
        : `limit=${limit}&raw_json=1`;

    const jsonUrls = [
      `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/${sort}.json?${query}`,
      `https://old.reddit.com/r/${encodeURIComponent(subreddit)}/${sort}.json?${query}`,
    ];

    let lastStatus = 0;
    for (const url of jsonUrls) {
      try {
        const res = await this.fetchImpl(url, {
          headers: {
            "User-Agent": REDDIT_USER_AGENT,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(15_000),
        });

        lastStatus = res.status;
        if (!res.ok) {
          continue;
        }

        const payload = (await res.json()) as RedditListingResponse;
        const children = payload?.data?.children ?? [];
        const items: CollectedItem[] = [];

        for (const child of children) {
          const post = child?.data;
          if (!post) continue;
          if (post.stickied) continue;
          if (!includeNsfw && post.over_18) continue;
          if (post.is_self === false) continue;

          const title = cleanRedditSelfText(post.title ?? "");
          const body = cleanRedditSelfText(post.selftext ?? "");
          if (!title || isRemovedText(body)) continue;
          if (body.length < minLength) continue;

          const upvotes = Number(post.ups ?? post.score ?? 0);
          if (upvotes < minUpvotes) continue;

          const permalink = post.permalink
            ? `https://www.reddit.com${post.permalink}`
            : post.url ?? null;

          items.push({
            title,
            originalText: body.slice(0, 8000),
            sourceUrl: permalink,
            cleanUrl: cleanUrl(permalink),
            sourceName,
            sourceType: "REDDIT",
            language,
            category,
            author: post.author ? `u/${post.author}` : undefined,
            publishedAt: post.created_utc
              ? new Date(post.created_utc * 1000).toISOString()
              : undefined,
            engagementScore: upvotes,
            metadata: {
              extractor: "reddit-json",
              subreddit,
              redditPostId: post.id,
              upvotes,
              numComments: post.num_comments ?? 0,
              localizeToVi,
            },
          });
        }

        return items;
      } catch {
        // Try next mirror or RSS fallback
      }
    }

    // Fallback to Reddit public Atom RSS if JSON endpoint is rate-limited/blocked on cloud IP
    const rssQuery =
      sort === "top"
        ? `t=${encodeURIComponent(timeRange)}&limit=${limit}`
        : `limit=${limit}`;
    const rssUrl = `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/${sort}/.rss?${rssQuery}`;

    const rssRes = await this.fetchImpl(rssUrl, {
      headers: {
        "User-Agent": REDDIT_USER_AGENT,
        Accept: "application/atom+xml, application/xml, text/xml",
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (!rssRes.ok) {
      throw new Error(
        `Reddit trả về HTTP ${lastStatus || rssRes.status} cho r/${subreddit}. Vui lòng thử lại sau.`,
      );
    }

    const xml = await rssRes.text();
    const entries = parseRssOrAtomXml(xml, limit);
    const fallbackItems: CollectedItem[] = [];

    for (const entry of entries) {
      const cleaned = stripHtml(entry.content)
        .replace(/submitted by\s+\/u\/\S+\s*\[link\]\s*\[comments\]/gi, "")
        .trim();
      if (isRemovedText(cleaned) || cleaned.length < minLength) continue;

      fallbackItems.push({
        title: entry.title,
        originalText: cleaned.slice(0, 8000),
        sourceUrl: entry.link || null,
        cleanUrl: cleanUrl(entry.link),
        sourceName,
        sourceType: "REDDIT",
        language,
        category,
        publishedAt: entry.publishedAt,
        metadata: {
          extractor: "reddit-rss-fallback",
          subreddit,
          localizeToVi,
        },
      });
    }

    return fallbackItems;
  }
}
