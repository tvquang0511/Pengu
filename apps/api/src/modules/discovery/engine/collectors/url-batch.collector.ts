import { fetchAndExtractArticle } from "../extractors/article-extractor.js";
import type {
  CollectedItem,
  ContentCollector,
  UrlBatchCollectorConfig,
} from "../types.js";
import { cleanUrl } from "../utils/url-cleaner.js";

export class UrlBatchCollector
  implements ContentCollector<UrlBatchCollectorConfig>
{
  readonly type = "URLS" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async collect(config: UrlBatchCollectorConfig): Promise<CollectedItem[]> {
    const language = config.language ?? "vi";
    const items: CollectedItem[] = [];

    for (const url of config.urls) {
      const extracted = await fetchAndExtractArticle(url, {
        fetchImpl: this.fetchImpl,
      });

      if (!extracted) {
        continue;
      }

      let fallbackHost = url;
      try {
        fallbackHost = new URL(url).hostname;
      } catch {
        // Keep raw string
      }

      items.push({
        title: extracted.title,
        originalText: extracted.content,
        sourceUrl: url,
        cleanUrl: cleanUrl(url),
        sourceName: config.sourceName?.trim() || fallbackHost,
        sourceType: "URLS",
        language,
        category: config.category,
        metadata: {
          extractor: extracted.extractor,
        },
      });
    }

    return items;
  }
}
