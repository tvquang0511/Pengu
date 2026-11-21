import { createHash } from "node:crypto";

export interface ParsedFeedItem {
  title: string;
  link: string;
  content: string;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

export function stripHtmlAndNormalize(raw: string): string {
  const withoutScripts = raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");
  const decoded = decodeHtmlEntities(withoutScripts);
  const withoutTags = decoded.replace(/<[^>]+>/g, " ");
  return withoutTags.replace(/\s+/g, " ").trim();
}

export function computeContentHash(text: string): string {
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  return createHash("sha256").update(normalized).digest("hex");
}

function extractTagValue(block: string, tagName: string): string {
  const regex = new RegExp(
    `<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`,
    "i",
  );
  const match = block.match(regex);
  return match ? match[1] : "";
}

export function parseRssOrAtomFeed(xml: string, limit = 10): ParsedFeedItem[] {
  const items: ParsedFeedItem[] = [];

  // RSS 2.0 <item>
  const rssItemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const itemXml of rssItemMatches.slice(0, limit)) {
    const rawTitle = extractTagValue(itemXml, "title");
    const rawLink = extractTagValue(itemXml, "link");
    const rawContent =
      extractTagValue(itemXml, "content:encoded") ||
      extractTagValue(itemXml, "description");

    const title = stripHtmlAndNormalize(rawTitle);
    const link = stripHtmlAndNormalize(rawLink);
    const content = stripHtmlAndNormalize(rawContent);

    if (title && (content || link)) {
      items.push({
        title,
        link,
        content: content || title,
      });
    }
  }

  if (items.length > 0) {
    return items;
  }

  // Atom <entry>
  const atomEntryMatches = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  for (const entryXml of atomEntryMatches.slice(0, limit)) {
    const rawTitle = extractTagValue(entryXml, "title");
    const linkMatch = entryXml.match(/<link[^>]*href=["']([^"']+)["'][^>]*>/i);
    const rawLink = linkMatch ? linkMatch[1] : extractTagValue(entryXml, "id");
    const rawContent =
      extractTagValue(entryXml, "content") ||
      extractTagValue(entryXml, "summary");

    const title = stripHtmlAndNormalize(rawTitle);
    const link = stripHtmlAndNormalize(rawLink);
    const content = stripHtmlAndNormalize(rawContent);

    if (title && (content || link)) {
      items.push({
        title,
        link,
        content: content || title,
      });
    }
  }

  return items;
}

export function extractArticleFromHtml(
  html: string,
  fallbackUrl: string,
): { title: string; content: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title =
    stripHtmlAndNormalize(titleMatch ? titleMatch[1] : "") || fallbackUrl;

  const articleMatch =
    html.match(/<article\b[\s\S]*?<\/article>/i) ||
    html.match(/<main\b[\s\S]*?<\/main>/i);
  const targetHtml = articleMatch ? articleMatch[0] : html;

  const paragraphs = Array.from(
    targetHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi),
  )
    .map((m) => stripHtmlAndNormalize(m[1]))
    .filter((p) => p.length > 20);

  const content =
    paragraphs.length > 0
      ? paragraphs.join("\n\n").slice(0, 8000)
      : stripHtmlAndNormalize(targetHtml).slice(0, 8000);

  return { title, content: content || title };
}
