import type {
  CollectedItem,
  CollectorSourceType,
  ContentCollector,
} from "../types.js";
import { RedditCollector } from "./reddit.collector.js";
import { RssCollector } from "./rss.collector.js";
import { UrlBatchCollector } from "./url-batch.collector.js";
import { YoutubeCommentsCollector } from "./youtube-comments.collector.js";
import { YoutubeTranscriptCollector } from "./youtube-transcript.collector.js";

export class CollectorRegistry {
  private readonly collectors = new Map<
    CollectorSourceType,
    ContentCollector<any>
  >();

  constructor(fetchImpl: typeof fetch = fetch) {
    this.register(new RssCollector(fetchImpl));
    this.register(new UrlBatchCollector(fetchImpl));
    this.register(new RedditCollector(fetchImpl));
    this.register(new YoutubeCommentsCollector(fetchImpl));
    this.register(new YoutubeTranscriptCollector(fetchImpl));
  }

  register<TConfig>(collector: ContentCollector<TConfig>): void {
    this.collectors.set(collector.type, collector);
  }

  has(type: CollectorSourceType): boolean {
    return this.collectors.has(type);
  }

  listSupportedTypes(): CollectorSourceType[] {
    return Array.from(this.collectors.keys());
  }

  async collect(
    type: CollectorSourceType,
    config: Record<string, unknown>,
  ): Promise<CollectedItem[]> {
    const collector = this.collectors.get(type);
    if (!collector) {
      throw new Error(
        `No content collector registered for source type "${type}"`,
      );
    }
    return collector.collect(config);
  }
}
