import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { z } from "zod";
import { StorageService } from "../../core/storage/storage.service.js";
import {
  UpdateStoryAdaptationSchema,
  type UpdateStoryAdaptationDto,
} from "../../schemas/index.js";
import { computeHeuristicDirectionRecommendations } from "../comics/directions/direction-recommender.util.js";
import { PrismaService } from "../../database/prisma.service.js";
import { StoryAdaptationQueueService } from "../../queue/story-adaptation-queue.service.js";
import { AiService } from "../ai/ai.service.js";
import { AdaptStoryInputDto } from "./dto/adapt-story-input.dto.js";
import { CreateStoryInputDto } from "./dto/create-story-input.dto.js";

@Injectable()
export class StoriesService {
  private readonly logger = new Logger(StoriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
    private readonly adaptationQueue: StoryAdaptationQueueService,
    @Optional() private readonly storage?: StorageService,
  ) {}

  getAiStatus() {
    return this.aiService.getProviderStatus();
  }

  async create(dto: CreateStoryInputDto) {
    return this.prisma.story.create({
      data: {
        title: dto.title,
        originalText: dto.originalText,
        sourceUrl: dto.sourceUrl || null,
        sourceTitle: dto.sourceTitle || null,
        language: dto.language ?? "vi",
        status: "DRAFT",
      },
    });
  }

  async findAll(query?: {
    status?: string;
    search?: string;
    language?: string;
    hasComic?: "yes" | "no";
    olderThanDays?: number;
  }) {
    const where: Record<string, any> = {};
    if (query?.status && query.status !== "ALL") {
      where.status = query.status;
    }
    if (query?.language && query.language !== "ALL") {
      where.language = query.language.toLowerCase();
    }
    if (query?.search && query.search.trim().length > 0) {
      const q = query.search.trim();
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { summary: { contains: q, mode: "insensitive" } },
      ];
    }
    if (query?.olderThanDays && query.olderThanDays > 0) {
      where.createdAt = {
        lt: new Date(Date.now() - query.olderThanDays * 24 * 60 * 60 * 1000),
      };
    }

    const list = await this.prisma.story.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        characters: true,
        comics: {
          select: {
            id: true,
            title: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (query?.hasComic === "yes") {
      return list.filter((s) => s.comics.length > 0);
    }
    if (query?.hasComic === "no") {
      return list.filter((s) => s.comics.length === 0);
    }
    return list;
  }

  async bulkAction(rawBody: unknown) {
    const schema = z.object({
      ids: z.array(z.string().uuid()).min(1).max(200),
      action: z.enum(["ARCHIVE", "UNARCHIVE", "DELETE"]),
      cascadeComics: z.boolean().optional().default(false),
      dryRun: z.boolean().optional().default(false),
    });

    const parsed = schema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Yêu cầu thao tác hàng loạt Kho truyện không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const { ids, action, cascadeComics, dryRun } = parsed.data;

    if (action === "ARCHIVE" || action === "UNARCHIVE") {
      const targetStatus = action === "ARCHIVE" ? "ARCHIVED" : "READY";
      if (dryRun) {
        const count = await this.prisma.story.count({
          where: { id: { in: ids } },
        });
        return {
          dryRun: true,
          action,
          matchedCount: count,
          affectedCount: 0,
          protectedCount: 0,
          freedAssetsCount: 0,
          freedBytes: 0,
        };
      }
      const res = await this.prisma.story.updateMany({
        where: { id: { in: ids } },
        data: { status: targetStatus },
      });
      return {
        dryRun: false,
        action,
        matchedCount: res.count,
        affectedCount: res.count,
        protectedCount: 0,
        freedAssetsCount: 0,
        freedBytes: 0,
      };
    }

    // DELETE action with safety checks
    const stories = await this.prisma.story.findMany({
      where: { id: { in: ids } },
      include: {
        comics: {
          include: {
            publishJobs: {
              where: { status: { in: ["SCHEDULED", "PUBLISHING"] } },
              select: { id: true },
            },
            versions: {
              include: {
                panels: {
                  include: {
                    assets: { select: { storageKey: true, fileSize: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    const deletableStoryIds: string[] = [];
    const deletableComicIds: string[] = [];
    const storageKeys: string[] = [];
    let freedBytes = 0;
    let protectedCount = 0;

    for (const story of stories) {
      if (story.comics.length > 0) {
        if (!cascadeComics) {
          protectedCount += 1;
          continue;
        }
        const hasScheduledPublish = story.comics.some(
          (c) => c.publishJobs.length > 0,
        );
        if (hasScheduledPublish) {
          protectedCount += 1;
          continue;
        }
        for (const c of story.comics) {
          deletableComicIds.push(c.id);
          for (const v of c.versions) {
            for (const p of v.panels) {
              for (const a of p.assets) {
                if (a.storageKey) storageKeys.push(a.storageKey);
                freedBytes += Number(a.fileSize ?? 0);
              }
            }
          }
        }
      }
      deletableStoryIds.push(story.id);
    }

    if (dryRun) {
      return {
        dryRun: true,
        action,
        matchedCount: deletableStoryIds.length,
        affectedCount: 0,
        protectedCount,
        cascadeComicsCount: deletableComicIds.length,
        freedAssetsCount: storageKeys.length,
        freedBytes,
      };
    }

    if (deletableComicIds.length > 0) {
      await this.prisma.comic.deleteMany({
        where: { id: { in: deletableComicIds } },
      });
    }

    let deletedStories = 0;
    if (deletableStoryIds.length > 0) {
      const res = await this.prisma.story.deleteMany({
        where: { id: { in: deletableStoryIds } },
      });
      deletedStories = res.count;
    }

    if (this.storage && storageKeys.length > 0) {
      for (const key of storageKeys) {
        await this.storage.deleteFile(key).catch(() => undefined);
      }
    }

    return {
      dryRun: false,
      action,
      matchedCount: deletableStoryIds.length,
      affectedCount: deletedStories,
      protectedCount,
      cascadeComicsCount: deletableComicIds.length,
      freedAssetsCount: storageKeys.length,
      freedBytes,
    };
  }

  async purgeStories(rawBody: unknown) {
    const schema = z.object({
      dryRun: z.boolean().optional().default(true),
      includeArchived: z.boolean().optional().default(false),
      draftNoComics: z.boolean().optional().default(false),
      olderThanDaysNoComics: z.number().int().min(1).max(365).optional(),
      cascadeComics: z.boolean().optional().default(false),
    });

    const parsed = schema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Tham số dọn Kho truyện không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    if (
      !dto.includeArchived &&
      !dto.draftNoComics &&
      dto.olderThanDaysNoComics === undefined
    ) {
      throw new BadRequestException(
        "Vui lòng chọn ít nhất 1 tiêu chí dọn Kho truyện.",
      );
    }

    const stories = await this.prisma.story.findMany({
      include: { comics: { select: { id: true } } },
      orderBy: { createdAt: "asc" },
    });

    const olderCutoffMs = dto.olderThanDaysNoComics
      ? Date.now() - dto.olderThanDaysNoComics * 24 * 60 * 60 * 1000
      : null;

    const matchedIds: string[] = [];
    const sampleTitles: string[] = [];

    for (const s of stories) {
      const hasComics = s.comics.length > 0;
      const checks: boolean[] = [];
      if (dto.includeArchived) checks.push(s.status === "ARCHIVED");
      if (dto.draftNoComics) checks.push(s.status === "DRAFT" && !hasComics);
      if (olderCutoffMs !== null) {
        checks.push(!hasComics && s.createdAt.getTime() < olderCutoffMs);
      }

      if (checks.some(Boolean)) {
        matchedIds.push(s.id);
        if (sampleTitles.length < 6) sampleTitles.push(s.title);
      }
    }

    if (matchedIds.length === 0) {
      return {
        dryRun: dto.dryRun,
        matchedCount: 0,
        affectedCount: 0,
        protectedCount: 0,
        freedAssetsCount: 0,
        freedBytes: 0,
        sampleTitles: [],
      };
    }

    const res = await this.bulkAction({
      ids: matchedIds.slice(0, 200),
      action: "DELETE",
      cascadeComics: dto.cascadeComics,
      dryRun: dto.dryRun,
    });

    return {
      ...res,
      sampleTitles,
    };
  }

  async findOne(id: string) {
    const story = await this.prisma.story.findUnique({
      where: { id },
      include: {
        characters: {
          orderBy: { createdAt: "asc" },
          include: {
            references: {
              orderBy: { createdAt: "desc" },
            },
          },
        },
        comics: {
          orderBy: { createdAt: "desc" },
          include: {
            artStyle: true,
            workflows: {
              orderBy: { createdAt: "desc" },
            },
          },
        },
      },
    });

    if (!story) {
      throw new NotFoundException(`Story with ID "${id}" not found`);
    }

    const meta = (story.metadata as Record<string, any> | null) ?? {};
    const existingRecs = meta.discovery?.score?.directionRecommendations;
    if (!Array.isArray(existingRecs) || existingRecs.length === 0) {
      const heuristicRecs = computeHeuristicDirectionRecommendations({
        title: story.title,
        originalText: story.originalText,
        sourceName: meta.discovery?.sourceName ?? story.sourceTitle,
      });
      return {
        ...story,
        metadata: {
          ...meta,
          directionRecommendations: heuristicRecs,
        },
      };
    }

    return {
      ...story,
      metadata: {
        ...meta,
        directionRecommendations: existingRecs,
      },
    };
  }

  async getAdaptationPrompt(id: string, dto: AdaptStoryInputDto) {
    const story = await this.findOne(id);
    const prompt = this.aiService.buildManualBridgePrompt({
      title: story.title,
      originalText: story.originalText ?? story.title,
      language: story.language,
      tone: dto.tone,
      targetPanelCount: dto.targetPanelCount ?? 12,
      direction: dto.direction,
    });

    return {
      storyId: story.id,
      direction: dto.direction ?? "CHARACTER_COMIC",
      prompt,
    };
  }

  async requestAdaptation(id: string, dto: AdaptStoryInputDto) {
    const story = await this.findOne(id);
    const currentMeta =
      (story.metadata as Record<string, unknown> | null) ?? {};

    await this.prisma.story.update({
      where: { id },
      data: {
        metadata: {
          ...currentMeta,
          adaptation: {
            ...((currentMeta.adaptation as Record<string, unknown>) ?? {}),
            ...(dto.direction ? { targetDirection: dto.direction } : {}),
            adaptationStatus: "QUEUED",
            error: null,
            updatedAt: new Date().toISOString(),
          },
        } as any,
      },
    });

    try {
      await this.adaptationQueue.enqueue({
        storyId: id,
        provider: dto.provider ?? "auto",
        tone: dto.tone,
        targetPanelCount: dto.targetPanelCount ?? 12,
        direction: dto.direction,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to enqueue adaptation";
      this.logger.error(`Failed to enqueue adapt-story for ${id}: ${message}`);

      await this.prisma.story.update({
        where: { id },
        data: {
          metadata: {
            ...currentMeta,
            adaptation: {
              ...((currentMeta.adaptation as Record<string, unknown>) ?? {}),
              adaptationStatus: "FAILED",
              error: message,
              updatedAt: new Date().toISOString(),
            },
          } as any,
        },
      });

      throw new InternalServerErrorException(
        "Failed to enqueue story adaptation job",
      );
    }

    return {
      storyId: id,
      status: "QUEUED",
    };
  }

  async updateAdaptation(id: string, rawBody: unknown) {
    const parsed = UpdateStoryAdaptationSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid adaptation payload",
        issues: parsed.error.issues,
      });
    }

    const dto: UpdateStoryAdaptationDto = parsed.data;
    const story = await this.findOne(id);
    const currentMeta =
      (story.metadata as Record<string, unknown> | null) ?? {};
    const existingAdaptation =
      (currentMeta.adaptation as Record<string, unknown> | undefined) ?? {};

    const defaultArtStyle = await this.prisma.artStyle.findFirst({
      where: { isDefault: true, isActive: true },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.story.update({
        where: { id },
        data: {
          summary: dto.summary,
          coreConflict: dto.coreConflict,
          ending: dto.ending,
          metadata: {
            ...currentMeta,
            adaptation: {
              ...existingAdaptation,
              adaptationStatus: "COMPLETED",
              ...(dto.targetDirection
                ? { targetDirection: dto.targetDirection }
                : {}),
              openingHook: dto.openingHook,
              tone: dto.tone ?? existingAdaptation.tone ?? "slice-of-life",
              recommendedPanelCount:
                dto.recommendedPanelCount ??
                existingAdaptation.recommendedPanelCount ??
                12,
              emotionalBeats: dto.emotionalBeats,
              editedByHuman: true,
              updatedAt: new Date().toISOString(),
            },
          } as any,
        },
      });

      await tx.character.deleteMany({
        where: { storyId: id },
      });

      if (dto.characters.length > 0) {
        await tx.character.createMany({
          data: dto.characters.map((ch) => ({
            storyId: id,
            artStyleId: defaultArtStyle?.id ?? null,
            name: ch.name,
            description: ch.description ?? "",
            appearance: ch.appearance as any,
            clothing: (ch.clothing ?? {}) as any,
            personality: (ch.personality ?? {}) as any,
          })),
        });
      }
    });

    return this.findOne(id);
  }

  async approveAdaptation(id: string) {
    const story = await this.findOne(id);
    if (!story.summary || !story.coreConflict || !story.ending) {
      throw new BadRequestException(
        "Story must have adaptation script (summary, coreConflict, ending) before approval",
      );
    }

    return this.prisma.story.update({
      where: { id },
      data: {
        status: "READY",
      },
      include: {
        characters: true,
      },
    });
  }
}
