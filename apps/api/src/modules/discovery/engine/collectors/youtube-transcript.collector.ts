import type {
  CollectedItem,
  ContentCollector,
  YoutubeTranscriptCollectorConfig,
} from "../types.js";
import { parseYoutubeVideoId } from "./youtube-comments.collector.js";

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

function cleanTranscriptText(segments: string[]): string {
  const joined = segments
    .map((seg) =>
      decodeHtmlEntities(seg)
        .replace(/\[(?:âm nhạc|music|vỗ tay|applause|tiếng cười)\]/gi, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);

  // Group every ~6 caption lines into readable paragraphs
  const paragraphs: string[] = [];
  let bucket: string[] = [];
  let charLen = 0;

  for (const line of joined) {
    bucket.push(line);
    charLen += line.length;
    if (bucket.length >= 6 || (charLen >= 280 && /[.!?…]$/.test(line))) {
      paragraphs.push(bucket.join(" "));
      bucket = [];
      charLen = 0;
    }
  }
  if (bucket.length > 0) {
    paragraphs.push(bucket.join(" "));
  }

  return paragraphs.join("\n\n").trim();
}

function extractPlayerResponseJson(html: string): Record<string, any> | null {
  const marker = "ytInitialPlayerResponse";
  const idx = html.indexOf(marker);
  if (idx === -1) return null;

  const braceStart = html.indexOf("{", idx);
  if (braceStart === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = braceStart; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(braceStart, i + 1)) as Record<
            string,
            any
          >;
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

export class YoutubeTranscriptCollector
  implements ContentCollector<YoutubeTranscriptCollectorConfig>
{
  readonly type = "YOUTUBE_TRANSCRIPT" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async collect(
    config: YoutubeTranscriptCollectorConfig,
  ): Promise<CollectedItem[]> {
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
      for (const u of config.videoUrls) {
        if (typeof u === "string" && u.trim()) rawTargets.push(u.trim());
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
        "Không nhận diện được Video ID từ đường dẫn YouTube Radio / Podcast đã nhập.",
      );
    }

    const preferredLang = (config.preferredLanguage ?? "vi").toLowerCase();
    const maxChars = Math.min(Math.max(Number(config.maxChars ?? 12000), 1000), 24000);
    const results: CollectedItem[] = [];

    for (const videoId of videoIds) {
      const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
      const pageRes = await this.fetchImpl(watchUrl, {
        headers: {
          "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
      });

      if (!pageRes.ok) {
        throw new Error(
          `Không tải được trang YouTube cho video ${videoId} (HTTP ${pageRes.status}).`,
        );
      }

      const html = await pageRes.text();
      const player = extractPlayerResponseJson(html);
      const tracks: Array<{
        baseUrl?: string;
        languageCode?: string;
        kind?: string;
      }> =
        player?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];

      if (!Array.isArray(tracks) || tracks.length === 0) {
        throw new Error(
          `Video YouTube ${videoId} không có phụ đề (CC / Transcript) công khai.`,
        );
      }

      const chosenTrack =
        tracks.find(
          (t) =>
            t.languageCode?.toLowerCase().startsWith(preferredLang) &&
            t.kind !== "asr",
        ) ??
        tracks.find((t) =>
          t.languageCode?.toLowerCase().startsWith(preferredLang),
        ) ??
        tracks.find((t) => t.languageCode?.toLowerCase().startsWith("vi")) ??
        tracks.find((t) => t.languageCode?.toLowerCase().startsWith("en")) ??
        tracks[0];

      if (!chosenTrack?.baseUrl) {
        throw new Error(`Không tìm thấy đường dẫn tải phụ đề cho video ${videoId}.`);
      }

      const captionUrl = chosenTrack.baseUrl.includes("fmt=")
        ? chosenTrack.baseUrl
        : `${chosenTrack.baseUrl}&fmt=json3`;

      const capRes = await this.fetchImpl(captionUrl);
      if (!capRes.ok) {
        throw new Error(
          `Tải phụ đề YouTube thất bại cho video ${videoId} (HTTP ${capRes.status}).`,
        );
      }

      const capBody = await capRes.text();
      const segments: string[] = [];

      if (capBody.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(capBody) as {
            events?: Array<{ segs?: Array<{ utf8?: string }> }>;
          };
          for (const ev of parsed.events ?? []) {
            const line = (ev.segs ?? [])
              .map((s) => s.utf8 ?? "")
              .join("")
              .trim();
            if (line) segments.push(line);
          }
        } catch {
          // fallback XML below
        }
      }

      if (segments.length === 0) {
        for (const match of capBody.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/gi)) {
          const text = match[1]?.replace(/<[^>]+>/g, "").trim();
          if (text) segments.push(text);
        }
      }

      const cleanedTranscript = cleanTranscriptText(segments).slice(0, maxChars);
      if (cleanedTranscript.length < 80) {
        continue;
      }

      const videoTitle =
        String(player?.videoDetails?.title ?? "").trim() ||
        `YouTube Radio · ${videoId}`;
      const author =
        String(player?.videoDetails?.author ?? "").trim() || undefined;
      const trackLang = (chosenTrack.languageCode ?? "vi")
        .split("-")[0]
        .toLowerCase();

      results.push({
        title: videoTitle,
        originalText: cleanedTranscript,
        sourceUrl: watchUrl,
        cleanUrl: watchUrl,
        sourceName:
          config.sourceName ??
          (author ? `YouTube Radio · ${author}` : "YouTube Radio / Podcast"),
        sourceType: "YOUTUBE_TRANSCRIPT",
        language: trackLang || config.language || "vi",
        category: config.category ?? "tinh-yeu",
        author,
        engagementScore: Number(player?.videoDetails?.viewCount ?? 0) || undefined,
        metadata: {
          extractor: "youtube-transcript",
          videoId,
          captionLanguage: chosenTrack.languageCode,
          isAutoGenerated: chosenTrack.kind === "asr",
          localizeToVi: trackLang !== "vi",
        },
      });
    }

    return results;
  }
}
