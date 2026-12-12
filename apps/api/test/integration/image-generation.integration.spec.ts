import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import request from "supertest";
import { App } from "supertest/types.js";
import { PrismaModule } from "../../src/database/prisma.module.js";
import { PrismaService } from "../../src/database/prisma.service.js";
import { ImageGenerationProcessor } from "../../src/queue/image-generation.processor.js";
import { ImageQueueService } from "../../src/queue/image-queue.service.js";
import { CloudflareImageProvider } from "../../src/modules/images/providers/cloudflare-image.provider.js";
import { FallbackSvgImageProvider } from "../../src/modules/images/providers/fallback-svg-image.provider.js";
import { GeminiImageProvider } from "../../src/modules/images/providers/gemini-image.provider.js";
import { OpenAiImageProvider } from "../../src/modules/images/providers/openai-image.provider.js";
import { ImageGenerationService } from "../../src/modules/images/image-generation.service.js";
import { ComicRendererService } from "../../src/modules/renderer/comic-renderer.service.js";
import { ImagesController } from "../../src/modules/images/images.controller.js";
import { PanelUploadService } from "../../src/modules/images/panel-upload.service.js";
import { PromptBuilderService } from "../../src/modules/images/prompt-builder.service.js";
import { StorageService } from "../../src/modules/images/storage.service.js";

describe("Character & Image Generation Engine Integration Flow (Sprint 5)", () => {
  let app: INestApplication<App>;
  let processor: ImageGenerationProcessor;
  const testStorageDir = path.resolve(process.cwd(), "storage-test-tmp");

  const charId = "550e8400-e29b-41d4-a716-446655440077";
  const comicId = "550e8400-e29b-41d4-a716-446655440088";
  const versionId = "550e8400-e29b-41d4-a716-446655440091";
  const panelId = "550e8400-e29b-41d4-a716-446655440061";

  const db = {
    characterReferences: [] as any[],
    assets: new Map<string, any>(),
    generationJobs: [] as any[],
    panel: {
      id: panelId,
      comicVersionId: versionId,
      panelNumber: 1,
      sceneDescription: "Cậu con trai đứng trước cửa phòng ôn bài",
      actionDescription: "Thở dài và bước vào phòng",
      expressionDescription: "hơi mệt mỏi",
      cameraAngle: "MEDIUM_SHOT",
      background: "Cửa phòng ngủ đơn giản",
      status: "APPROVED",
      imagePrompt: null as string | null,
    },
  };

  const characterObj = {
    id: charId,
    name: "Cậu con trai",
    description: "Học sinh mặc áo xanh",
    appearance: {
      gender: "male",
      ageGroup: "teen",
      hairStyle: "messy black hair",
      distinctiveFeatures: "minimalist dot eyes",
    },
    clothing: { top: "blue t-shirt", colors: "pastel blue" },
    personality: { traits: ["nghiêm túc"] },
    artStyle: {
      basePrompt: "Simple hand-drawn 2D webcomic, clean ink lines, no text",
      negativePrompt: "text, watermark",
    },
  };

  const enqueuedImageJobs: any[] = [];

  const mockPrisma: any = {
    $transaction: vi.fn(async (arg: any) => {
      if (typeof arg === "function") return arg(mockPrisma);
      return Promise.all(arg);
    }),
    character: {
      findUnique: vi.fn(async ({ where }: any) =>
        where.id === charId
          ? { ...characterObj, references: db.characterReferences }
          : null,
      ),
    },
    characterReference: {
      create: vi.fn(async ({ data }: any) => {
        const ref = {
          id: `550e8400-e29b-41d4-a716-44665544050${db.characterReferences.length + 1}`,
          ...data,
        };
        db.characterReferences.push(ref);
        return ref;
      }),
      findUnique: vi.fn(async ({ where }: any) =>
        db.characterReferences.find((r) => r.id === where.id) ?? null,
      ),
    },
    comicVersion: {
      findUnique: vi.fn(async ({ where }: any) =>
        where.id === versionId
          ? {
              id: versionId,
              comicId,
              versionNumber: 1,
              panels: [db.panel],
            }
          : null,
      ),
    },
    panel: {
      findUnique: vi.fn(async ({ where }: any) =>
        where.id === panelId
          ? {
              ...db.panel,
              comicVersion: {
                id: versionId,
                comicId,
                versionNumber: 1,
                comic: { artStyle: characterObj.artStyle },
              },
              characters: [{ character: characterObj, action: "đứng", expression: "thở dài" }],
              generationJobs: db.generationJobs,
            }
          : null,
      ),
      update: vi.fn(async ({ data }: any) => {
        db.panel = { ...db.panel, ...data };
        return db.panel;
      }),
    },
    asset: {
      updateMany: vi.fn(async ({ where, data }: any) => {
        for (const [k, v] of db.assets.entries()) {
          if (v.panelId === where.panelId) {
            db.assets.set(k, { ...v, ...data });
          }
        }
        return { count: db.assets.size };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = db.assets.get(where.id);
        const updated = { ...existing, ...data };
        db.assets.set(where.id, updated);
        return updated;
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = `550e8400-e29b-41d4-a716-44665544060${db.assets.size + 1}`;
        const asset = { id, ...data, createdAt: new Date() };
        db.assets.set(id, asset);
        return asset;
      }),
      findUnique: vi.fn(async ({ where }: any) =>
        db.assets.get(where.id) ?? null,
      ),
    },
    generationJob: {
      create: vi.fn(async ({ data }: any) => {
        const job = {
          id: `550e8400-e29b-41d4-a716-44665544070${db.generationJobs.length + 1}`,
          ...data,
        };
        db.generationJobs.push(job);
        return job;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = db.generationJobs.findIndex((j) => j.id === where.id);
        if (idx >= 0) {
          db.generationJobs[idx] = { ...db.generationJobs[idx], ...data };
          return db.generationJobs[idx];
        }
        return null;
      }),
    },
  };

  const mockImageQueue = {
    enqueueCharacterSheet: vi.fn(
      async (characterId: string, provider = "fallback") => {
        const payload = { type: "character-sheet", characterId, provider };
        enqueuedImageJobs.push(payload);
        return { id: `cs-${characterId}` };
      },
    ),
    enqueuePanelImage: vi.fn(async (pId: string, opts?: any) => {
      const payload = {
        type: "panel-image",
        panelId: pId,
        promptOverride: opts?.promptOverride,
        provider: opts?.provider ?? "fallback",
      };
      enqueuedImageJobs.push(payload);
      return { id: `pi-${pId}` };
    }),
  };

  beforeEach(async () => {
    process.env.STORAGE_PROVIDER = "local";
    process.env.STORAGE_LOCAL_PATH = testStorageDir;
    db.characterReferences.length = 0;
    db.assets.clear();
    db.generationJobs.length = 0;
    enqueuedImageJobs.length = 0;
    db.panel.imagePrompt = null;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule],
      controllers: [ImagesController],
      providers: [
        StorageService,
        PromptBuilderService,
        CloudflareImageProvider,
        GeminiImageProvider,
        OpenAiImageProvider,
        FallbackSvgImageProvider,
        ImageGenerationService,
        PanelUploadService,
        ComicRendererService,
        ImageGenerationProcessor,
        { provide: ImageQueueService, useValue: mockImageQueue },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    processor = moduleFixture.get<ImageGenerationProcessor>(
      ImageGenerationProcessor,
    );
  });

  afterEach(async () => {
    await app.close();
    await rm(testStorageDir, { recursive: true, force: true });
  });

  it("Generates Character Sheet, generates panel image, regenerates single panel, selects asset, and streams PNG", async () => {
    // 1. Character Reference Sheet
    await request(app.getHttpServer())
      .post(`/api/v1/characters/${charId}/reference-sheet`)
      .send({ provider: "fallback" })
      .expect(202);

    await processor.process({
      id: "job-cs",
      data: enqueuedImageJobs[0],
    } as any);

    expect(db.characterReferences).toHaveLength(1);
    expect(db.characterReferences[0].isPrimary).toBe(true);

    // 2. Generate images for ComicVersion
    await request(app.getHttpServer())
      .post(`/api/v1/comics/${comicId}/versions/${versionId}/generate-images`)
      .send({ provider: "fallback" })
      .expect(202);

    await processor.process({
      id: "job-p1",
      data: enqueuedImageJobs[1],
    } as any);

    expect(db.assets.size).toBe(1);
    const firstAsset = Array.from(db.assets.values())[0];
    expect(firstAsset.isSelected).toBe(true);

    // 3. Regenerate single panel with custom prompt
    await request(app.getHttpServer())
      .post(`/api/v1/panels/${panelId}/regenerate`)
      .send({
        promptOverride: "Custom close-up expression of boy smiling",
        provider: "fallback",
      })
      .expect(202);

    await processor.process({
      id: "job-p1-regen",
      data: enqueuedImageJobs[2],
    } as any);

    expect(db.assets.size).toBe(2);
    expect(db.generationJobs).toHaveLength(2);
    expect(db.generationJobs[1].attemptNumber).toBe(2);

    const allAssets = Array.from(db.assets.values());
    expect(allAssets[0].isSelected).toBe(false);
    expect(allAssets[1].isSelected).toBe(true);

    // 4. Select first asset back
    await request(app.getHttpServer())
      .post(`/api/v1/panels/${panelId}/select-asset`)
      .send({ assetId: firstAsset.id })
      .expect(200);

    expect(db.assets.get(firstAsset.id).isSelected).toBe(true);
    expect(db.assets.get(allAssets[1].id).isSelected).toBe(false);

    // 5. Stream PNG binary via /api/v1/assets/:id/content
    const imgRes = await request(app.getHttpServer())
      .get(`/api/v1/assets/${firstAsset.id}/content`)
      .expect(200);

    expect(imgRes.headers["content-type"]).toContain("image/png");
    expect(imgRes.body.length).toBeGreaterThan(100);
  });

  it("Returns panel prompt, uploads manual PNG asset, and supports CloudflareImageProvider (0đ)", async () => {
    // 1. Get built prompt for copy-paste
    const promptRes = await request(app.getHttpServer())
      .get(`/api/v1/panels/${panelId}/prompt`)
      .expect(200);

    expect(promptRes.body.panelNumber).toBe(1);
    expect(promptRes.body.prompt).toContain("NO text");

    // 2. Upload manual PNG image
    const samplePng = await sharp({
      create: {
        width: 64,
        height: 64,
        channels: 4,
        background: { r: 240, g: 245, b: 255, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const uploadRes = await request(app.getHttpServer())
      .post(`/api/v1/panels/${panelId}/upload-asset`)
      .send({
        imageBase64: `data:image/png;base64,${samplePng.toString("base64")}`,
        mimeType: "image/png",
        fileName: "my-gemini-panel.png",
      })
      .expect(201);

    expect(uploadRes.body.asset.isSelected).toBe(true);
    expect(uploadRes.body.asset.metadata.provider).toBe("manual-upload");

    // 3. Test CloudflareImageProvider with mocked response
    process.env.CLOUDFLARE_ACCOUNT_ID = "test-acc-id";
    process.env.CLOUDFLARE_API_TOKEN = "test-cf-token";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          result: { image: samplePng.toString("base64") },
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const cfProvider = new CloudflareImageProvider();
    expect(cfProvider.isConfigured()).toBe(true);
    const cfResult = await cfProvider.generateImage({
      prompt: "Simple minimalist webcomic panel, no text",
    });

    expect(cfResult.provider).toBe("cloudflare");
    expect(cfResult.actualCost).toBe(0);
    expect(cfResult.buffer.length).toBeGreaterThan(50);

    fetchSpy.mockRestore();
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
    delete process.env.CLOUDFLARE_API_TOKEN;
  });
});
