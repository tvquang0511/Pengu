import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  CandidateDecisionSchema,
  CollectFromRssSchema,
  CollectFromUrlsSchema,
} from "@storycanvas/contracts";
import { PrismaService } from "../../database/prisma.service.js";
import { StoryAdaptationQueueService } from "../../queue/story-adaptation-queue.service.js";
import { StoryScoringQueueService } from "../../queue/story-scoring-queue.service.js";
import {
  computeContentHash,
  extractArticleFromHtml,
  parseRssOrAtomFeed,
} from "./content-normalizer.util.js";

@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger(DiscoveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scoringQueue: StoryScoringQueueService,
    private readonly adaptationQueue: StoryAdaptationQueueService,
  ) {}

  async listCandidates(params: {
    minScore?: number;
    decision?: string;
    search?: string;
  }) {
    const stories = await this.prisma.story.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        characters: true,
        comics: {
          select: { id: true, title: true, status: true },
        },
      },
    });

    const filtered = stories.filter((story) => {
      const meta = (story.metadata as Record<string, any> | null) ?? {};
      const discovery = meta.discovery;
      if (!discovery?.isCandidate) {
        return false;
      }

      if (
        params.decision &&
        params.decision !== "ALL" &&
        discovery.decision !== params.decision
      ) {
        return false;
      }

      if (typeof params.minScore === "number" && params.minScore > 0) {
        const overall = discovery.score?.overallScore ?? 0;
        if (overall < params.minScore) {
          return false;
        }
      }

      if (params.search && params.search.trim().length > 0) {
        const q = params.search.trim().toLowerCase();
        const hay = `${story.title} ${story.originalText ?? ""} ${story.sourceTitle ?? ""}`.toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }

      return true;
    });

    return filtered.sort((a, b) => {
      const scoreA =
        ((a.metadata as any)?.discovery?.score?.overallScore as number) ?? -1;
      const scoreB =
        ((b.metadata as any)?.discovery?.score?.overallScore as number) ?? -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  }

  private async ingestNormalizedCandidates(
    items: Array<{
      title: string;
      sourceUrl: string;
      sourceTitle: string;
      originalText: string;
      sourceType: "rss" | "url";
      language: string;
    }>,
    autoScore: boolean,
  ) {
    const existingStories = await this.prisma.story.findMany({
      select: {
        id: true,
        sourceUrl: true,
        metadata: true,
      },
    });

    const existingUrls = new Set(
      existingStories
        .map((s) => s.sourceUrl?.trim())
        .filter((u): u is string => Boolean(u)),
    );
    const existingHashes = new Set(
      existingStories
        .map((s) => (s.metadata as any)?.discovery?.contentHash as string)
        .filter(Boolean),
    );

    const created: any[] = [];
    let skippedDuplicates = 0;

    for (const item of items) {
      const contentHash = computeContentHash(item.originalText);
      if (
        (item.sourceUrl && existingUrls.has(item.sourceUrl)) ||
        existingHashes.has(contentHash)
      ) {
        skippedDuplicates++;
        continue;
      }

      if (item.sourceUrl) existingUrls.add(item.sourceUrl);
      existingHashes.add(contentHash);

      const story = await this.prisma.story.create({
        data: {
          title: item.title.slice(0, 500),
          sourceUrl: item.sourceUrl || null,
          sourceTitle: item.sourceTitle,
          originalText: item.originalText,
          language: item.language,
          status: "DRAFT",
          metadata: {
            discovery: {
              isCandidate: true,
              sourceType: item.sourceType,
              sourceName: item.sourceTitle,
              contentHash,
              scoringStatus: autoScore ? "QUEUED" : "IDLE",
              decision: "PENDING",
              collectedAt: new Date().toISOString(),
            },
          } as any,
        },
      });

      if (autoScore) {
        await this.scoringQueue.enqueue(story.id, "auto");
      }

      created.push(story);
    }

    return {
      collectedCount: created.length,
      skippedDuplicates,
      items: created,
    };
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
    const response = await fetch(dto.feedUrl, {
      headers: {
        "User-Agent": "StoryCanvas-ContentIntelligence/1.0",
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml",
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      throw new BadRequestException(
        `Failed to fetch RSS feed (${response.status}): ${response.statusText}`,
      );
    }

    const xml = await response.text();
    const feedItems = parseRssOrAtomFeed(xml, dto.limit);

    if (feedItems.length === 0) {
      throw new BadRequestException(
        "No valid RSS/Atom items found at the provided feed URL",
      );
    }

    const sourceName =
      dto.sourceName?.trim() || new URL(dto.feedUrl).hostname;

    return this.ingestNormalizedCandidates(
      feedItems.map((item) => ({
        title: item.title,
        sourceUrl: item.link,
        sourceTitle: sourceName,
        originalText: item.content,
        sourceType: "rss",
        language: dto.language,
      })),
      dto.autoScore,
    );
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
    const normalizedItems: Array<{
      title: string;
      sourceUrl: string;
      sourceTitle: string;
      originalText: string;
      sourceType: "url";
      language: string;
    }> = [];

    for (const url of dto.urls) {
      try {
        const res = await fetch(url, {
          headers: {
            "User-Agent": "StoryCanvas-ContentIntelligence/1.0",
          },
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) {
          this.logger.warn(`Skipping URL ${url}: HTTP ${res.status}`);
          continue;
        }
        const html = await res.text();
        const extracted = extractArticleFromHtml(html, url);
        normalizedItems.push({
          title: extracted.title,
          sourceUrl: url,
          sourceTitle: dto.sourceName?.trim() || new URL(url).hostname,
          originalText: extracted.content,
          sourceType: "url",
          language: dto.language,
        });
      } catch (error) {
        this.logger.warn(
          `Failed to fetch URL ${url}: ${(error as Error).message}`,
        );
      }
    }

    return this.ingestNormalizedCandidates(normalizedItems, dto.autoScore);
  }

  async triggerScore(storyId: string) {
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }

    const currentMeta =
      (story.metadata as Record<string, any> | null) ?? {};
    await this.prisma.story.update({
      where: { id: storyId },
      data: {
        metadata: {
          ...currentMeta,
          discovery: {
            ...(currentMeta.discovery ?? {}),
            isCandidate: true,
            scoringStatus: "QUEUED",
          },
        } as any,
      },
    });

    await this.scoringQueue.enqueue(storyId, "auto");
    return { storyId, status: "QUEUED" };
  }

  async decideCandidate(storyId: string, rawBody: unknown) {
    const parsed = CandidateDecisionSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid decision payload",
        issues: parsed.error.issues,
      });
    }

    const { decision, autoAdapt } = parsed.data;
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }

    const currentMeta =
      (story.metadata as Record<string, any> | null) ?? {};
    const currentDiscovery = currentMeta.discovery ?? {};

    const updated = await this.prisma.story.update({
      where: { id: storyId },
      data: {
        status: decision === "REJECTED" ? "ARCHIVED" : "DRAFT",
        metadata: {
          ...currentMeta,
          discovery: {
            ...currentDiscovery,
            decision,
            decidedAt: new Date().toISOString(),
          },
          ...(decision === "APPROVED" && autoAdapt
            ? {
                adaptation: {
                  ...(currentMeta.adaptation ?? {}),
                  adaptationStatus: "QUEUED",
                },
              }
            : {}),
        } as any,
      },
    });

    if (decision === "APPROVED" && autoAdapt) {
      await this.adaptationQueue.enqueue({
        storyId,
        provider: "auto",
        targetPanelCount: 12,
      });
    }

    return updated;
  }
}
