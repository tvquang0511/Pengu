import { XMLParser } from "fast-xml-parser";
import {
  fetchAndExtractArticle,
  stripHtml,
} from "../extractors/article-extractor.js";
import type {
  CollectedItem,
  ContentCollector,
  RssCollectorConfig,
} from "../types.js";
import { cleanUrl } from "../utils/url-cleaner.js";

export interface ParsedRssEntry {
  title: string;
  link: string;
  content: string;
  publishedAt?: string;
}

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function readText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj["#text"] === "string") return obj["#text"];
    if (typeof obj["__cdata"] === "string") return obj["__cdata"];
  }
  return "";
}

function extractAtomLink(linkField: unknown): string {
  if (typeof linkField === "string") return linkField;
  for (const entry of asArray(linkField)) {
    if (entry && typeof entry === "object") {
      const obj = entry as Record<string, unknown>;
      if (typeof obj["@_href"] === "string") {
        return obj["@_href"];
      }
    }
  }
  return "";
}

export function parseRssOrAtomXml(xml: string, limit = 15): ParsedRssEntry[] {
  const trimmed = xml.trimStart().toLowerCase();
  if (
    trimmed.startsWith("<!doctype html") ||
    trimmed.startsWith("<html") ||
    (!trimmed.includes("<rss") &&
      !trimmed.includes("<feed") &&
      !trimmed.includes("<channel"))
  ) {
    throw new Error(
      "URL này là trang bài viết HTML chứ không phải RSS/Atom XML feed. Hãy dùng tab 'Test Link bài viết' (POST /api/v1/discovery/collect/urls) để lấy bài lẻ.",
    );
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    cdataPropName: "__cdata",
    trimValues: true,
  });

  let parsed: Record<string, any>;
  try {
    parsed = parser.parse(xml) as Record<string, any>;
  } catch (error) {
    throw new Error(
      `Không thể đọc XML RSS/Atom hợp lệ (${error instanceof Error ? error.message : "invalid XML"}). Hãy kiểm tra lại link RSS.`,
    );
  }
  const entries: ParsedRssEntry[] = [];

  // RSS 2.0
  const rssItems = asArray(parsed?.rss?.channel?.item);
  for (const item of rssItems.slice(0, limit)) {
    const title = stripHtml(readText(item.title));
    const link = stripHtml(readText(item.link));
    const rawContent =
      readText(item["content:encoded"]) ||
      readText(item.description) ||
      readText(item.summary);
    const content = stripHtml(rawContent);
    const publishedAt = readText(item.pubDate) || undefined;

    if (title && (content || link)) {
      entries.push({
        title,
        link,
        content: content || title,
        publishedAt,
      });
    }
  }

  if (entries.length > 0) {
    return entries;
  }

  // Atom
  const atomEntries = asArray(parsed?.feed?.entry);
  for (const entry of atomEntries.slice(0, limit)) {
    const title = stripHtml(readText(entry.title));
    const link = stripHtml(extractAtomLink(entry.link) || readText(entry.id));
    const rawContent = readText(entry.content) || readText(entry.summary);
    const content = stripHtml(rawContent);
    const publishedAt =
      readText(entry.published) || readText(entry.updated) || undefined;

    if (title && (content || link)) {
      entries.push({
        title,
        link,
        content: content || title,
        publishedAt,
      });
    }
  }

  return entries;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function runNext() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => runNext(),
  );
  await Promise.all(workers);
  return results;
}

export class RssCollector implements ContentCollector<RssCollectorConfig> {
  readonly type = "RSS" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async collect(config: RssCollectorConfig): Promise<CollectedItem[]> {
    const limit = config.limit ?? 15;
    const fetchFullArticle = config.fetchFullArticle ?? true;
    const fullArticleThreshold = config.fullArticleThreshold ?? 400;
    const maxConcurrency = config.maxConcurrency ?? 3;
    const language = config.language ?? "vi";

    const response = await this.fetchImpl(config.feedUrl, {
      headers: {
        "User-Agent": "StoryCanvas-ContentCollector/1.0",
        Accept:
          "application/rss+xml, application/atom+xml, application/xml, text/xml",
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch RSS feed (${response.status}): ${response.statusText}`,
      );
    }

    const xml = await response.text();
    const feedEntries = parseRssOrAtomXml(xml, limit);
    const sourceName =
      config.sourceName?.trim() || new URL(config.feedUrl).hostname;

    return mapWithConcurrency(feedEntries, maxConcurrency, async (entry) => {
      let finalTitle = entry.title;
      let finalText = entry.content;
      let extractorUsed: string = "rss-feed";

      if (
        fetchFullArticle &&
        entry.link &&
        finalText.length < fullArticleThreshold
      ) {
        const extracted = await fetchAndExtractArticle(entry.link, {
          fetchImpl: this.fetchImpl,
        });
        if (extracted && extracted.content.length > finalText.length) {
          finalText = extracted.content;
          if (extracted.title && extracted.title !== entry.link) {
            finalTitle = extracted.title;
          }
          extractorUsed = extracted.extractor;
        }
      }

      return {
        title: finalTitle,
        originalText: finalText,
        sourceUrl: entry.link || null,
        cleanUrl: cleanUrl(entry.link),
        sourceName,
        sourceType: "RSS",
        language,
        category: config.category,
        publishedAt: entry.publishedAt,
        metadata: {
          feedUrl: config.feedUrl,
          extractor: extractorUsed,
        },
      };
    });
  }
}
