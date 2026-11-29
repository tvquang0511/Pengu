import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";

export interface ExtractedArticle {
  title: string;
  content: string;
  excerpt?: string;
  byline?: string;
  extractor: "readability" | "jina-reader" | "html-fallback";
}

export function stripHtml(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeParagraphs(text: string): string {
  return text
    .split(/\n+/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n\n")
    .slice(0, 12000);
}

/**
 * Extract clean article content from raw HTML using Mozilla Readability + linkedom.
 */
export function extractArticleFromHtml(
  html: string,
  url: string,
): ExtractedArticle {
  try {
    const { document } = parseHTML(html);
    const reader = new Readability(document as unknown as Document);
    const parsed = reader.parse();

    if (parsed && parsed.textContent && parsed.textContent.trim().length >= 120) {
      return {
        title: (parsed.title ?? "").trim() || url,
        content: normalizeParagraphs(parsed.textContent),
        excerpt: parsed.excerpt?.trim() || undefined,
        byline: parsed.byline?.trim() || undefined,
        extractor: "readability",
      };
    }
  } catch {
    // Fall through to lightweight regex fallback
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = stripHtml(titleMatch ? titleMatch[1] : "") || url;

  const articleMatch =
    html.match(/<article\b[\s\S]*?<\/article>/i) ||
    html.match(/<main\b[\s\S]*?<\/main>/i);
  const targetHtml = articleMatch ? articleMatch[0] : html;

  const paragraphs = Array.from(
    targetHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi),
  )
    .map((m) => stripHtml(m[1]))
    .filter((p) => p.length > 20);

  const content =
    paragraphs.length > 0
      ? paragraphs.join("\n\n").slice(0, 8000)
      : stripHtml(targetHtml).slice(0, 8000);

  return {
    title,
    content: content || title,
    extractor: "html-fallback",
  };
}

/**
 * Fetch and extract clean full-text article from a URL.
 * Uses direct HTML fetch + Readability first, with optional Jina Reader fallback.
 */
export async function fetchAndExtractArticle(
  url: string,
  options?: {
    timeoutMs?: number;
    enableJinaFallback?: boolean;
    fetchImpl?: typeof fetch;
  },
): Promise<ExtractedArticle | null> {
  const timeoutMs = options?.timeoutMs ?? 15000;
  const enableJinaFallback = options?.enableJinaFallback ?? true;
  const fetchFn = options?.fetchImpl ?? fetch;

  try {
    const res = await fetchFn(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.ok) {
      const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
      const html = await res.text();
      const trimmed = html.trimStart();
      if (
        contentType.includes("xml") ||
        trimmed.startsWith("<?xml") ||
        trimmed.startsWith("<rss")
      ) {
        return null;
      }
      const extracted = extractArticleFromHtml(html, url);
      if (extracted.content.length >= 200) {
        return extracted;
      }
    }
  } catch {
    // Fall through to Jina Reader fallback if enabled
  }

  if (!enableJinaFallback) {
    return null;
  }

  try {
    const jinaRes = await fetchFn(`https://r.jina.ai/${url}`, {
      headers: {
        Accept: "text/plain",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!jinaRes.ok) {
      return null;
    }

    const markdown = (await jinaRes.text()).trim();
    if (markdown.length < 150) {
      return null;
    }

    const titleLine = markdown.match(/^Title:\s*(.+)$/m);
    const cleanedBody = markdown
      .replace(/^Title:.*\n?/m, "")
      .replace(/^URL Source:.*\n?/m, "")
      .replace(/^Markdown Content:\s*\n?/m, "")
      .trim();

    return {
      title: titleLine ? titleLine[1].trim() : url,
      content: normalizeParagraphs(cleanedBody),
      extractor: "jina-reader",
    };
  } catch {
    return null;
  }
}
