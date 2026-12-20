import type {
  CollectedItem,
  ContentCollector,
  YoutubeCommentsCollectorConfig,
} from "../types.js";

const YOUTUBE_SPAM_PATTERNS = [
  /https?:\/\//i,
  /www\.[a-z0-9-]+\.[a-z]{2,}/i,
  /\bsub\s*chéo\b/i,
  /\bđăng\s*ký\s*kênh\b/i,
  /\bsubscribe\s+my\b/i,
  /\bcheck\s+out\s+my\s+channel\b/i,
];

export function parseYoutubeVideoId(rawInput: string): string | null {
  const input = rawInput.trim();
  if (!input) return null;

  if (/^[A-Za-z0-9_-]{11}$/.test(input)) {
    return input;
  }

  try {
    const withProtocol = /^https?:\/\//i.test(input)
      ? input
      : `https://${input}`;
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();

    if (host === "youtu.be") {
      const seg = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
      return /^[A-Za-z0-9_-]{11}$/.test(seg) ? seg : null;
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com"
    ) {
      const vParam = parsed.searchParams.get("v");
      if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) {
        return vParam;
      }

      const parts = parsed.pathname.split("/").filter(Boolean);
      if (
        (parts[0] === "shorts" ||
          parts[0] === "embed" ||
          parts[0] === "live" ||
          parts[0] === "v") &&
        parts[1] &&
        /^[A-Za-z0-9_-]{11}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    // Fallback regex scan below
  }

  const fallbackMatch = input.match(
    /(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/,
  );
  return fallbackMatch?.[1] ?? null;
}

function buildCommentStoryTitle(text: string, videoTitle?: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  const firstSentence =
    cleaned
      .split(/(?<=[.!?…])\s+/)
      .map((s) => s.trim())
      .find((s) => s.length >= 16) ?? cleaned;

  const snippet =
    firstSentence.length > 96
      ? `${firstSentence.slice(0, 93).trim()}...`
      : firstSentence;

  if (videoTitle) {
    const shortMv =
      videoTitle.length > 42 ? `${videoTitle.slice(0, 39).trim()}...` : videoTitle;
    return `${snippet} (${shortMv})`;
  }
  return snippet;
}

export class YoutubeCommentsCollector
  implements ContentCollector<YoutubeCommentsCollectorConfig>
{
  readonly type = "YOUTUBE_COMMENTS" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async collect(
    config: YoutubeCommentsCollectorConfig,
  ): Promise<CollectedItem[]> {
    const apiKey = (config.apiKey ?? process.env.YOUTUBE_API_KEY ?? "").trim();
    if (!apiKey) {
      throw new Error(
        "Thiếu YOUTUBE_API_KEY trong biến môi trường. Hãy bật YouTube Data API v3 trên Google Cloud Console để quét bình luận MV.",
      );
    }

    const rawTargets: string[] = [];
    if (typeof config.videoUrlOrId === "string" && config.videoUrlOrId.trim()) {
      rawTargets.push(
        ...config.videoUrlOrId
          .split(/[\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      );
    }
    if (Array.isArray(config.videoUrls)) {
      for (const item of config.videoUrls) {
        if (typeof item === "string" && item.trim()) {
          rawTargets.push(item.trim());
        }
      }
    }

    const videoIds = Array.from(
      new Set(
        rawTargets
          .map((raw) => parseYoutubeVideoId(raw))
          .filter((id): id is string => Boolean(id)),
      ),
    );

    if (videoIds.length === 0) {
      throw new Error(
        "Không nhận diện được Video ID từ đường dẫn YouTube đã nhập. Hãy nhập URL dạng youtube.com/watch?v=... hoặc youtu.be/...",
      );
    }

    const minLikes = Math.max(0, Number(config.minLikes ?? 20));
    const minLength = Math.max(40, Number(config.minLength ?? 120));
    const maxResults = Math.min(Math.max(Number(config.maxResults ?? 100), 10), 100);
    const language = config.language ?? "vi";
    const category = config.category ?? "tinh-yeu";

    const results: CollectedItem[] = [];

    for (const videoId of videoIds) {
      const meta = await this.fetchVideoMeta(videoId, apiKey);
      const commentsUrl = new URL(
        "https://www.googleapis.com/youtube/v3/commentThreads",
      );
      commentsUrl.searchParams.set("part", "snippet");
      commentsUrl.searchParams.set("videoId", videoId);
      commentsUrl.searchParams.set("order", "relevance");
      commentsUrl.searchParams.set("textFormat", "plainText");
      commentsUrl.searchParams.set("maxResults", String(maxResults));
      commentsUrl.searchParams.set("key", apiKey);

      const response = await this.fetchImpl(commentsUrl.toString(), {
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try {
          const errJson = (await response.json()) as {
            error?: { message?: string };
          };
          if (errJson?.error?.message) {
            detail = errJson.error.message;
          }
        } catch {
          // ignore
        }
        throw new Error(
          `YouTube Data API trả lỗi cho video ${videoId}: ${detail}`,
        );
      }

      const payload = (await response.json()) as {
        items?: Array<{
          id?: string;
          snippet?: {
            topLevelComment?: {
              id?: string;
              snippet?: {
                textDisplay?: string;
                textOriginal?: string;
                authorDisplayName?: string;
                likeCount?: number;
                publishedAt?: string;
              };
            };
          };
        }>;
      };

      const threads = Array.isArray(payload.items) ? payload.items : [];
      for (const thread of threads) {
        const comment = thread.snippet?.topLevelComment;
        const snippet = comment?.snippet;
        if (!snippet) continue;

        const rawText = (
          snippet.textOriginal ??
          snippet.textDisplay ??
          ""
        ).trim();
        if (rawText.length < minLength) continue;

        const likeCount = Number(snippet.likeCount ?? 0);
        if (likeCount < minLikes) continue;

        if (YOUTUBE_SPAM_PATTERNS.some((re) => re.test(rawText))) {
          continue;
        }

        const commentId = comment?.id ?? thread.id ?? "";
        const commentUrl = commentId
          ? `https://www.youtube.com/watch?v=${videoId}&lc=${encodeURIComponent(commentId)}`
          : `https://www.youtube.com/watch?v=${videoId}`;

        results.push({
          title: buildCommentStoryTitle(rawText, meta.videoTitle),
          originalText: rawText,
          sourceUrl: commentUrl,
          cleanUrl: commentUrl,
          sourceName:
            config.sourceName ??
            (meta.videoTitle
              ? `YouTube · ${meta.videoTitle.slice(0, 70)}`
              : `YouTube · ${videoId}`),
          sourceType: "YOUTUBE_COMMENTS",
          language,
          category,
          author: snippet.authorDisplayName ?? undefined,
          publishedAt: snippet.publishedAt ?? undefined,
          engagementScore: likeCount,
          metadata: {
            extractor: "youtube-data-api-v3",
            videoId,
            videoTitle: meta.videoTitle,
            channelTitle: meta.channelTitle,
            commentId,
            likeCount,
          },
        });
      }
    }

    return results;
  }

  private async fetchVideoMeta(
    videoId: string,
    apiKey: string,
  ): Promise<{ videoTitle?: string; channelTitle?: string }> {
    try {
      const url = new URL("https://www.googleapis.com/youtube/v3/videos");
      url.searchParams.set("part", "snippet");
      url.searchParams.set("id", videoId);
      url.searchParams.set("key", apiKey);

      const res = await this.fetchImpl(url.toString(), {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return {};

      const data = (await res.json()) as {
        items?: Array<{
          snippet?: { title?: string; channelTitle?: string };
        }>;
      };
      const first = data.items?.[0]?.snippet;
      return {
        videoTitle: first?.title?.trim(),
        channelTitle: first?.channelTitle?.trim(),
      };
    } catch {
      return {};
    }
  }
}
