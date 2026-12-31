import { BadRequestException, Injectable, Optional } from "@nestjs/common";
import { z } from "zod";
import {
  CollectorRegistry,
  getSeedMatrixCatalog,
  pickSeedCombinations,
  type CollectedItem,
} from "./engine/index.js";
import { PrismaService } from "../../database/prisma.service.js";
import {
  CollectFromRssSchema,
  CollectFromUrlsSchema,
} from "../../schemas/index.js";
import { AiService } from "../ai/ai.service.js";
import { DiscoveryCandidatesService } from "./discovery-candidates.service.js";
import { DiscoveryIngestService } from "./discovery-ingest.service.js";

const CollectFromRedditSchema = z.object({
  subreddit: z.string().min(1).max(120),
  sort: z.enum(["top", "hot", "new"]).optional().default("top"),
  timeRange: z
    .enum(["day", "week", "month", "year", "all"])
    .optional()
    .default("week"),
  limit: z.coerce.number().int().min(1).max(50).optional().default(12),
  minUpvotes: z.coerce.number().int().min(0).optional().default(100),
  minLength: z.coerce.number().int().min(40).optional().default(250),
  localizeToVi: z.boolean().optional().default(true),
  autoScore: z.boolean().optional().default(true),
  category: z.string().max(80).optional().default("tinh-yeu"),
  sourceName: z.string().max(150).optional(),
});

const CollectFromYoutubeCommentsSchema = z.object({
  videoUrlOrId: z.string().min(3).max(1000).optional(),
  videoUrls: z.array(z.string().min(3).max(500)).max(10).optional(),
  minLikes: z.coerce.number().int().min(0).optional().default(20),
  minLength: z.coerce.number().int().min(40).optional().default(120),
  maxResults: z.coerce.number().int().min(10).max(100).optional().default(100),
  autoScore: z.boolean().optional().default(true),
  language: z.string().max(10).optional().default("vi"),
  category: z.string().max(80).optional().default("tinh-yeu"),
  sourceName: z.string().max(150).optional(),
});

const CollectFromYoutubeTranscriptSchema = z.object({
  videoUrlOrId: z.string().min(3).max(1000).optional(),
  videoUrls: z.array(z.string().min(3).max(500)).max(5).optional(),
  preferredLanguage: z.string().max(10).optional().default("vi"),
  maxChars: z.coerce.number().int().min(1000).max(24000).optional().default(12000),
  autoScore: z.boolean().optional().default(true),
  category: z.string().max(80).optional().default("tinh-yeu"),
  sourceName: z.string().max(150).optional(),
});

const GenerateFromSeedsSchema = z.object({
  count: z.coerce.number().int().min(1).max(5).optional().default(1),
  characterPairId: z.string().optional(),
  adversityId: z.string().optional(),
  visualAnchorId: z.string().optional(),
  endingToneId: z.string().optional(),
  customNote: z.string().max(500).optional(),
  autoScore: z.boolean().optional().default(true),
  provider: z
    .enum(["auto", "gemini", "openai", "fallback"])
    .optional()
    .default("auto"),
});

@Injectable()
export class DiscoveryService {
  constructor(
    private readonly ingestService: DiscoveryIngestService,
    private readonly candidatesService: DiscoveryCandidatesService,
    @Optional() private readonly aiService?: AiService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  listCandidates(params: {
    minScore?: number;
    maxScore?: number;
    decision?: string;
    search?: string;
    category?: string;
    sourceName?: string;
    olderThanDays?: number;
    maxChars?: number;
    unscoredOnly?: boolean;
    hasComic?: "yes" | "no";
  }) {
    return this.candidatesService.listCandidates(params);
  }

  purgeCandidates(rawBody: unknown) {
    return this.candidatesService.purgeCandidates(rawBody);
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

  async collectFromReddit(rawBody: unknown) {
    const parsed = CollectFromRedditSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid Reddit collection request",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const registry = new CollectorRegistry();

    let items: CollectedItem[];
    try {
      items = await registry.collect("REDDIT", {
        subreddit: dto.subreddit,
        sort: dto.sort,
        timeRange: dto.timeRange,
        limit: dto.limit,
        minUpvotes: dto.minUpvotes,
        minLength: dto.minLength,
        localizeToVi: dto.localizeToVi,
        category: dto.category,
        sourceName: dto.sourceName,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : "Failed to collect from Reddit",
      );
    }

    if (items.length === 0) {
      throw new BadRequestException(
        `Không tìm thấy bài tự sự phù hợp từ r/${dto.subreddit} (hãy thử hạ mốc Upvote tối thiểu hoặc chọn khoảng thời gian rộng hơn).`,
      );
    }

    return this.ingestService.ingestCollectedItems(items, {
      autoScore: dto.autoScore,
    });
  }

  async collectFromYoutubeComments(rawBody: unknown) {
    const parsed = CollectFromYoutubeCommentsSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid YouTube comments collection request",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    if (!dto.videoUrlOrId && (!dto.videoUrls || dto.videoUrls.length === 0)) {
      throw new BadRequestException(
        "Cần truyền videoUrlOrId hoặc danh sách videoUrls của MV YouTube.",
      );
    }

    const registry = new CollectorRegistry();
    let items: CollectedItem[];
    try {
      items = await registry.collect("YOUTUBE_COMMENTS", {
        videoUrlOrId: dto.videoUrlOrId,
        videoUrls: dto.videoUrls,
        minLikes: dto.minLikes,
        minLength: dto.minLength,
        maxResults: dto.maxResults,
        language: dto.language,
        category: dto.category,
        sourceName: dto.sourceName,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : "Không thể quét bình luận YouTube",
      );
    }

    if (items.length === 0) {
      throw new BadRequestException(
        "Không tìm thấy bình luận kể chuyện nào đạt ngưỡng Like và độ dài yêu cầu trên MV này (hãy thử giảm Min Likes hoặc Min ký tự).",
      );
    }

    return this.ingestService.ingestCollectedItems(items, {
      autoScore: dto.autoScore,
      preFilter: { minContentLength: dto.minLength },
    });
  }

  async collectFromYoutubeTranscript(rawBody: unknown) {
    const parsed = CollectFromYoutubeTranscriptSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid YouTube transcript collection request",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    if (!dto.videoUrlOrId && (!dto.videoUrls || dto.videoUrls.length === 0)) {
      throw new BadRequestException(
        "Cần truyền videoUrlOrId hoặc danh sách videoUrls của video Radio / Podcast YouTube.",
      );
    }

    const registry = new CollectorRegistry();
    let items: CollectedItem[];
    try {
      items = await registry.collect("YOUTUBE_TRANSCRIPT", {
        videoUrlOrId: dto.videoUrlOrId,
        videoUrls: dto.videoUrls,
        preferredLanguage: dto.preferredLanguage,
        maxChars: dto.maxChars,
        category: dto.category,
        sourceName: dto.sourceName,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : "Không thể bóc phụ đề YouTube Radio",
      );
    }

    if (items.length === 0) {
      throw new BadRequestException(
        "Không bóc được phụ đề hợp lệ từ video YouTube đã nhập.",
      );
    }

    return this.ingestService.ingestCollectedItems(items, {
      autoScore: dto.autoScore,
      skipSavedSettings: true,
      preFilter: { minContentLength: 80, maxContentLength: 24000 },
    });
  }

  getSeedMatrix() {
    return getSeedMatrixCatalog();
  }

  private async getUsedSeedKeys(): Promise<string[]> {
    if (!this.prisma) return [];
    const stories = await this.prisma.story.findMany({
      select: { metadata: true },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    const keys: string[] = [];
    for (const s of stories) {
      const key = (s.metadata as Record<string, any> | null)?.discovery?.seed
        ?.seedKey;
      if (typeof key === "string") keys.push(key);
    }
    return keys;
  }

  async buildSeedPrompt(rawBody: unknown) {
    if (!this.aiService) {
      throw new BadRequestException("AiService is not available");
    }
    const parsed = GenerateFromSeedsSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid seed prompt request",
        issues: parsed.error.issues,
      });
    }
    const dto = parsed.data;
    const usedKeys = await this.getUsedSeedKeys();
    const [seed] = pickSeedCombinations(
      1,
      {
        characterPairId: dto.characterPairId,
        adversityId: dto.adversityId,
        visualAnchorId: dto.visualAnchorId,
        endingToneId: dto.endingToneId,
      },
      usedKeys,
    );

    const prompt = this.aiService.buildManualSeedPrompt({
      characterPair: seed.characterPair.description,
      adversity: seed.adversity.description,
      visualAnchor: seed.visualAnchor.description,
      endingToneLabel: seed.endingTone.label,
      endingToneInstruction: seed.endingTone.instruction,
      customNote: dto.customNote,
    });

    return { seed, prompt };
  }

  async generateFromSeeds(rawBody: unknown) {
    if (!this.aiService) {
      throw new BadRequestException("AiService is not available");
    }
    const parsed = GenerateFromSeedsSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid seed generation request",
        issues: parsed.error.issues,
      });
    }
    const dto = parsed.data;
    const usedKeys = await this.getUsedSeedKeys();
    const seeds = pickSeedCombinations(
      dto.count,
      {
        characterPairId: dto.characterPairId,
        adversityId: dto.adversityId,
        visualAnchorId: dto.visualAnchorId,
        endingToneId: dto.endingToneId,
      },
      usedKeys,
    );

    const items: CollectedItem[] = [];
    for (const seed of seeds) {
      const generated = await this.aiService.generateStoryFromSeed(
        {
          characterPair: seed.characterPair.description,
          adversity: seed.adversity.description,
          visualAnchor: seed.visualAnchor.description,
          endingToneLabel: seed.endingTone.label,
          endingToneInstruction: seed.endingTone.instruction,
          customNote: dto.customNote,
        },
        dto.provider,
      );

      items.push({
        title: generated.result.title,
        originalText: generated.result.storyText,
        sourceUrl: null,
        cleanUrl: null,
        sourceName: `Seed Studio · ${seed.endingTone.label}`,
        sourceType: "SEED_MATRIX",
        language: "vi",
        category: "tinh-yeu",
        metadata: {
          extractor: `seed-matrix:${generated.telemetry.provider}`,
          seed: {
            seedKey: seed.seedKey,
            characterPair: seed.characterPair.label,
            adversity: seed.adversity.label,
            visualAnchor: seed.visualAnchor.label,
            endingTone: seed.endingTone.label,
            suggestedHook: generated.result.suggestedHook,
          },
        },
      });
    }

    return this.ingestService.ingestCollectedItems(items, {
      autoScore: dto.autoScore,
      skipSavedSettings: true,
      preFilter: { minContentLength: 80 },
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

  getCandidateLocalizationPrompt(storyId: string) {
    return this.candidatesService.getLocalizationPrompt(storyId);
  }

  localizeCandidate(storyId: string, rawBody: unknown) {
    return this.candidatesService.localizeCandidate(storyId, rawBody);
  }

  updateCandidateLocalization(storyId: string, rawBody: unknown) {
    return this.candidatesService.updateCandidateLocalization(storyId, rawBody);
  }

  bulkAction(rawBody: unknown) {
    return this.candidatesService.bulkAction(rawBody);
  }
}
