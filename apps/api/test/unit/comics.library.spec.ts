import { BadRequestException } from "@nestjs/common";
import { PrismaService } from "../../src/database/prisma.service.js";
import { ComicQueueService } from "../../src/queue/comic-queue.service.js";
import { ArtStylesService } from "../../src/modules/comics/art-styles.service.js";
import { ComicsService } from "../../src/modules/comics/comics.service.js";

describe("ComicsService.findLibrary", () => {
  const comicId = "550e8400-e29b-41d4-a716-446655440001";
  const artStyleId = "550e8400-e29b-41d4-a716-446655440002";
  const createdAt = new Date("2026-03-10T12:00:00.000Z");
  const mockComic = {
    id: comicId,
    storyId: "550e8400-e29b-41d4-a716-446655440003",
    artStyleId,
    title: "Rainy Evening",
    status: "APPROVED",
    createdAt,
    updatedAt: createdAt,
    story: { id: "550e8400-e29b-41d4-a716-446655440003", title: "The Letter" },
    artStyle: { id: artStyleId, name: "Ink", slug: "ink" },
    workflows: [],
    versions: [
      {
        id: "550e8400-e29b-41d4-a716-446655440004",
        versionNumber: 2,
        totalPanels: 1,
        layoutType: "VERTICAL",
        panels: [
          {
            id: "panel-1",
            assets: [{ id: "asset-1", type: "COMIC_PAGE" }],
          },
        ],
      },
    ],
  };

  function createService() {
    const prismaMock = {
      comic: {
        count: vi.fn().mockResolvedValue(25),
        findMany: vi.fn().mockResolvedValue([mockComic]),
      },
    };
    const service = new ComicsService(
      prismaMock as unknown as PrismaService,
      {} as ComicQueueService,
      {} as ArtStylesService,
    );
    return { service, prismaMock };
  }

  it("applies pagination and combined filters, then summarizes returned comic cards", async () => {
    const { service, prismaMock } = createService();
    const createdFrom = "2026-03-01T00:00:00.000Z";
    const createdTo = "2026-04-01T00:00:00.000Z";

    const result = await service.findLibrary({
      page: "4",
      pageSize: "12",
      q: "letter",
      status: "APPROVED",
      stage: "RENDERED",
      artStyleId,
      createdFrom,
      createdTo,
      sort: "createdAt_desc",
    });

    expect(result.pagination).toEqual({
      page: 3,
      pageSize: 12,
      total: 25,
      totalPages: 3,
    });
    expect(prismaMock.comic.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 24,
        take: 12,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        where: {
          AND: expect.arrayContaining([
            { status: "APPROVED" },
            { artStyleId },
            {
              createdAt: {
                gte: new Date(createdFrom),
                lt: new Date(createdTo),
              },
            },
          ]),
        },
      }),
    );
    expect(prismaMock.comic.count).toHaveBeenCalledTimes(5);
    expect(result.items[0]).toMatchObject({
      comic: { id: comicId, title: "Rainy Evening" },
      displayVersionId: "550e8400-e29b-41d4-a716-446655440004",
      displayVersionNumber: 2,
      renderedCount: 1,
      thumbnailAssetId: "asset-1",
      recommendedHref: `/comics/${comicId}/render`,
    });
  });

  it("rejects invalid date ranges before querying Prisma", async () => {
    const { service, prismaMock } = createService();

    await expect(
      service.findLibrary({
        createdFrom: "2026-04-01T00:00:00.000Z",
        createdTo: "2026-03-01T00:00:00.000Z",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prismaMock.comic.count).not.toHaveBeenCalled();
    expect(prismaMock.comic.findMany).not.toHaveBeenCalled();
  });
});
