import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service.js";
import { ComicQueueService } from "../../queue/comic-queue.service.js";
import { ArtStylesService } from "./art-styles.service.js";
import { CreateComicInputDto } from "./dto/create-comic-input.dto.js";

@Injectable()
export class ComicsService {
  private readonly logger = new Logger(ComicsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly comicQueueService: ComicQueueService,
    private readonly artStylesService: ArtStylesService,
  ) {}

  async create(dto: CreateComicInputDto) {
    const story = await this.prisma.story.findUnique({
      where: { id: dto.storyId },
    });

    if (!story) {
      throw new NotFoundException(`Story with ID "${dto.storyId}" not found`);
    }

    const artStyle = await this.artStylesService.resolveForComic(
      dto.artStyleId,
    );

    const targetPanelCount = dto.targetPanelCount ?? 12;
    const provider = dto.provider ?? "auto";
    const comicTitle =
      dto.title ?? `${story.title} (Comic ${targetPanelCount} khung)`;

    if (dto.autoGenerateStoryboard === false) {
      const createdComic = await this.prisma.comic.create({
        data: {
          storyId: story.id,
          artStyleId: artStyle.id,
          title: comicTitle,
          status: "DRAFT",
        },
      });

      return {
        comicId: createdComic.id,
        workflowId: null,
        status: "DRAFT",
      };
    }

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

  async updateArtStyle(comicId: string, artStyleId: string) {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
    });

    if (!comic) {
      throw new NotFoundException(`Comic with ID "${comicId}" not found`);
    }

    const artStyle = await this.artStylesService.resolveForComic(artStyleId);

    await this.prisma.comic.update({
      where: { id: comicId },
      data: { artStyleId: artStyle.id },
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
          select: {
            id: true,
            versionNumber: true,
            totalPanels: true,
            layoutType: true,
            panels: {
              orderBy: { panelNumber: "asc" },
              select: {
                id: true,
                status: true,
                assets: {
                  where: { isSelected: true },
                  orderBy: { createdAt: "desc" },
                  select: {
                    id: true,
                    type: true,
                  },
                },
              },
            },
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
}
