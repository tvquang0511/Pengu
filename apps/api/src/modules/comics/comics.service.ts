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
    olderThanDays: z.coerce.number().int().min(1).max(365).optional(),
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
    @Optional() private readonly storage?: StorageService,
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
      olderThanDays,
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
    const effectiveCreatedTo =
      createdTo ??
      (olderThanDays
        ? new Date(
            Date.now() - olderThanDays * 24 * 60 * 60 * 1000,
          ).toISOString()
        : undefined);
    if (createdFrom || effectiveCreatedTo) {
      baseConditions.push({
        createdAt: {
          ...(createdFrom ? { gte: new Date(createdFrom) } : {}),
          ...(effectiveCreatedTo ? { lt: new Date(effectiveCreatedTo) } : {}),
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

  async deleteComic(comicId: string) {
    const res = await this.bulkDeleteComics({
      ids: [comicId],
      dryRun: false,
    });
    if (res.matchedCount === 0 && res.protectedCount > 0) {
      throw new BadRequestException(
        "Không thể xóa bộ truyện đang có lịch hẹn đăng MXH (SCHEDULED / PUBLISHING).",
      );
    }
    if (res.deletedCount === 0) {
      throw new NotFoundException(`Comic with ID "${comicId}" not found`);
    }
    return res;
  }

  async bulkDeleteComics(rawBody: unknown) {
    const schema = z.object({
      ids: z.array(z.string().uuid()).max(200).optional(),
      dryRun: z.boolean().optional().default(true),
      includeFailed: z.boolean().optional().default(false),
      draftNoImagesOlderThanDays: z.number().int().min(0).max(365).optional(),
      draftOlderThanDays: z.number().int().min(1).max(365).optional(),
    });

    const parsed = schema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Yêu cầu dọn dẹp Xưởng Truyện không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const hasIds = Array.isArray(dto.ids) && dto.ids.length > 0;
    const hasRules =
      dto.includeFailed ||
      dto.draftNoImagesOlderThanDays !== undefined ||
      dto.draftOlderThanDays !== undefined;

    if (!hasIds && !hasRules) {
      throw new BadRequestException(
        "Vui lòng chọn ít nhất 1 bộ truyện hoặc 1 tiêu chí dọn dẹp.",
      );
    }

    const comics = await this.prisma.comic.findMany({
      where: hasIds ? { id: { in: dto.ids } } : undefined,
      include: {
        publishJobs: {
          where: { status: { in: ["SCHEDULED", "PUBLISHING"] } },
          select: { id: true },
        },
        versions: {
          include: {
            panels: {
              include: {
                assets: {
                  select: { type: true, storageKey: true, fileSize: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const deletable: Array<{ id: string; title: string }> = [];
    const storageKeys: string[] = [];
    let freedBytes = 0;
    let protectedCount = 0;

    for (const comic of comics) {
      let matched = hasIds;
      if (!hasIds) {
        const hasAnyImage = comic.versions.some((v) =>
          v.panels.some((p) =>
            p.assets.some(
              (a) =>
                a.type === AssetType.PANEL_IMAGE ||
                a.type === AssetType.COMIC_PAGE,
            ),
          ),
        );
        const ageDays =
          (Date.now() - comic.createdAt.getTime()) / (24 * 60 * 60 * 1000);

        const checks: boolean[] = [];
        if (dto.includeFailed) checks.push(comic.status === "FAILED");
        if (dto.draftNoImagesOlderThanDays !== undefined) {
          checks.push(
            comic.status === "DRAFT" &&
              !hasAnyImage &&
              ageDays >= dto.draftNoImagesOlderThanDays,
          );
        }
        if (dto.draftOlderThanDays !== undefined) {
          checks.push(
            comic.status === "DRAFT" && ageDays >= dto.draftOlderThanDays,
          );
        }
        matched = checks.some(Boolean);
      }

      if (!matched) continue;

      if (comic.publishJobs.length > 0) {
        protectedCount += 1;
        continue;
      }

      deletable.push({ id: comic.id, title: comic.title });
      for (const v of comic.versions) {
        for (const p of v.panels) {
          for (const a of p.assets) {
            if (a.storageKey) storageKeys.push(a.storageKey);
            freedBytes += Number(a.fileSize ?? 0);
          }
        }
      }
    }

    let deletedCount = 0;
    if (!dto.dryRun && deletable.length > 0) {
      const res = await this.prisma.comic.deleteMany({
        where: { id: { in: deletable.map((d) => d.id) } },
      });
      deletedCount = res.count;

      if (this.storage && storageKeys.length > 0) {
        for (const key of storageKeys) {
          await this.storage.deleteFile(key).catch(() => undefined);
        }
      }
    }

    return {
      dryRun: dto.dryRun,
      matchedCount: deletable.length,
      protectedCount,
      deletedCount,
      freedAssetsCount: storageKeys.length,
      freedBytes,
      sampleTitles: deletable.slice(0, 6).map((d) => d.title),
    };
  }
}
