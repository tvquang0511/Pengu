import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import request from "supertest";
import { App } from "supertest/types.js";
import { PrismaModule } from "../../database/prisma.module.js";
import { PrismaService } from "../../database/prisma.service.js";
import { AiModule } from "../ai/ai.module.js";
import { ComicQueueService } from "../../queue/comic-queue.service.js";
import { StoryAdaptationQueueService } from "../../queue/story-adaptation-queue.service.js";
import { ComicGenerationProcessor } from "../../queue/comic-generation.processor.js";
import { HealthModule } from "../health/health.module.js";
import { StoriesModule } from "../stories/stories.module.js";
import { ComicsController } from "./comics.controller.js";
import { ComicsService } from "./comics.service.js";
import { WorkflowsModule } from "../workflows/workflows.module.js";

describe("StoryCanvas Sprint 1 Integration Flow (SC-011)", () => {
  let app: INestApplication<App>;
  let processor: ComicGenerationProcessor;

  // In-memory state backing PrismaService for deterministic integration verification
  const db = {
    stories: new Map<string, any>(),
    artStyles: new Map<string, any>(),
    comics: new Map<string, any>(),
    comicVersions: new Map<string, any>(),
    workflows: new Map<string, any>(),
  };

  const defaultArtStyleId = "550e8400-e29b-41d4-a716-446655440001";
  let shouldFailEnqueue = false;
  const enqueuedJobs: Array<{
    comicId: string;
    workflowId: string;
    targetPanelCount: number;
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
        if (where.slug) {
          return (
            Array.from(db.artStyles.values()).find(
              (s) => s.slug === where.slug,
            ) ?? null
          );
        }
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
        const versions = Array.from(db.comicVersions.values()).filter(
          (v) => v.comicId === comic.id,
        );
        const workflows = Array.from(db.workflows.values()).filter(
          (w) => w.comicId === comic.id,
        );
        return { ...comic, versions, workflows };
      }),
    },
    comicVersion: {
      findUnique: vi.fn(async ({ where }: any) => {
        const key = `${where.comicId_versionNumber.comicId}:v${where.comicId_versionNumber.versionNumber}`;
        return db.comicVersions.get(key) ?? null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const key = `${data.comicId}:v${data.versionNumber}`;
        const version = {
          id: "550e8400-e29b-41d4-a716-446655440099",
          comicId: data.comicId,
          versionNumber: data.versionNumber,
          layoutType: data.layoutType,
          outputFormat: data.outputFormat,
          totalPanels: data.totalPanels,
          panels: (data.panels?.create ?? []).map((p: any, idx: number) => ({
            id: `panel-${idx + 1}`,
            ...p,
          })),
        };
        db.comicVersions.set(key, version);
        return version;
      }),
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
      async (comicId: string, workflowId: string, targetPanelCount = 6) => {
        if (shouldFailEnqueue) {
          throw new Error("Redis connection refused");
        }
        enqueuedJobs.push({ comicId, workflowId, targetPanelCount });
        return { id: `comic-${comicId}-${workflowId}` };
      },
    ),
  };

  beforeEach(async () => {
    db.stories.clear();
    db.artStyles.clear();
    db.comics.clear();
    db.comicVersions.clear();
    db.workflows.clear();
    enqueuedJobs.length = 0;
    shouldFailEnqueue = false;
    await mockPrisma.ensureDefaultArtStyle();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AiModule, HealthModule, StoriesModule, WorkflowsModule],
      controllers: [ComicsController],
      providers: [
        ComicsService,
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
    // 1. Create Story
    const storyRes = await request(app.getHttpServer())
      .post("/api/v1/stories")
      .send({
        title: "Chuyện đi làm sáng thứ Hai",
        originalText: "Tắt báo thức ngủ thêm 5 phút mở mắt ra 9h sáng.",
        language: "vi",
      })
      .expect(201);

    expect(storyRes.body.id).toBeDefined();
    expect(storyRes.body.status).toBe("DRAFT");

    // 2. Create Comic -> Expect 202 Accepted
    const comicRes = await request(app.getHttpServer())
      .post("/api/v1/comics")
      .send({
        storyId: storyRes.body.id,
        targetPanelCount: 6,
      })
      .expect(202);

    expect(comicRes.body).toEqual({
      comicId: expect.any(String),
      workflowId: expect.any(String),
      status: "QUEUED",
    });
    expect(enqueuedJobs).toHaveLength(1);

    // 3. Simulate Worker consuming the job from BullMQ
    const jobPayload = enqueuedJobs[0];
    await processor.process({
      id: `comic-${jobPayload.comicId}-${jobPayload.workflowId}`,
      data: jobPayload,
    } as any);

    // 4. Query workflow status -> COMPLETED
    const wfRes = await request(app.getHttpServer())
      .get(`/api/v1/workflows/${comicRes.body.workflowId}`)
      .expect(200);

    expect(wfRes.body.status).toBe("COMPLETED");
    expect(wfRes.body.currentStep).toBe("READY_FOR_REVIEW");

    // 5. Query comic details -> NEEDS_REVIEW with 6 initialized panels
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
