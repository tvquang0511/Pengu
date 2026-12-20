import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from "@nestjs/common";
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

  async findAll() {
    return this.prisma.story.findMany({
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
