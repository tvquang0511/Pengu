import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { AssetType, Prisma } from "../../generated/prisma/client.js";
import {
  normalizeStoryDirection,
  StoryDirectionEnum,
} from "./directions/index.js";
import { PrismaService } from "../../database/prisma.service.js";
import { ComicQueueService } from "../../queue/comic-queue.service.js";
import { ArtStylesService } from "./art-styles.service.js";
import { CreateComicInputDto } from "./dto/create-comic-input.dto.js";

const COMIC_LIBRARY_STAGES = [
  "RENDERED",
  "ARTWORK_ONLY",
  "STORYBOARD_ONLY",
  "NOT_STARTED",
] as const;

const ComicLibraryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(48).default(12),
    q: z.string().trim().max(200).optional(),
    status: z
      .enum([
        "DRAFT",
        "QUEUED",
        "GENERATING",
        "NEEDS_REVIEW",
        "APPROVED",
        "FAILED",
      ])
      .optional(),
    stage: z.enum(COMIC_LIBRARY_STAGES).optional(),
    artStyleId: z.string().uuid().optional(),
    direction: StoryDirectionEnum.optional(),
    createdFrom: z.string().datetime({ offset: true }).optional(),
    createdTo: z.string().datetime({ offset: true }).optional(),
    sort: z
      .enum(["updatedAt_desc", "createdAt_desc", "createdAt_asc", "title_asc"])
      .default("updatedAt_desc"),
  })
  .refine(
    ({ createdFrom, createdTo }) =>
      !createdFrom ||
      !createdTo ||
      new Date(createdFrom).getTime() < new Date(createdTo).getTime(),
    {
      message: "createdTo must be later than createdFrom",
      path: ["createdTo"],
    },
  );

type ComicLibraryStage = (typeof COMIC_LIBRARY_STAGES)[number];

function getComicStageWhere(stage: ComicLibraryStage): Prisma.ComicWhereInput {
  const hasRenderedPage: Prisma.ComicWhereInput = {
    versions: {
      some: {
        panels: {
          some: {
            assets: {
              some: { type: AssetType.COMIC_PAGE, isSelected: true },
            },
          },
        },
      },
    },
  };
  const hasPanelArtwork: Prisma.ComicWhereInput = {
    versions: {
      some: {
        panels: {
          some: {
            assets: {
              some: { type: AssetType.PANEL_IMAGE, isSelected: true },
            },
          },
        },
      },
    },
  };
  const hasVersion: Prisma.ComicWhereInput = {
    versions: { some: {} },
  };

  switch (stage) {
    case "RENDERED":
      return hasRenderedPage;
    case "ARTWORK_ONLY":
      return { AND: [hasPanelArtwork, { NOT: hasRenderedPage }] };
    case "STORYBOARD_ONLY":
      return {
        AND: [
          hasVersion,
          {
            NOT: {
              OR: [hasRenderedPage, hasPanelArtwork],
            },
          },
        ],
      };
    case "NOT_STARTED":
      return { versions: { none: {} } };
  }
}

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
    const direction = normalizeStoryDirection(dto.direction);
    const comicTitle =
      dto.title ?? `${story.title} (Comic ${targetPanelCount} khung)`;

    if (dto.autoGenerateStoryboard === false) {
      const createdComic = await this.prisma.comic.create({
        data: {
          storyId: story.id,
          artStyleId: artStyle.id,
          direction,
          title: comicTitle,
          status: "DRAFT",
        },
      });

      return {
        comicId: createdComic.id,
        workflowId: null,
        status: "DRAFT",
        direction,
      };
    }

    const { comic, workflow } = await this.prisma.$transaction(async (tx) => {
      const createdComic = await tx.comic.create({
        data: {
          storyId: story.id,
          artStyleId: artStyle.id,
          direction,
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

  async updateDirection(comicId: string, rawDirection: string) {
    const parsed = StoryDirectionEnum.safeParse(
      typeof rawDirection === "string" ? rawDirection.trim().toUpperCase() : "",
    );
    if (!parsed.success) {
      throw new BadRequestException(
        `Hướng đi kể chuyện "${rawDirection}" không hợp lệ.`,
      );
    }

    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
    });
    if (!comic) {
      throw new NotFoundException(`Comic with ID "${comicId}" not found`);
    }

    await this.prisma.comic.update({
      where: { id: comicId },
      data: { direction: parsed.data },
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

  async findLibrary(rawQuery: Record<string, unknown>) {
    const parsed = ComicLibraryQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid comic library query",
        issues: parsed.error.issues,
      });
    }

    const {
      page,
      pageSize,
      q,
      status,
      stage,
      artStyleId,
      direction,
      createdFrom,
      createdTo,
      sort,
    } = parsed.data;

    const baseConditions: Prisma.ComicWhereInput[] = [];
    if (q) {
      baseConditions.push({
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { story: { title: { contains: q, mode: "insensitive" } } },
          { artStyle: { name: { contains: q, mode: "insensitive" } } },
        ],
      });
    }
    if (status) baseConditions.push({ status });
    if (artStyleId) baseConditions.push({ artStyleId });
    if (direction) baseConditions.push({ direction });
    if (createdFrom || createdTo) {
      baseConditions.push({
        createdAt: {
          ...(createdFrom ? { gte: new Date(createdFrom) } : {}),
          ...(createdTo ? { lt: new Date(createdTo) } : {}),
        },
      });
    }

    const where: Prisma.ComicWhereInput = {
      AND: [...baseConditions, ...(stage ? [getComicStageWhere(stage)] : [])],
    };
    const orderBy: Prisma.ComicOrderByWithRelationInput[] =
      sort === "title_asc"
        ? [{ title: "asc" }, { createdAt: "desc" }, { id: "asc" }]
        : sort === "createdAt_asc"
          ? [{ createdAt: "asc" }, { id: "asc" }]
          : sort === "createdAt_desc"
            ? [{ createdAt: "desc" }, { id: "asc" }]
            : [{ updatedAt: "desc" }, { id: "asc" }];

    const [total, stageCountEntries] = await Promise.all([
      this.prisma.comic.count({ where }),
      Promise.all(
        COMIC_LIBRARY_STAGES.map(
          async (candidateStage) =>
            [
              candidateStage,
              await this.prisma.comic.count({
                where: {
                  AND: [...baseConditions, getComicStageWhere(candidateStage)],
                },
              }),
            ] as const,
        ),
      ),
    ]);

    const totalPages = Math.ceil(total / pageSize);
    const safePage = totalPages === 0 ? 1 : Math.min(page, totalPages);
    const comics = await this.prisma.comic.findMany({
      where,
      orderBy,
      skip: (safePage - 1) * pageSize,
      take: pageSize,
      include: {
        story: {
          select: { id: true, title: true },
        },
        artStyle: {
          select: { id: true, name: true, slug: true },
        },
        workflows: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
            currentStep: true,
            createdAt: true,
          },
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
                assets: {
                  where: {
                    isSelected: true,
                    type: { in: [AssetType.PANEL_IMAGE, AssetType.COMIC_PAGE] },
                  },
                  orderBy: { createdAt: "desc" },
                  select: { id: true, type: true },
                },
              },
            },
          },
        },
      },
    });

    const stageCounts = Object.fromEntries(stageCountEntries) as Record<
      ComicLibraryStage,
      number
    >;

    const items = comics.map((comic) => {
      const inspectedVersions = comic.versions.map((version) => {
        const panels = version.panels ?? [];
        const totalPanels = version.totalPanels ?? panels.length;
        let generatedCount = 0;
        let renderedCount = 0;
        let firstRenderedId: string | null = null;
        let firstPanelImageId: string | null = null;

        for (const panel of panels) {
          const panelImage = panel.assets.find(
            (asset) => asset.type === AssetType.PANEL_IMAGE,
          );
          const pageImage = panel.assets.find(
            (asset) => asset.type === AssetType.COMIC_PAGE,
          );
          if (panelImage) {
            generatedCount += 1;
            firstPanelImageId ??= panelImage.id;
          }
          if (pageImage) {
            renderedCount += 1;
            firstRenderedId ??= pageImage.id;
          }
        }

        return {
          version,
          totalPanels,
          generatedCount,
          renderedCount,
          thumbnailAssetId: firstRenderedId ?? firstPanelImageId,
        };
      });
      const display =
        inspectedVersions.find((version) => version.renderedCount > 0) ??
        inspectedVersions.find((version) => version.generatedCount > 0) ??
        inspectedVersions[0] ??
        null;

      return {
        comic: {
          id: comic.id,
          storyId: comic.storyId,
          artStyleId: comic.artStyleId,
          direction: comic.direction,
          title: comic.title,
          status: comic.status,
          createdAt: comic.createdAt,
          updatedAt: comic.updatedAt,
          story: comic.story,
          artStyle: comic.artStyle,
          workflows: comic.workflows,
        },
        displayVersionId: display?.version.id ?? null,
        displayVersionNumber: display?.version.versionNumber ?? null,
        versionCount: inspectedVersions.length,
        totalPanels: display?.totalPanels ?? 0,
        generatedCount: display?.generatedCount ?? 0,
        renderedCount: display?.renderedCount ?? 0,
        thumbnailAssetId: display?.thumbnailAssetId ?? null,
        recommendedHref:
          (display?.renderedCount ?? 0) > 0
            ? `/comics/${comic.id}/render`
            : (display?.generatedCount ?? 0) > 0
              ? `/comics/${comic.id}/artwork`
              : `/comics/${comic.id}/storyboard`,
      };
    });

    return {
      items,
      pagination: {
        page: safePage,
        pageSize,
        total,
        totalPages,
      },
      stageCounts,
    };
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
