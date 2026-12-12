import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import request from "supertest";
import { App } from "supertest/types.js";
import { PrismaModule } from "../../src/database/prisma.module.js";
import { PrismaService } from "../../src/database/prisma.service.js";
import { ImageQueueService } from "../../src/queue/image-queue.service.js";
import { ComicRendererService } from "../../src/modules/renderer/comic-renderer.service.js";
import { RendererController } from "../../src/modules/renderer/renderer.controller.js";
import { CloudflareImageProvider } from "../../src/modules/images/providers/cloudflare-image.provider.js";
import { FallbackSvgImageProvider } from "../../src/modules/images/providers/fallback-svg-image.provider.js";
import { GeminiImageProvider } from "../../src/modules/images/providers/gemini-image.provider.js";
import { OpenAiImageProvider } from "../../src/modules/images/providers/openai-image.provider.js";
import { ImageGenerationService } from "../../src/modules/images/image-generation.service.js";
import { ImagesController } from "../../src/modules/images/images.controller.js";
import { PromptBuilderService } from "../../src/modules/images/prompt-builder.service.js";
import { StorageService } from "../../src/modules/images/storage.service.js";

describe("Comic Rendering Engine & Social Export Integration Flow (Sprint 6)", () => {
  let app: INestApplication<App>;
  const testStorageDir = path.resolve(process.cwd(), "storage-render-test-tmp");

  const comicId = "550e8400-e29b-41d4-a716-446655440088";
  const versionId = "550e8400-e29b-41d4-a716-446655440091";
  const panel1Id = "550e8400-e29b-41d4-a716-446655440061";
  const panel2Id = "550e8400-e29b-41d4-a716-446655440062";

  const db = {
    assets: new Map<string, any>(),
  };

  const mockPrisma: any = {
    comicVersion: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where.id !== versionId) return null;
        return {
          id: versionId,
          comicId,
          versionNumber: 1,
          comic: { id: comicId, title: "Cậu con trai về phòng ôn bài" },
          panels: [
            {
              id: panel1Id,
              panelNumber: 1,
              narration: "Một lúc sau, cậu ấy thở dài nói:",
              dialogue: [
                {
                  speaker: "Cậu con trai",
                  text: "Thôi, con về phòng ôn bài đây.",
                  position: "top-right",
                },
              ],
              assets: [],
            },
            {
              id: panel2Id,
              panelNumber: 2,
              narration:
                "Từ ngày hôm đó trở đi, thái độ học tập của cậu ấy đã nghiêm túc hơn rất nhiều.",
              dialogue: [],
              assets: [],
            },
          ],
        };
      }),
    },
    asset: {
      create: vi.fn(async ({ data }: any) => {
        const id = `550e8400-e29b-41d4-a716-44665544080${db.assets.size + 1}`;
        const { fileSize: _ignored, ...rest } = data;
        const asset = { id, ...rest, createdAt: new Date() };
        db.assets.set(id, asset);
        return asset;
      }),
      findUnique: vi.fn(async ({ where }: any) =>
        db.assets.get(where.id) ?? null,
      ),
      findMany: vi.fn(async ({ where }: any) =>
        [...db.assets.values()].filter(
          (asset) =>
            asset.type === where.type &&
            where.panelId?.in?.includes(asset.panelId),
        ),
      ),
    },
  };

  beforeEach(async () => {
    process.env.STORAGE_PROVIDER = "local";
    process.env.STORAGE_LOCAL_PATH = testStorageDir;
    db.assets.clear();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [PrismaModule],
      controllers: [ImagesController, RendererController],
      providers: [
        StorageService,
        PromptBuilderService,
        CloudflareImageProvider,
        GeminiImageProvider,
        OpenAiImageProvider,
        FallbackSvgImageProvider,
        ImageGenerationService,
        ComicRendererService,
        {
          provide: ImageQueueService,
          useValue: { enqueueCharacterSheet: vi.fn(), enqueuePanelImage: vi.fn() },
        },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    await rm(testStorageDir, { recursive: true, force: true });
  });

  it("Renders Vietnamese comic pages (1080x1350 PNG) with SVG speech bubbles and allows PNG download", async () => {
    // 1. Render in CAROUSEL mode (2 panels -> 2 pages)
    const renderRes = await request(app.getHttpServer())
      .post(`/api/v1/comics/${comicId}/versions/${versionId}/render`)
      .send({ layoutMode: "CAROUSEL" })
      .expect(200);

    expect(renderRes.body.totalPages).toBe(2);
    expect(renderRes.body.pages[0].width).toBe(1080);
    expect(renderRes.body.pages[0].height).toBe(1350);

    const page1Id = renderRes.body.pages[0].id;

    // 2. Download PNG binary and verify Sharp metadata
    const downloadRes = await request(app.getHttpServer())
      .get(`/api/v1/assets/${page1Id}/download`)
      .expect(200);

    expect(downloadRes.headers["content-type"]).toContain("image/png");
    expect(downloadRes.headers["content-disposition"]).toContain(
      "pengu_v1_slide-01_",
    );

    const meta = await sharp(downloadRes.body).metadata();
    expect(meta.width).toBe(1080);
    expect(meta.height).toBe(1350);
  });
});
