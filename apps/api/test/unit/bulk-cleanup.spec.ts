import { describe, expect, it, vi } from "vitest";
import { ComicsService } from "../../src/modules/comics/comics.service.js";
import { DiscoveryCandidatesService } from "../../src/modules/discovery/discovery-candidates.service.js";
import { StoriesService } from "../../src/modules/stories/stories.service.js";

describe("Bulk Cleanup & Safety Guardrails", () => {
  it("Discovery purgeCandidates protects bookmarked and comic-linked candidates in dryRun & real run", async () => {
    const deleteManyMock = vi.fn(async () => ({ count: 1 }));
    const mockPrisma = {
      story: {
        findMany: vi.fn(async () => [
          {
            id: "s-junk",
            title: "Tin PR điểm thấp",
            originalText: "Nội dung tin PR",
            createdAt: new Date(),
            comics: [],
            metadata: {
              discovery: {
                isCandidate: true,
                decision: "PENDING",
                score: { overallScore: 20 },
                isBookmarked: false,
              },
            },
          },
          {
            id: "s-bookmarked",
            title: "Bài đã lưu",
            originalText: "Nội dung hay",
            createdAt: new Date(),
            comics: [],
            metadata: {
              discovery: {
                isCandidate: true,
                decision: "PENDING",
                score: { overallScore: 30 },
                isBookmarked: true,
              },
            },
          },
          {
            id: "s-has-comic",
            title: "Bài đã có Xưởng truyện",
            originalText: "Nội dung",
            createdAt: new Date(),
            comics: [{ id: "c-1" }],
            metadata: {
              discovery: {
                isCandidate: true,
                decision: "REJECTED",
                isBookmarked: false,
              },
            },
          },
        ]),
        deleteMany: deleteManyMock,
      },
    };

    const svc = new DiscoveryCandidatesService(
      mockPrisma as any,
      {} as any,
      {} as any,
    );

    const preview = await svc.purgeCandidates({
      dryRun: true,
      includeRejected: true,
      maxScore: 50,
    });
    expect(preview.matchedCount).toBe(1);
    expect(preview.protectedCount).toBe(2);
    expect(deleteManyMock).not.toHaveBeenCalled();

    const executed = await svc.purgeCandidates({
      dryRun: false,
      includeRejected: true,
      maxScore: 50,
    });
    expect(executed.deletedCount).toBe(1);
    expect(deleteManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["s-junk"] } },
    });
  });

  it("Stories bulkAction protects comic-linked stories unless cascadeComics is true", async () => {
    const storyDeleteMock = vi.fn(async () => ({ count: 1 }));
    const comicDeleteMock = vi.fn(async () => ({ count: 1 }));
    const storageDeleteMock = vi.fn(async () => undefined);

    const mockPrisma = {
      story: {
        findMany: vi.fn(async () => [
          {
            id: "11111111-1111-4111-8111-111111111111",
            comics: [],
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            comics: [
              {
                id: "c-linked",
                publishJobs: [],
                versions: [
                  {
                    panels: [
                      {
                        assets: [
                          { storageKey: "panels/c-linked/p1.png", fileSize: BigInt(1024) },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ]),
        deleteMany: storyDeleteMock,
      },
      comic: {
        deleteMany: comicDeleteMock,
      },
    };

    const svc = new StoriesService(
      mockPrisma as any,
      {} as any,
      {} as any,
      { deleteFile: storageDeleteMock } as any,
    );

    const safeRes = await svc.bulkAction({
      ids: [
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
      ],
      action: "DELETE",
      cascadeComics: false,
    });
    expect(safeRes.affectedCount).toBe(1);
    expect(safeRes.protectedCount).toBe(1);
    expect(comicDeleteMock).not.toHaveBeenCalled();

    const cascadeRes = await svc.bulkAction({
      ids: [
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
      ],
      action: "DELETE",
      cascadeComics: true,
    });
    expect(cascadeRes.freedAssetsCount).toBe(1);
    expect(storageDeleteMock).toHaveBeenCalledWith("panels/c-linked/p1.png");
  });

  it("Comics bulkDeleteComics protects SCHEDULED publish jobs and frees storage files", async () => {
    const deleteManyMock = vi.fn(async () => ({ count: 1 }));
    const storageDeleteMock = vi.fn(async () => undefined);

    const mockPrisma = {
      comic: {
        findMany: vi.fn(async () => [
          {
            id: "c-failed",
            title: "Bộ lỗi",
            status: "FAILED",
            createdAt: new Date(),
            publishJobs: [],
            versions: [
              {
                panels: [
                  {
                    assets: [
                      {
                        type: "PANEL_IMAGE",
                        storageKey: "panels/c-failed/1.png",
                        fileSize: BigInt(500_000),
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: "c-scheduled",
            title: "Bộ đang hẹn đăng",
            status: "FAILED",
            createdAt: new Date(),
            publishJobs: [{ id: "job-1" }],
            versions: [],
          },
        ]),
        deleteMany: deleteManyMock,
      },
    };

    const svc = new ComicsService(
      mockPrisma as any,
      {} as any,
      {} as any,
      { deleteFile: storageDeleteMock } as any,
    );

    const res = await svc.bulkDeleteComics({
      dryRun: false,
      includeFailed: true,
    });
    expect(res.deletedCount).toBe(1);
    expect(res.protectedCount).toBe(1);
    expect(res.freedAssetsCount).toBe(1);
    expect(res.freedBytes).toBe(500_000);
    expect(storageDeleteMock).toHaveBeenCalledWith("panels/c-failed/1.png");
  });
});
