import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { UpdateStoryboardPanelsSchema } from "../../schemas/index.js";
import { PrismaService } from "../../database/prisma.service.js";
import { ComicQueueService } from "../../queue/comic-queue.service.js";
import { AiService } from "../ai/ai.service.js";
import {
  CreateComicInputDto,
  CreateComicVersionInputDto,
} from "./dto/create-comic-input.dto.js";

@Injectable()
export class ComicsService {
  private readonly logger = new Logger(ComicsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly comicQueueService: ComicQueueService,
    private readonly aiService: AiService,
  ) {}

  async create(dto: CreateComicInputDto) {
    const story = await this.prisma.story.findUnique({
      where: { id: dto.storyId },
    });

    if (!story) {
      throw new NotFoundException(`Story with ID "${dto.storyId}" not found`);
    }

    let artStyle = dto.artStyleId
      ? await this.prisma.artStyle.findUnique({
          where: { id: dto.artStyleId },
        })
      : await this.prisma.artStyle.findFirst({
          where: { isDefault: true, isActive: true },
        });

    if (!artStyle && !dto.artStyleId) {
      await this.prisma.ensureDefaultArtStyle();
      artStyle = await this.prisma.artStyle.findFirst({
        where: { isActive: true },
      });
    }

    if (!artStyle) {
      throw new NotFoundException(
        dto.artStyleId
          ? `ArtStyle with ID "${dto.artStyleId}" not found`
          : "No active ArtStyle available",
      );
    }

    const targetPanelCount = dto.targetPanelCount ?? 12;
    const provider = dto.provider ?? "auto";
    const comicTitle =
      dto.title ?? `${story.title} (Comic ${targetPanelCount} khung)`;

    const { comic, workflow } = await this.prisma.$transaction(async (tx) => {
      const createdComic = await tx.comic.create({
        data: {
          storyId: story.id,
          artStyleId: artStyle.id,
          title: comicTitle,
          status: "QUEUED",
        },
      });

      const createdWorkflow = await tx.workflowRun.create({
        data: {
          comicId: createdComic.id,
          status: "PENDING",
          currentStep: "QUEUED",
          input: {
            storyId: story.id,
            artStyleId: artStyle.id,
            targetPanelCount,
            provider,
          },
        },
      });

      return { comic: createdComic, workflow: createdWorkflow };
    });

    try {
      await this.comicQueueService.enqueue(
        comic.id,
        workflow.id,
        targetPanelCount,
        provider,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to enqueue job";
      this.logger.error(
        `Failed to enqueue workflow ${workflow.id} for comic ${comic.id}: ${errorMessage}`,
      );

      await this.prisma.$transaction([
        this.prisma.workflowRun.update({
          where: { id: workflow.id },
          data: {
            status: "FAILED",
            currentStep: "ENQUEUE_FAILED",
            error: `Queue enqueue error: ${errorMessage}`,
            completedAt: new Date(),
          },
        }),
        this.prisma.comic.update({
          where: { id: comic.id },
          data: {
            status: "FAILED",
          },
        }),
      ]);

      throw new InternalServerErrorException(
        "Comic created but failed to enqueue generation workflow",
      );
    }

    return {
      comicId: comic.id,
      workflowId: workflow.id,
      status: "QUEUED",
    };
  }

  async createNewVersion(comicId: string, dto: CreateComicVersionInputDto) {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
    });

    if (!comic) {
      throw new NotFoundException(`Comic with ID "${comicId}" not found`);
    }

    const targetPanelCount = dto.targetPanelCount ?? 12;
    const provider = dto.provider ?? "auto";

    const workflow = await this.prisma.$transaction(async (tx) => {
      await tx.comic.update({
        where: { id: comicId },
        data: { status: "QUEUED" },
      });

      return tx.workflowRun.create({
        data: {
          comicId,
          status: "PENDING",
          currentStep: "QUEUED",
          input: {
            comicId,
            targetPanelCount,
            provider,
            newVersion: true,
          },
        },
      });
    });

    try {
      await this.comicQueueService.enqueue(
        comicId,
        workflow.id,
        targetPanelCount,
        provider,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to enqueue job";
      await this.prisma.$transaction([
        this.prisma.workflowRun.update({
          where: { id: workflow.id },
          data: {
            status: "FAILED",
            currentStep: "ENQUEUE_FAILED",
            error: errorMessage,
            completedAt: new Date(),
          },
        }),
        this.prisma.comic.update({
          where: { id: comicId },
          data: { status: "FAILED" },
        }),
      ]);
      throw new InternalServerErrorException(
        "Failed to enqueue new comic version workflow",
      );
    }

    return {
      comicId,
      workflowId: workflow.id,
      status: "QUEUED",
    };
  }

  async getStoryboardPrompt(comicId: string, targetPanelCount = 12) {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
      include: {
        story: {
          include: { characters: true },
        },
        artStyle: true,
      },
    });

    if (!comic) {
      throw new NotFoundException(`Comic with ID "${comicId}" not found`);
    }

    const storyMeta =
      (comic.story.metadata as Record<string, any> | null) ?? {};
    const adaptation = storyMeta.adaptation ?? {};

    const prompt = this.aiService.buildManualStoryboardPrompt({
      title: comic.story.title,
      originalText: comic.story.originalText ?? comic.story.title,
      summary: comic.story.summary,
      coreConflict: comic.story.coreConflict,
      ending: comic.story.ending,
      openingHook: adaptation.openingHook,
      language: comic.story.language,
      targetPanelCount,
      artStyleName: comic.artStyle.name,
      characters: comic.story.characters.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
      })),
    });

    return {
      comicId,
      prompt,
    };
  }

  async updateVersionPanels(
    comicId: string,
    versionId: string,
    rawBody: unknown,
  ) {
    const parsed = UpdateStoryboardPanelsSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid storyboard panels payload",
        issues: parsed.error.issues,
      });
    }

    const version = await this.prisma.comicVersion.findUnique({
      where: { id: versionId },
      include: {
        comic: {
          include: {
            story: {
              include: { characters: true },
            },
          },
        },
      },
    });

    if (!version || version.comicId !== comicId) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${comicId}"`,
      );
    }

    const dto = parsed.data;
    const sortedPanels = [...dto.panels]
      .sort((a, b) => a.panelNumber - b.panelNumber)
      .map((p, idx) => ({ ...p, panelNumber: idx + 1 }));

    const characterById = new Map(
      version.comic.story.characters.map((c) => [c.id, c]),
    );
    const characterByName = new Map(
      version.comic.story.characters.map((c) => [
        c.name.trim().toLowerCase(),
        c,
      ]),
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.panel.deleteMany({
        where: { comicVersionId: versionId },
      });

      await tx.comicVersion.update({
        where: { id: versionId },
        data: {
          layoutType: dto.layoutType ?? version.layoutType,
          totalPanels: sortedPanels.length,
        },
      });

      for (const panelDraft of sortedPanels) {
        const panel = await tx.panel.create({
          data: {
            comicVersionId: versionId,
            panelNumber: panelDraft.panelNumber,
            sceneDescription: panelDraft.sceneDescription,
            actionDescription: panelDraft.actionDescription ?? "",
            expressionDescription: panelDraft.expressionDescription ?? "",
            cameraAngle: panelDraft.cameraAngle ?? "MEDIUM_SHOT",
            background: panelDraft.background ?? "",
            narration: panelDraft.narration ?? null,
            dialogue: panelDraft.dialogue as any,
            status: "PENDING",
          },
        });

        const linkedIds = new Set<string>();
        for (const ch of panelDraft.characters ?? []) {
          const matched =
            (ch.characterId && characterById.get(ch.characterId)) ||
            (ch.characterName &&
              characterByName.get(ch.characterName.trim().toLowerCase()));
          if (matched && !linkedIds.has(matched.id)) {
            linkedIds.add(matched.id);
            await tx.panelCharacter.create({
              data: {
                panelId: panel.id,
                characterId: matched.id,
                action: ch.action ?? null,
                expression: ch.expression ?? null,
              },
            });
          }
        }
      }
    });

    return this.findOne(comicId);
  }

  async approveStoryboardVersion(comicId: string, versionId: string) {
    const version = await this.prisma.comicVersion.findUnique({
      where: { id: versionId },
      include: { panels: true },
    });

    if (!version || version.comicId !== comicId) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${comicId}"`,
      );
    }

    if (version.panels.length === 0) {
      throw new BadRequestException(
        "Cannot approve an empty storyboard version",
      );
    }

    await this.prisma.panel.updateMany({
      where: { comicVersionId: versionId },
      data: { status: "APPROVED" },
    });

    return this.findOne(comicId);
  }

  async approveComic(comicId: string) {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
    });

    if (!comic) {
      throw new NotFoundException(`Comic with ID "${comicId}" not found`);
    }

    await this.prisma.comic.update({
      where: { id: comicId },
      data: { status: "APPROVED" },
    });

    return this.findOne(comicId);
  }

  async findAll() {
    return this.prisma.comic.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        story: {
          select: {
            id: true,
            title: true,
            language: true,
          },
        },
        artStyle: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        workflows: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          select: {
            id: true,
            versionNumber: true,
            totalPanels: true,
            layoutType: true,
          },
        },
      },
    });
  }

  async findOne(id: string) {
    const comic = await this.prisma.comic.findUnique({
      where: { id },
      include: {
        story: {
          include: {
            characters: true,
          },
        },
        artStyle: true,
        workflows: {
          orderBy: { createdAt: "desc" },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          include: {
            panels: {
              orderBy: { panelNumber: "asc" },
              include: {
                characters: {
                  include: {
                    character: true,
                  },
                },
                assets: {
                  orderBy: { createdAt: "desc" },
                  select: {
                    id: true,
                    type: true,
                    storageKey: true,
                    mimeType: true,
                    width: true,
                    height: true,
                    isSelected: true,
                    metadata: true,
                    createdAt: true,
                  },
                },
                generationJobs: {
                  orderBy: { createdAt: "desc" },
                  select: {
                    id: true,
                    provider: true,
                    modelName: true,
                    status: true,
                    attemptNumber: true,
                    estimatedCost: true,
                    actualCost: true,
                    createdAt: true,
                    completedAt: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!comic) {
      throw new NotFoundException(`Comic with ID "${id}" not found`);
    }

    return comic;
  }

  async findArtStyles() {
    await this.prisma.ensureDefaultArtStyle();
    return this.prisma.artStyle.findMany({
      where: { isActive: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });
  }

  async createArtStyle(rawBody: unknown) {
    const schema = z.object({
      name: z.string().min(2).max(255),
      slug: z
        .string()
        .min(2)
        .max(100)
        .regex(/^[a-z0-9-]+$/, "slug chỉ gồm chữ thường, số và dấu gạch ngang"),
      description: z.string().optional(),
      basePrompt: z.string().min(10),
      negativePrompt: z.string().optional(),
      colorPalette: z.record(z.string(), z.unknown()).optional().default({}),
      visualRules: z.record(z.string(), z.unknown()).optional().default({}),
      isDefault: z.boolean().optional().default(false),
    });

    const parsed = schema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid ArtStyle payload",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    if (dto.isDefault) {
      await this.prisma.artStyle.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    return this.prisma.artStyle.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        description: dto.description ?? null,
        basePrompt: dto.basePrompt,
        negativePrompt: dto.negativePrompt ?? null,
        colorPalette: dto.colorPalette as any,
        visualRules: dto.visualRules as any,
        isDefault: dto.isDefault,
        isActive: true,
      },
    });
  }

  async updateArtStyle(id: string, rawBody: unknown) {
    const schema = z.object({
      name: z.string().min(2).max(255).optional(),
      description: z.string().optional(),
      basePrompt: z.string().min(10).optional(),
      negativePrompt: z.string().optional(),
      colorPalette: z.record(z.string(), z.unknown()).optional(),
      visualRules: z.record(z.string(), z.unknown()).optional(),
      isDefault: z.boolean().optional(),
      isActive: z.boolean().optional(),
    });

    const parsed = schema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid ArtStyle update payload",
        issues: parsed.error.issues,
      });
    }

    const existing = await this.prisma.artStyle.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`ArtStyle "${id}" not found`);
    }

    const dto = parsed.data;
    if (dto.isDefault) {
      await this.prisma.artStyle.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    return this.prisma.artStyle.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.basePrompt !== undefined ? { basePrompt: dto.basePrompt } : {}),
        ...(dto.negativePrompt !== undefined
          ? { negativePrompt: dto.negativePrompt }
          : {}),
        ...(dto.colorPalette !== undefined
          ? { colorPalette: dto.colorPalette as any }
          : {}),
        ...(dto.visualRules !== undefined
          ? { visualRules: dto.visualRules as any }
          : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }
}
