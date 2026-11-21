import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service.js";
import { ComicQueueService } from "../../queue/comic-queue.service.js";
import { CreateComicInputDto } from "./dto/create-comic-input.dto.js";

@Injectable()
export class ComicsService {
  private readonly logger = new Logger(ComicsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly comicQueueService: ComicQueueService,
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

    const targetPanelCount = dto.targetPanelCount ?? 6;
    const comicTitle = dto.title ?? `${story.title} (Comic ${targetPanelCount} khung)`;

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
        story: true,
        artStyle: true,
        workflows: {
          orderBy: { createdAt: "desc" },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          include: {
            panels: {
              orderBy: { panelNumber: "asc" },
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
}
