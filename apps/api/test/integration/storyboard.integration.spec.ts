import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import request from "supertest";
import { App } from "supertest/types.js";
import { PrismaModule } from "../../src/database/prisma.module.js";
import { PrismaService } from "../../src/database/prisma.service.js";
import { ComicGenerationProcessor } from "../../src/queue/comic-generation.processor.js";
import { ComicQueueService } from "../../src/queue/comic-queue.service.js";
import { AiModule } from "../../src/modules/ai/ai.module.js";
import { ArtStylesController } from "../../src/modules/comics/art-styles.controller.js";
import { ArtStylesService } from "../../src/modules/comics/art-styles.service.js";
import { ComicVersionsService } from "../../src/modules/comics/comic-versions.service.js";
import { ComicsController } from "../../src/modules/comics/comics.controller.js";
import { ComicsService } from "../../src/modules/comics/comics.service.js";

describe("Storyboard Engine Integration Flow (Sprint 3)", () => {
  let app: INestApplication<App>;
  let processor: ComicGenerationProcessor;

  const storyId = "550e8400-e29b-41d4-a716-446655440010";
  const charId = "550e8400-e29b-41d4-a716-446655440077";
  const artStyleId = "550e8400-e29b-41d4-a716-446655440001";

  const db = {
    comics: new Map<string, any>(),
    versions: new Map<string, any>(),
    panels: new Map<string, any>(),
    panelCharacters: [] as any[],
    workflows: new Map<string, any>(),
  };

  const mockStory = {
    id: storyId,
    title: "Cậu con trai về phòng ôn bài",
    originalText:
      "Mẹ nhắc cậu con trai học bài. Một lúc sau, cậu ấy thở dài nói: Thôi, con về phòng ôn bài đây.",
    summary: "Cậu con trai quyết tâm ôn bài sau lời nhắc của mẹ.",
    coreConflict: "Cậu bé lười học nhưng tự nhận ra trách nhiệm.",
    ending: "Từ đó thái độ học tập nghiêm túc hơn hẳn.",
    language: "vi",
    status: "READY",
    metadata: { adaptation: { openingHook: "Câu chuyện thay đổi thái độ" } },
    characters: [
      {
        id: charId,
        name: "Cậu con trai",
        description: "Học sinh mặc áo xanh đeo balo",
      },
    ],
  };

  const mockArtStyle = {
    id: artStyleId,
    name: "Nét vẽ tay đời thường",
    slug: "hand-drawn-daily-comic",
    isDefault: true,
    isActive: true,
  };

  const enqueuedJobs: any[] = [];

  const mockPrisma: any = {
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") return arg(mockPrisma);
      return Promise.all(arg);
    }),
    story: {
      findUnique: vi.fn(async ({ where }: any) =>
        where.id === storyId ? mockStory : null,
      ),
    },
    artStyle: {
      findUnique: vi.fn(async ({ where }: any) =>
        where.id === artStyleId ? mockArtStyle : null,
      ),
      findFirst: vi.fn(async () => mockArtStyle),
    },
    comic: {
      create: vi.fn(async ({ data }: any) => {
        const id = "550e8400-e29b-41d4-a716-446655440088";
        const comic = { id, ...data, createdAt: new Date(), updatedAt: new Date() };
        db.comics.set(id, comic);
        return comic;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = db.comics.get(where.id);
        const updated = { ...existing, ...data };
        db.comics.set(where.id, updated);
        return updated;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const comic = db.comics.get(where.id);
        if (!comic) return null;
        const versions = Array.from(db.versions.values())
          .filter((v) => v.comicId === comic.id)
          .sort((a, b) => b.versionNumber - a.versionNumber)
          .map((v) => ({
            ...v,
            panels: Array.from(db.panels.values())
              .filter((p) => p.comicVersionId === v.id)
              .sort((a, b) => a.panelNumber - b.panelNumber)
              .map((p) => ({
                ...p,
                characters: db.panelCharacters
                  .filter((pc) => pc.panelId === p.id)
                  .map((pc) => ({
                    ...pc,
                    character: mockStory.characters[0],
                  })),
              })),
          }));
        return {
          ...comic,
          story: mockStory,
          artStyle: mockArtStyle,
          versions,
          workflows: Array.from(db.workflows.values()),
        };
      }),
    },
    comicVersion: {
      create: vi.fn(async ({ data }: any) => {
        const id = `550e8400-e29b-41d4-a716-44665544009${db.versions.size + 1}`;
        const version = { id, ...data, createdAt: new Date() };
        db.versions.set(id, version);
        return version;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const v = db.versions.get(where.id);
        if (!v) return null;
        return {
          ...v,
          comic: { story: mockStory },
          panels: Array.from(db.panels.values()).filter(
            (p) => p.comicVersionId === v.id,
          ),
        };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = db.versions.get(where.id);
        const updated = { ...existing, ...data };
        db.versions.set(where.id, updated);
        return updated;
      }),
    },
    panel: {
      create: vi.fn(async ({ data }: any) => {
        const id = `panel-${db.panels.size + 1}`;
        const panel = { id, ...data };
        db.panels.set(id, panel);
        return panel;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        for (const [k, v] of db.panels.entries()) {
          if (v.comicVersionId === where.comicVersionId) {
            db.panels.delete(k);
          }
        }
        return { count: 0 };
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        for (const [k, v] of db.panels.entries()) {
          if (v.comicVersionId === where.comicVersionId) {
            db.panels.set(k, { ...v, ...data });
          }
        }
        return { count: db.panels.size };
      }),
    },
    panelCharacter: {
      create: vi.fn(async ({ data }: any) => {
        db.panelCharacters.push(data);
        return data;
      }),
    },
    workflowRun: {
      create: vi.fn(async ({ data }: any) => {
        const id = `550e8400-e29b-41d4-a716-44665544003${db.workflows.size + 1}`;
        const wf = { id, ...data, createdAt: new Date() };
        db.workflows.set(id, wf);
        return wf;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = db.workflows.get(where.id);
        const updated = { ...existing, ...data };
        db.workflows.set(where.id, updated);
        return updated;
      }),
    },
  };

  const mockQueueService = {
    enqueue: vi.fn(
      async (
        comicId: string,
        workflowId: string,
        targetPanelCount: number,
        provider: any,
      ) => {
        enqueuedJobs.push({ comicId, workflowId, targetPanelCount, provider });
        return { id: workflowId };
      },
    ),
  };

  beforeEach(async () => {
    db.comics.clear();
    db.versions.clear();
    db.panels.clear();
    db.panelCharacters.length = 0;
    db.workflows.clear();
    enqueuedJobs.length = 0;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AiModule],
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

  it("Generates 12-panel storyboard v1 with PanelCharacter links, edits panels, creates v2, and approves", async () => {
    // 1. Create comic (12 panels)
    const createRes = await request(app.getHttpServer())
      .post("/api/v1/comics")
      .send({ storyId, targetPanelCount: 12, provider: "fallback" })
      .expect(202);

    const comicId = createRes.body.comicId;

    // 2. Worker generates v1 storyboard
    await processor.process({
      id: "job-v1",
      data: enqueuedJobs[0],
    } as any);

    const v1Detail = await request(app.getHttpServer())
      .get(`/api/v1/comics/${comicId}`)
      .expect(200);

    expect(v1Detail.body.versions).toHaveLength(1);
    expect(v1Detail.body.versions[0].versionNumber).toBe(1);
    expect(v1Detail.body.versions[0].panels).toHaveLength(12);
    expect(v1Detail.body.versions[0].panels[0].characters[0].character.name).toBe(
      "Cậu con trai",
    );

    const v1Id = v1Detail.body.versions[0].id;

    // 3. Edit v1 panels (Human-in-the-loop)
    const editRes = await request(app.getHttpServer())
      .put(`/api/v1/comics/${comicId}/versions/${v1Id}/panels`)
      .send({
        layoutType: "VERTICAL",
        panels: [
          {
            panelNumber: 1,
            sceneDescription: "Cậu con trai đứng trước cửa phòng",
            cameraAngle: "MEDIUM_SHOT",
            narration: "Một lúc sau, cậu ấy thở dài nói:",
            dialogue: [
              {
                speaker: "Cậu con trai",
                text: "Thôi, con về phòng ôn bài đây.",
                position: "top-right",
              },
            ],
            characters: [{ characterName: "Cậu con trai" }],
          },
        ],
      })
      .expect(200);

    expect(editRes.body.versions[0].panels).toHaveLength(1);
    expect(editRes.body.versions[0].panels[0].dialogue[0].text).toBe(
      "Thôi, con về phòng ôn bài đây.",
    );

    // 4. Approve v1 storyboard (Checkpoint #3)
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/comics/${comicId}/versions/${v1Id}/approve`)
      .expect(200);

    expect(approveRes.body.versions[0].panels[0].status).toBe("APPROVED");

    // 5. Create new version v2 (non-destructive versioning)
    await request(app.getHttpServer())
      .post(`/api/v1/comics/${comicId}/versions`)
      .send({ targetPanelCount: 10, provider: "fallback" })
      .expect(202);

    await processor.process({
      id: "job-v2",
      data: enqueuedJobs[1],
    } as any);

    const v2Detail = await request(app.getHttpServer())
      .get(`/api/v1/comics/${comicId}`)
      .expect(200);

    expect(v2Detail.body.versions).toHaveLength(2);
    expect(v2Detail.body.versions[0].versionNumber).toBe(2);
    expect(v2Detail.body.versions[0].panels).toHaveLength(10);
  });
});
