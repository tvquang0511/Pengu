import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import request from "supertest";
import { App } from "supertest/types.js";
import { PrismaModule } from "../../src/database/prisma.module.js";
import { PrismaService } from "../../src/database/prisma.service.js";
import { StoryAdaptationQueueService } from "../../src/queue/story-adaptation-queue.service.js";
import { StoryAdaptationProcessor } from "../../src/queue/story-adaptation.processor.js";
import { AiModule } from "../../src/modules/ai/ai.module.js";
import { StoriesController } from "../../src/modules/stories/stories.controller.js";
import { StoriesService } from "../../src/modules/stories/stories.service.js";

describe("Story Adaptation Engine Integration Flow (Sprint 2)", () => {
  let app: INestApplication<App>;
  let processor: StoryAdaptationProcessor;

  const db = {
    stories: new Map<string, any>(),
    characters: new Map<string, any[]>(),
    artStyles: new Map<string, any>([
      [
        "550e8400-e29b-41d4-a716-446655440001",
        {
          id: "550e8400-e29b-41d4-a716-446655440001",
          slug: "hand-drawn-daily-comic",
          isDefault: true,
          isActive: true,
        },
      ],
    ]),
  };

  const enqueuedJobs: any[] = [];

  const mockPrisma: any = {
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") {
        return arg(mockPrisma);
      }
      return Promise.all(arg);
    }),
    artStyle: {
      findFirst: vi.fn(async () => Array.from(db.artStyles.values())[0]),
    },
    story: {
      create: vi.fn(async ({ data }: any) => {
        const id = "550e8400-e29b-41d4-a716-446655440050";
        const story = {
          id,
          ...data,
          metadata: data.metadata ?? {},
          characters: [],
          comics: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.stories.set(id, story);
        return story;
      }),
      findMany: vi.fn(async () => Array.from(db.stories.values())),
      findUnique: vi.fn(async ({ where }: any) => {
        const story = db.stories.get(where.id);
        if (!story) return null;
        return {
          ...story,
          characters: db.characters.get(story.id) ?? [],
          comics: [],
        };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = db.stories.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        db.stories.set(where.id, updated);
        return {
          ...updated,
          characters: db.characters.get(where.id) ?? [],
        };
      }),
    },
    character: {
      deleteMany: vi.fn(async ({ where }: any) => {
        db.characters.set(where.storyId, []);
        return { count: 0 };
      }),
      createMany: vi.fn(async ({ data }: any) => {
        if (data.length > 0) {
          const storyId = data[0].storyId;
          db.characters.set(
            storyId,
            data.map((item: any, idx: number) => ({
              id: `char-${idx + 1}`,
              ...item,
            })),
          );
        }
        return { count: data.length };
      }),
    },
  };

  const mockAdaptationQueue = {
    enqueue: vi.fn(async (payload: any) => {
      enqueuedJobs.push(payload);
      return { id: `adapt-${payload.storyId}` };
    }),
  };

  beforeEach(async () => {
    db.stories.clear();
    db.characters.clear();
    enqueuedJobs.length = 0;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AiModule],
      controllers: [StoriesController],
      providers: [
        StoriesService,
        StoryAdaptationProcessor,
        { provide: StoryAdaptationQueueService, useValue: mockAdaptationQueue },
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

    processor = moduleFixture.get<StoryAdaptationProcessor>(
      StoryAdaptationProcessor,
    );
  });

  afterEach(async () => {
    await app.close();
  });

  it("Full Sprint 2 Flow: Create -> Adapt (202) -> Worker -> Edit -> Approve (READY)", async () => {
    // 1. Create Story
    const createRes = await request(app.getHttpServer())
      .post("/api/v1/stories")
      .send({
        title: "Cậu con trai về phòng ôn bài",
        originalText:
          "Mẹ nhắc cậu con trai học bài. Một lúc sau, cậu ấy thở dài nói: Thôi, con về phòng ôn bài đây. Từ ngày hôm đó trở đi, thái độ học tập của cậu ấy đã nghiêm túc hơn rất nhiều.",
        language: "vi",
      })
      .expect(201);

    const storyId = createRes.body.id;

    // 2. Request AI adaptation -> 202 Accepted
    const adaptRes = await request(app.getHttpServer())
      .post(`/api/v1/stories/${storyId}/adapt`)
      .send({ provider: "fallback", targetPanelCount: 12 })
      .expect(202);

    expect(adaptRes.body.status).toBe("QUEUED");
    expect(enqueuedJobs).toHaveLength(1);

    // 3. Process adaptation job in Worker
    await processor.process({
      id: "job-adapt-1",
      data: enqueuedJobs[0],
    } as any);

    // 4. Verify adapted fields + characters
    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/stories/${storyId}`)
      .expect(200);

    expect(detailRes.body.summary).toBeTruthy();
    expect(detailRes.body.coreConflict).toBeTruthy();
    expect(detailRes.body.ending).toBeTruthy();
    expect(detailRes.body.metadata.adaptation.adaptationStatus).toBe(
      "COMPLETED",
    );
    expect(detailRes.body.characters.length).toBeGreaterThan(0);

    // 5. Human-in-the-loop edit
    const patchRes = await request(app.getHttpServer())
      .patch(`/api/v1/stories/${storyId}/adaptation`)
      .send({
        summary: "Câu chuyện cậu học sinh thay đổi thái độ học tập sau lời nhắc của mẹ.",
        openingHook: "Khoảnh khắc thay đổi cả kỳ thi...",
        coreConflict: "Cậu bé lười học nhưng tự nhận ra trách nhiệm.",
        ending: "Từ đó thái độ học tập nghiêm túc hơn hẳn.",
        tone: "heartwarming",
        recommendedPanelCount: 12,
        emotionalBeats: [
          { beatOrder: 1, stage: "HOOK", summary: "Mẹ nhắc nhở" },
          { beatOrder: 2, stage: "PUNCHLINE", summary: "Cậu bé quyết tâm ôn bài" },
        ],
        characters: [
          {
            name: "Cậu con trai",
            description: "Học sinh mặc áo xanh đeo balo",
            appearance: {
              gender: "male",
              ageGroup: "teen",
              hairStyle: "messy black hair",
              distinctiveFeatures: "minimalist dot eyes",
            },
          },
        ],
      })
      .expect(200);

    expect(patchRes.body.metadata.adaptation.editedByHuman).toBe(true);
    expect(patchRes.body.characters[0].name).toBe("Cậu con trai");

    // 6. Approve Story -> READY
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/stories/${storyId}/approve`)
      .expect(200);

    expect(approveRes.body.status).toBe("READY");
  });

  it("Generates copy-paste Google Pro Bridge prompt", async () => {
    const createRes = await request(app.getHttpServer())
      .post("/api/v1/stories")
      .send({
        title: "Truyện test prompt",
        originalText: "Nội dung mẫu ngắn gọn.",
      })
      .expect(201);

    const promptRes = await request(app.getHttpServer())
      .get(`/api/v1/stories/${createRes.body.id}/adaptation-prompt?targetPanelCount=15`)
      .expect(200);

    expect(promptRes.body.prompt).toContain("Truyện test prompt");
    expect(promptRes.body.prompt).toContain("15 panels");
  });
});
