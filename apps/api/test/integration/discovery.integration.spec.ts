import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import request from "supertest";
import { App } from "supertest/types.js";
import { PrismaModule } from "../../src/database/prisma.module.js";
import { PrismaService } from "../../src/database/prisma.service.js";
import { StoryAdaptationQueueService } from "../../src/queue/story-adaptation-queue.service.js";
import { StoryScoringQueueService } from "../../src/queue/story-scoring-queue.service.js";
import { StoryScoringProcessor } from "../../src/queue/story-scoring.processor.js";
import { AiModule } from "../../src/modules/ai/ai.module.js";
import { DiscoveryCandidatesService } from "../../src/modules/discovery/discovery-candidates.service.js";
import { DiscoveryController } from "../../src/modules/discovery/discovery.controller.js";
import { DiscoveryIngestService } from "../../src/modules/discovery/discovery-ingest.service.js";
import { DiscoveryService } from "../../src/modules/discovery/discovery.service.js";
import { DiscoverySourcesController } from "../../src/modules/discovery/discovery-sources.controller.js";
import { DiscoverySourcesService } from "../../src/modules/discovery/discovery-sources.service.js";

describe("Content Intelligence / Discovery Integration Flow (Sprint 4 + Stage 1)", () => {
  let app: INestApplication<App>;
  let processor: StoryScoringProcessor;

  const db = {
    stories: new Map<string, any>(),
    sources: new Map<string, any>(),
  };
  let idCounter = 1;
  let sourceIdCounter = 1;
  const scoringJobs: any[] = [];
  const adaptationJobs: any[] = [];

  const mockPrisma: any = {
    story: {
      findMany: vi.fn(async () => Array.from(db.stories.values())),
      findUnique: vi.fn(async ({ where }: any) => db.stories.get(where.id) ?? null),
      create: vi.fn(async ({ data }: any) => {
        const id = `550e8400-e29b-41d4-a716-44665544010${idCounter++}`;
        const story = {
          id,
          ...data,
          characters: [],
          comics: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.stories.set(id, story);
        return story;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = db.stories.get(where.id);
        const updated = { ...existing, ...data, updatedAt: new Date() };
        db.stories.set(where.id, updated);
        return updated;
      }),
    },
    discoverySource: {
      count: vi.fn(async () => db.sources.size),
      findMany: vi.fn(async ({ where }: any = {}) => {
        const all = Array.from(db.sources.values());
        if (where?.isEnabled !== undefined) {
          return all.filter((s) => s.isEnabled === where.isEnabled);
        }
        return all;
      }),
      findUnique: vi.fn(async ({ where }: any) => db.sources.get(where.id) ?? null),
      createMany: vi.fn(async ({ data }: any) => {
        for (const item of data) {
          const id = `660e8400-e29b-41d4-a716-44665544010${sourceIdCounter++}`;
          db.sources.set(id, {
            id,
            totalCollected: 0,
            lastFetchedAt: null,
            lastError: null,
            ...item,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
        return { count: data.length };
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = `660e8400-e29b-41d4-a716-44665544010${sourceIdCounter++}`;
        const created = {
          id,
          totalCollected: 0,
          lastFetchedAt: null,
          lastError: null,
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        db.sources.set(id, created);
        return created;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = db.sources.get(where.id);
        const nextTotal =
          typeof data.totalCollected === "object" &&
          data.totalCollected?.increment !== undefined
            ? (existing.totalCollected ?? 0) + data.totalCollected.increment
            : (data.totalCollected ?? existing.totalCollected);
        const updated = {
          ...existing,
          ...data,
          totalCollected: nextTotal,
          updatedAt: new Date(),
        };
        db.sources.set(where.id, updated);
        return updated;
      }),
      delete: vi.fn(async ({ where }: any) => {
        const existing = db.sources.get(where.id);
        db.sources.delete(where.id);
        return existing;
      }),
    },
  };

  const mockScoringQueue = {
    enqueue: vi.fn(async (storyId: string, provider = "fallback") => {
      scoringJobs.push({ storyId, provider });
      return { id: `score-${storyId}` };
    }),
  };

  const mockAdaptationQueue = {
    enqueue: vi.fn(async (payload: any) => {
      adaptationJobs.push(payload);
      return { id: `adapt-${payload.storyId}` };
    }),
  };

  const sampleRssXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0">
    <channel>
      <title>Chuyện Đời Thường</title>
      <item>
        <title>Bất ngờ với lời hứa của cậu con trai</title>
        <link>https://example.com/stories/1</link>
        <description><![CDATA[<p>Một lúc sau, cậu ấy thở dài nói: "Thôi, con về phòng ôn bài đây."</p><p>Mẹ đứng nhìn theo đầy ngạc nhiên.</p>]]></description>
      </item>
      <item>
        <title>Chuyện đi làm sáng thứ Hai</title>
        <link>https://example.com/stories/2</link>
        <description><![CDATA[<p>Đặt 5 cái báo thức nhưng vẫn ngủ quên tới 8h45.</p>]]></description>
      </item>
    </channel>
  </rss>`;

  beforeEach(async () => {
    db.stories.clear();
    db.sources.clear();
    scoringJobs.length = 0;
    adaptationJobs.length = 0;
    idCounter = 1;
    sourceIdCounter = 1;

    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(sampleRssXml, {
          status: 200,
          headers: { "Content-Type": "application/rss+xml" },
        }),
    );

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule, AiModule],
      controllers: [DiscoveryController, DiscoverySourcesController],
      providers: [
        DiscoveryIngestService,
        DiscoveryCandidatesService,
        DiscoverySourcesService,
        DiscoveryService,
        StoryScoringProcessor,
        { provide: StoryScoringQueueService, useValue: mockScoringQueue },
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

    processor = moduleFixture.get<StoryScoringProcessor>(StoryScoringProcessor);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  it("Collects RSS, deduplicates, scores via AI worker, filters by minScore, and approves to trigger adaptation", async () => {
    // 1. Collect RSS -> 2 stories created, 0 duplicates
    const collectRes1 = await request(app.getHttpServer())
      .post("/api/v1/discovery/collect/rss")
      .send({
        feedUrl: "https://example.com/rss.xml",
        sourceName: "Đời Thường Feed",
        limit: 5,
        autoScore: true,
      })
      .expect(201);

    expect(collectRes1.body.collectedCount).toBe(2);
    expect(collectRes1.body.skippedDuplicates).toBe(0);
    expect(scoringJobs).toHaveLength(2);

    // 2. Collect same RSS again -> 0 created, 2 skippedDuplicates
    const collectRes2 = await request(app.getHttpServer())
      .post("/api/v1/discovery/collect/rss")
      .send({
        feedUrl: "https://example.com/rss.xml",
        limit: 5,
      })
      .expect(201);

    expect(collectRes2.body.collectedCount).toBe(0);
    expect(collectRes2.body.skippedDuplicates).toBe(2);

    // 3. Process scoring jobs via StoryScoringProcessor (using fallback)
    for (const job of scoringJobs) {
      await processor.process({
        id: `job-${job.storyId}`,
        data: { storyId: job.storyId, provider: "fallback" },
      } as any);
    }

    // 4. List candidates filtered by minScore=60
    const listRes = await request(app.getHttpServer())
      .get("/api/v1/discovery/candidates?minScore=60&decision=PENDING")
      .expect(200);

    expect(listRes.body).toHaveLength(2);
    expect(listRes.body[0].metadata.discovery.scoringStatus).toBe("COMPLETED");
    expect(listRes.body[0].metadata.discovery.score.overallScore).toBeGreaterThanOrEqual(60);

    // 5. Approve top candidate (Human Checkpoint #1) -> triggers adaptation
    const topCandidateId = listRes.body[0].id;
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/discovery/candidates/${topCandidateId}/decision`)
      .send({ decision: "APPROVED", autoAdapt: true })
      .expect(200);

    expect(approveRes.body.metadata.discovery.decision).toBe("APPROVED");
    expect(adaptationJobs).toHaveLength(1);
    expect(adaptationJobs[0].storyId).toBe(topCandidateId);
  });

  it("Auto-seeds default Vietnamese Tam su RSS sources, supports CRUD, and runs all enabled sources", async () => {
    const listRes = await request(app.getHttpServer())
      .get("/api/v1/discovery/sources")
      .expect(200);

    expect(listRes.body).toHaveLength(3);
    expect(listRes.body[0].name).toContain("VnExpress");

    const createRes = await request(app.getHttpServer())
      .post("/api/v1/discovery/sources")
      .send({
        name: "Custom Tam Su Feed",
        type: "RSS",
        category: "tinh-yeu",
        config: { feedUrl: "https://example.com/custom.rss", limit: 5 },
      })
      .expect(201);

    expect(createRes.body.name).toBe("Custom Tam Su Feed");

    await request(app.getHttpServer())
      .patch(`/api/v1/discovery/sources/${createRes.body.id}`)
      .send({ isEnabled: false })
      .expect(200);

    const runAllRes = await request(app.getHttpServer())
      .post("/api/v1/discovery/sources/run-all")
      .expect(200);

    expect(runAllRes.body.sourcesRun).toBe(3);
    expect(runAllRes.body.summaries).toHaveLength(3);
  });
});
