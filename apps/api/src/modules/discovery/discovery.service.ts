import { BadRequestException, Injectable } from "@nestjs/common";
import { CollectorRegistry } from "./engine/index.js";
import {
  CollectFromRssSchema,
  CollectFromUrlsSchema,
} from "../../schemas/index.js";
import { DiscoveryCandidatesService } from "./discovery-candidates.service.js";
import { DiscoveryIngestService } from "./discovery-ingest.service.js";

@Injectable()
export class DiscoveryService {
  constructor(
    private readonly ingestService: DiscoveryIngestService,
    private readonly candidatesService: DiscoveryCandidatesService,
  ) {}

  listCandidates(params: {
    minScore?: number;
    decision?: string;
    search?: string;
    category?: string;
    sourceName?: string;
  }) {
    return this.candidatesService.listCandidates(params);
  }

  async collectFromRss(rawBody: unknown) {
    const parsed = CollectFromRssSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid RSS collection request",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const registry = new CollectorRegistry();

    let items;
    try {
      items = await registry.collect("RSS", {
        feedUrl: dto.feedUrl,
        sourceName: dto.sourceName,
        limit: dto.limit,
        language: dto.language,
        category: dto.category,
        fetchFullArticle: dto.fetchFullArticle,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : "Failed to collect RSS feed",
      );
    }

    if (items.length === 0) {
      throw new BadRequestException(
        "No valid RSS/Atom items found at the provided feed URL",
      );
    }

    return this.ingestService.ingestCollectedItems(items, {
      autoScore: dto.autoScore,
    });
  }

  async collectFromUrls(rawBody: unknown) {
    const parsed = CollectFromUrlsSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid URL collection request",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const registry = new CollectorRegistry();
    const items = await registry.collect("URLS", {
      urls: dto.urls,
      sourceName: dto.sourceName,
      language: dto.language,
      category: dto.category,
    });

    return this.ingestService.ingestCollectedItems(items, {
      autoScore: dto.autoScore,
    });
  }

  triggerScore(storyId: string) {
    return this.candidatesService.triggerScore(storyId);
  }

  decideCandidate(storyId: string, rawBody: unknown) {
    return this.candidatesService.decideCandidate(storyId, rawBody);
  }

  createManualCandidate(rawBody: unknown) {
    return this.candidatesService.createManualCandidate(rawBody);
  }

  updateCandidate(storyId: string, rawBody: unknown) {
    return this.candidatesService.updateCandidate(storyId, rawBody);
  }

  deleteCandidate(storyId: string) {
    return this.candidatesService.deleteCandidate(storyId);
  }

  reExtractCandidate(storyId: string, forceJina = false) {
    return this.candidatesService.reExtractCandidate(storyId, forceJina);
  }

  bulkAction(rawBody: unknown) {
    return this.candidatesService.bulkAction(rawBody);
  }
}
