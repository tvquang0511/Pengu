import { Injectable, Logger, Optional } from "@nestjs/common";
import {
  applyPreFilter,
  cleanUrl,
  deduplicateItems,
  type CollectedItem,
  type PreFilterOptions,
} from "./engine/index.js";
import { PrismaService } from "../../database/prisma.service.js";
import { StoryScoringQueueService } from "../../queue/story-scoring-queue.service.js";
import { CollectorSettingsService } from "./collector-settings.service.js";

export interface IngestOptions {
  autoScore: boolean;
  sourceId?: string;
  preFilter?: PreFilterOptions;
  skipSavedSettings?: boolean;
}

@Injectable()
export class DiscoveryIngestService {
  private readonly logger = new Logger(DiscoveryIngestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scoringQueue: StoryScoringQueueService,
    @Optional() private readonly settingsService?: CollectorSettingsService,
  ) {}

  async ingestCollectedItems(items: CollectedItem[], options: IngestOptions) {
    const savedSettings =
      !options.skipSavedSettings && this.settingsService
        ? await this.settingsService.getSettings()
        : null;

    const preFiltered = applyPreFilter(items, {
      minContentLength:
        options.preFilter?.minContentLength ??
        savedSettings?.minContentLength ??
        40,
      maxContentLength:
        options.preFilter?.maxContentLength ??
        savedSettings?.maxContentLength ??
        8000,
      blacklistKeywords:
        options.preFilter?.blacklistKeywords ?? savedSettings?.blacklistKeywords,
      includeKeywords:
        options.preFilter?.includeKeywords ?? savedSettings?.includeKeywords,
    });

    if (preFiltered.rejected.length > 0) {
      this.logger.debug(
        `Pre-filter rejected ${preFiltered.rejected.length}/${items.length} items`,
      );
    }

    const existingStories = await this.prisma.story.findMany({
      select: {
        id: true,
        title: true,
        sourceUrl: true,
        metadata: true,
      },
    });

    const existingCandidates = existingStories.map((story) => {
      const discovery = (story.metadata as Record<string, any> | null)
        ?.discovery;
      return {
        cleanUrl: cleanUrl(discovery?.cleanUrl ?? story.sourceUrl),
        contentHash: (discovery?.contentHash as string | undefined) ?? null,
        title: story.title,
      };
    });

    const { unique, duplicates } = deduplicateItems(
      preFiltered.accepted,
      existingCandidates,
    );

    const created: any[] = [];

    for (const item of unique) {
      const shouldLocalize =
        Boolean(item.metadata?.localizeToVi) && item.language !== "vi";

      const story = await this.prisma.story.create({
        data: {
          title: item.title.slice(0, 500),
          sourceUrl: item.cleanUrl ?? item.sourceUrl ?? null,
          sourceTitle: item.sourceName,
          originalText: item.originalText,
          language: item.language,
          status: "DRAFT",
          metadata: {
            discovery: {
              isCandidate: true,
              sourceId: options.sourceId,
              sourceType: item.sourceType,
              sourceName: item.sourceName,
              category: item.category,
              cleanUrl: item.cleanUrl,
              contentHash: item.contentHash,
              extractor: item.metadata?.extractor,
              engagementScore: item.engagementScore,
              subreddit: item.metadata?.subreddit,
              upvotes: item.metadata?.upvotes,
              numComments: item.metadata?.numComments,
              seed: item.metadata?.seed,
              localizeToVi: shouldLocalize,
              localizationStatus: shouldLocalize ? "PENDING" : "SKIPPED",
              rawOriginalTitle: shouldLocalize
                ? item.title.slice(0, 500)
                : undefined,
              rawOriginalText: shouldLocalize ? item.originalText : undefined,
              scoringStatus:
                options.autoScore || shouldLocalize ? "QUEUED" : "IDLE",
              decision: "PENDING",
              collectedAt: new Date().toISOString(),
            },
          } as any,
        },
      });

      if (options.autoScore || shouldLocalize) {
        await this.scoringQueue.enqueue(story.id, "auto");
      }

      created.push(story);
    }

    return {
      collectedCount: created.length,
      skippedDuplicates: duplicates.length,
      filteredOutCount: preFiltered.rejected.length,
      items: created,
    };
  }
}
