import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import request from "supertest";
import { App } from "supertest/types.js";
import { PrismaModule } from "../../src/database/prisma.module.js";
import { PrismaService } from "../../src/database/prisma.service.js";
import { AiModule } from "../../src/modules/ai/ai.module.js";
import { ComicQueueService } from "../../src/queue/comic-queue.service.js";
import { StoryAdaptationQueueService } from "../../src/queue/story-adaptation-queue.service.js";
import { ComicGenerationProcessor } from "../../src/queue/comic-generation.processor.js";
import { HealthModule } from "../../src/modules/health/health.module.js";
import { StoriesModule } from "../../src/modules/stories/stories.module.js";
import { ArtStylesController } from "../../src/modules/comics/art-styles.controller.js";
import { ArtStylesService } from "../../src/modules/comics/art-styles.service.js";
import { ComicVersionsService } from "../../src/modules/comics/comic-versions.service.js";
import { ComicsController } from "../../src/modules/comics/comics.controller.js";
import { ComicsService } from "../../src/modules/comics/comics.service.js";
import { WorkflowsModule } from "../../src/modules/workflows/workflows.module.js";

describe("StoryCanvas Sprint 1 Integration Flow (SC-011)", () => {
  let app: INestApplication<App>;
  let processor: ComicGenerationProcessor;

  const db = {
    stories: new Map<string, any>(),
    artStyles: new Map<string, any>(),
    comics: new Map<string, any>(),
    comicVersions: new Map<string, any>(),
    panels: new Map<string, any>(),
    workflows: new Map<string, any>(),
  };

  const defaultArtStyleId = "550e8400-e29b-41d4-a716-446655440001";
  let shouldFailEnqueue = false;
  const enqueuedJobs: Array<{
    comicId: string;
    workflowId: string;
    targetPanelCount: number;
    provider?: "auto" | "gemini" | "openai" | "fallback";
  }> = [];

  const mockPrisma: any = {
    $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") {
        return arg(mockPrisma);
      }
      return Promise.all(arg);
    }),
    ensureDefaultArtStyle: vi.fn(async () => {
      if (!db.artStyles.has(defaultArtStyleId)) {
        db.artStyles.set(defaultArtStyleId, {
          id: defaultArtStyleId,
          name: "Nét vẽ tay đời thường (Default)",
          slug: "hand-drawn-daily-comic",
          isDefault: true,
          isActive: true,
          createdAt: new Date(),
        });
      }
    }),
    artStyle: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where.id) return db.artStyles.get(where.id) ?? null;
        return null;
      }),
      findFirst: vi.fn(async () => {
        return Array.from(db.artStyles.values())[0] ?? null;
      }),
      findMany: vi.fn(async () => Array.from(db.artStyles.values())),
    },
    story: {
      create: vi.fn(async ({ data }: any) => {
        const id = "550e8400-e29b-41d4-a716-446655440010";
        const story = {
          id,
          ...data,
          characters: [],
          metadata: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.stories.set(id, story);
        return story;
      }),
      findMany: vi.fn(async () => Array.from(db.stories.values())),
      findUnique: vi.fn(async ({ where }: any) => {
        return db.stories.get(where.id) ?? null;
      }),
    },
    comic: {
      create: vi.fn(async ({ data }: any) => {
        const id = `550e8400-e29b-41d4-a716-44665544002${db.comics.size}`;
        const comic = {
          id,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.comics.set(id, comic);
        return comic;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = db.comics.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        db.comics.set(where.id, updated);
        return updated;
      }),
      findMany: vi.fn(async () => Array.from(db.comics.values())),
      findUnique: vi.fn(async ({ where }: any) => {
        const comic = db.comics.get(where.id);
        if (!comic) return null;
        const story = db.stories.get(comic.storyId);
        const artStyle = db.artStyles.get(comic.artStyleId);
        const versions = Array.from(db.comicVersions.values())
          .filter((v) => v.comicId === comic.id)
          .map((v) => ({
            ...v,
            panels: Array.from(db.panels.values()).filter(
              (p) => p.comicVersionId === v.id,
            ),
          }));
        const workflows = Array.from(db.workflows.values()).filter(
          (w) => w.comicId === comic.id,
        );
        return { ...comic, story, artStyle, versions, workflows };
      }),
    },
    comicVersion: {
      create: vi.fn(async ({ data }: any) => {
        const id = `550e8400-e29b-41d4-a716-44665544009${db.comicVersions.size}`;
        const version = {
          id,
          ...data,
        };
        db.comicVersions.set(id, version);
        return version;
      }),
    },
    panel: {
      create: vi.fn(async ({ data }: any) => {
        const id = `panel-${db.panels.size + 1}`;
        const panel = { id, ...data, characters: [] };
        db.panels.set(id, panel);
        return panel;
      }),
    },
    panelCharacter: {
      create: vi.fn(async ({ data }: any) => data),
    },
    workflowRun: {
      create: vi.fn(async ({ data }: any) => {
        const id = `550e8400-e29b-41d4-a716-44665544003${db.workflows.size}`;
        const wf = {
          id,
          ...data,
          jobs: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.workflows.set(id, wf);
        return wf;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = db.workflows.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        db.workflows.set(where.id, updated);
        return updated;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const wf = db.workflows.get(where.id);
        if (!wf) return null;
        return {
          ...wf,
          comic: db.comics.get(wf.comicId) ?? null,
        };
      }),
    },
  };

  const mockQueueService = {
    enqueue: vi.fn(
      async (
        comicId: string,
        workflowId: string,
        targetPanelCount = 6,
        provider: "auto" | "gemini" | "openai" | "fallback" = "fallback",
      ) => {
        if (shouldFailEnqueue) {
          throw new Error("Redis connection refused");
        }
        enqueuedJobs.push({ comicId, workflowId, targetPanelCount, provider });
        return { id: `comic-${comicId}-${workflowId}` };
      },
    ),
  };

  beforeEach(async () => {
    db.stories.clear();
    db.artStyles.clear();
    db.comics.clear();
    db.comicVersions.clear();
    db.panels.clear();
    db.workflows.clear();
    enqueuedJobs.length = 0;
    shouldFailEnqueue = false;
    await mockPrisma.ensureDefaultArtStyle();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PrismaModule,
        AiModule,
        HealthModule,
        StoriesModule,
        WorkflowsModule,
      ],
      controllers: [ComicsController, ArtStylesController],
      providers: [
        ComicsService,
        ComicVersionsService,
        ArtStylesService,
        ComicGenerationProcessor,
        { provide: ComicQueueService, useValue: mockQueueService },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(StoryAdaptationQueueService)
      .useValue({ enqueue: vi.fn() })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    processor = moduleFixture.get<ComicGenerationProcessor>(
      ComicGenerationProcessor,
    );
  });

  afterEach(async () => {
    await app.close();
  });

  it("GET /api/v1/health returns ok when database is up", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/health")
      .expect(200);

    expect(res.body.status).toBe("ok");
    expect(res.body.database).toBe("up");
  });

  it("Full flow: POST /stories -> POST /comics (202) -> Worker processes job -> GET /workflows/:id (COMPLETED)", async () => {
    const storyRes = await request(app.getHttpServer())
      .post("/api/v1/stories")
      .send({
        title: "Chuyện đi làm sáng thứ Hai",
        originalText: "Tắt báo thức ngủ thêm 5 phút mở mắt ra 9h sáng.",
        language: "vi",
      })
      .expect(201);

    const comicRes = await request(app.getHttpServer())
      .post("/api/v1/comics")
      .send({
        storyId: storyRes.body.id,
        targetPanelCount: 6,
        provider: "fallback",
      })
      .expect(202);

    expect(comicRes.body).toEqual({
      comicId: expect.any(String),
      workflowId: expect.any(String),
      status: "QUEUED",
    });
    expect(enqueuedJobs).toHaveLength(1);

    const jobPayload = enqueuedJobs[0];
    await processor.process({
      id: `comic-${jobPayload.comicId}-${jobPayload.workflowId}`,
      data: jobPayload,
    } as any);

    const wfRes = await request(app.getHttpServer())
      .get(`/api/v1/workflows/${comicRes.body.workflowId}`)
      .expect(200);

    expect(wfRes.body.status).toBe("COMPLETED");
    expect(wfRes.body.currentStep).toBe("READY_FOR_REVIEW");

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/comics/${comicRes.body.comicId}`)
      .expect(200);

    expect(detailRes.body.status).toBe("NEEDS_REVIEW");
    expect(detailRes.body.versions).toHaveLength(1);
    expect(detailRes.body.versions[0].panels).toHaveLength(6);
  });

  it("Marks workflow and comic as FAILED if Redis queue enqueue fails", async () => {
    const storyRes = await request(app.getHttpServer())
      .post("/api/v1/stories")
      .send({
        title: "Truyện kiểm thử lỗi Redis",
        originalText: "Nội dung kiểm thử khi Redis bị ngắt kết nối.",
      })
      .expect(201);

    shouldFailEnqueue = true;

    await request(app.getHttpServer())
      .post("/api/v1/comics")
      .send({
        storyId: storyRes.body.id,
        targetPanelCount: 4,
      })
      .expect(500);

    const createdWorkflow = Array.from(db.workflows.values())[0];
    const createdComic = Array.from(db.comics.values())[0];

    expect(createdWorkflow.status).toBe("FAILED");
    expect(createdWorkflow.currentStep).toBe("ENQUEUE_FAILED");
    expect(createdComic.status).toBe("FAILED");
  });
});
