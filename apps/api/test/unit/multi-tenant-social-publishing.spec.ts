import { createHmac } from "node:crypto";
import { BadRequestException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { FacebookPublisher } from "../../src/modules/publish/providers/facebook.publisher.js";
import { InstagramPublisher } from "../../src/modules/publish/providers/instagram.publisher.js";
import { SocialPublisherRegistry } from "../../src/modules/publish/providers/social-publisher.registry.js";
import { TelegramPublisher } from "../../src/modules/publish/providers/telegram.publisher.js";
import { TikTokPublisher } from "../../src/modules/publish/providers/tiktok.publisher.js";
import { WebhookPublisher } from "../../src/modules/publish/providers/webhook.publisher.js";
import { SocialAccountsService } from "../../src/modules/publish/social-accounts.service.js";
import { SocialPublishService } from "../../src/modules/publish/social-publish.service.js";
import { encryptToken } from "../../src/modules/publish/token-crypto.util.js";

function makeRegistry(storageMock?: any) {
  return new SocialPublisherRegistry(
    new FacebookPublisher(),
    new InstagramPublisher(),
    new TikTokPublisher(),
    new TelegramPublisher(storageMock),
    new WebhookPublisher(),
  );
}

describe("Multi-Tenant Social Publishing SaaS", () => {
  describe("TelegramPublisher", () => {
    it("uploads local buffers via multipart FormData, splits >10 slides, and sends follow-up caption when >1024 chars", async () => {
      const storageMock = {
        readFileBuffer: vi.fn().mockResolvedValue(Buffer.from("png-bytes")),
      };
      const publisher = new TelegramPublisher(storageMock as any);

      const calls: Array<{ url: string; init?: RequestInit }> = [];
      const mockFetch = vi.fn(async (url: any, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        const urlStr = String(url);
        if (urlStr.includes("/sendMediaGroup")) {
          return new Response(
            JSON.stringify({ ok: true, result: [{ message_id: 101 }] }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({ ok: true, result: { message_id: 102 } }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const slides = Array.from({ length: 12 }, (_, i) => ({
        pageNumber: i + 1,
        storageKey: `renders/comic-1/slide-${i + 1}.png`,
        publicUrl: null,
      }));
      const longCaption = "Dòng mở đầu chữa lành.\n" + "A".repeat(1200);

      const res = await publisher.publish(
        {
          externalAccountId: "@pengu_test",
          accessToken: "123:bot-token",
          caption: longCaption,
          slides,
        },
        mockFetch,
      );

      expect(storageMock.readFileBuffer).toHaveBeenCalledTimes(12);
      // 2 sendMediaGroup calls (10 + 2) + 1 sendMessage follow-up for long caption
      expect(calls.filter((c) => c.url.includes("/sendMediaGroup"))).toHaveLength(
        2,
      );
      expect(calls.filter((c) => c.url.includes("/sendMessage"))).toHaveLength(
        1,
      );
      expect(res.remotePostId).toBe("101");
      expect(res.remoteUrl).toBe("https://t.me/pengu_test/101");
      expect(res.metadata?.albumsSent).toBe(2);
      expect(res.metadata?.followUpCaptionSent).toBe(true);
    });

    it("verifies bot token and chat access in testConnection", async () => {
      const publisher = new TelegramPublisher();
      const mockFetch = vi.fn(async (url: any) => {
        if (String(url).includes("/getMe")) {
          return new Response(
            JSON.stringify({ ok: true, result: { username: "pengu_bot" } }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            ok: true,
            result: { title: "Pengu Channel", type: "channel" },
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const res = await publisher.testConnection(
        { externalAccountId: "@pengu_channel", accessToken: "123:abc" },
        mockFetch,
      );
      expect(res.ok).toBe(true);
      expect(res.displayName).toBe("Pengu Channel");
    });
  });

  describe("WebhookPublisher", () => {
    it("delivers payload with valid HMAC-SHA256 X-Pengu-Signature header", async () => {
      const publisher = new WebhookPublisher();
      let capturedHeaders: Record<string, string> = {};
      let capturedBody = "";

      const mockFetch = vi.fn(async (_url: any, init?: RequestInit) => {
        capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
        capturedBody = String(init?.body ?? "");
        return new Response(
          JSON.stringify({ id: "exec-42", url: "https://n8n.local/exec/42" }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const secret = "super-webhook-secret";
      const res = await publisher.publish(
        {
          externalAccountId: "https://n8n.example.com/webhook/pengu",
          accessToken: secret,
          caption: "Test webhook caption",
          slides: [
            { pageNumber: 1, storageKey: "s1.png", publicUrl: null },
          ],
        },
        mockFetch,
      );

      const ts = capturedHeaders["X-Pengu-Timestamp"];
      const expectedSig = createHmac("sha256", secret)
        .update(`${ts}.${capturedBody}`)
        .digest("hex");

      expect(capturedHeaders["X-Pengu-Signature"]).toBe(
        `t=${ts},v1=${expectedSig}`,
      );
      expect(res.remotePostId).toBe("exec-42");
      expect(res.remoteUrl).toBe("https://n8n.local/exec/42");
    });
  });

  describe("InstagramPublisher", () => {
    it("splits >10 slides into 2 carousel posts when overflowStrategy is SPLIT_PARTS", async () => {
      const publisher = new InstagramPublisher();
      let idCounter = 1;
      const mockFetch = vi.fn(async (url: any) => {
        const u = String(url);
        if (u.includes("fields=status_code")) {
          return new Response(JSON.stringify({ status_code: "FINISHED" }), {
            status: 200,
          });
        }
        if (u.includes("fields=permalink")) {
          return new Response(
            JSON.stringify({ permalink: "https://instagram.com/p/abc" }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ id: `ig_${idCounter++}` }), {
          status: 200,
        });
      }) as unknown as typeof fetch;

      const imageUrls = Array.from(
        { length: 12 },
        (_, i) => `https://cdn.example.com/slide-${i + 1}.png`,
      );

      const res = await publisher.publish(
        {
          externalAccountId: "17841400001",
          accessToken: "ig-token",
          caption: "Truyện 12 khung",
          imageUrls,
          overflowStrategy: "SPLIT_PARTS",
        },
        mockFetch,
      );

      expect(res.metadata?.partsPublished).toBe(2);
      expect(res.metadata?.uploadedSlides).toBe(12);
      expect(res.metadata?.truncatedTo10Slides).toBe(false);
    });
  });

  describe("SocialAccountsService (Multi-Tenant & OAuth Security)", () => {
    it("signs and verifies expiring OAuth state with ownerId and rejects tampered state", () => {
      const service = new SocialAccountsService({} as any, makeRegistry());
      const state = service.signState("tenant_alpha");
      const verified = service.verifyState(state);
      expect(verified).toEqual({ ownerId: "tenant_alpha" });

      // Tampered signature must fail
      expect(service.verifyState(`${state}x`)).toBeNull();
    });

    it("resolves Meta OAuth config from owner DB app before system DB app", async () => {
      const prismaMock = {
        socialProviderApp: {
          findMany: vi.fn().mockResolvedValue([
            {
              ownerId: "system",
              platform: "FACEBOOK",
              appId: "sys-app-id",
              appSecretEncrypted: encryptToken("sys-secret"),
              redirectUri: "https://pengu.app/cb",
              scopes: [],
              isEnabled: true,
            },
            {
              ownerId: "enterprise_1",
              platform: "FACEBOOK",
              appId: "ent-app-id",
              appSecretEncrypted: encryptToken("ent-secret"),
              redirectUri: "https://ent.app/cb",
              scopes: ["pages_manage_posts"],
              isEnabled: true,
            },
          ]),
        },
      };

      const service = new SocialAccountsService(
        prismaMock as any,
        makeRegistry(),
      );
      const cfg = await service.resolveMetaConfig("enterprise_1");
      expect(cfg.source).toBe("DB_OWNER");
      expect(cfg.appId).toBe("ent-app-id");
      expect(cfg.appSecret).toBe("ent-secret");
    });

    it("blocks IDOR deletion when account belongs to another ownerId", async () => {
      const prismaMock = {
        socialAccount: {
          findFirst: vi.fn().mockResolvedValue(null),
          delete: vi.fn(),
        },
      };
      const service = new SocialAccountsService(
        prismaMock as any,
        makeRegistry(),
      );

      await expect(
        service.deleteAccount("11111111-1111-4111-8111-111111111111", "tenant_b"),
      ).rejects.toThrow(NotFoundException);
      expect(prismaMock.socialAccount.delete).not.toHaveBeenCalled();
    });
  });

  describe("SocialPublishService (DB-First Scheduler, Quota, Local Telegram)", () => {
    const comicId = "11111111-1111-4111-8111-111111111111";
    const versionId = "22222222-2222-4222-8222-222222222222";
    const tgAccountId = "33333333-3333-4333-8333-333333333333";

    it("composes caption with signatureFooter and deduplicated defaultHashtags", () => {
      const service = new SocialPublishService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        makeRegistry(),
        { add: vi.fn() } as any,
      );

      const final = service.composeChannelCaption(
        "Nội dung truyện #pengu",
        {
          signatureFooter: "Theo dõi kênh nhé!",
          defaultHashtags: ["#pengu", "chualanh"],
        },
        2000,
      );

      expect(final).toContain("Nội dung truyện #pengu");
      expect(final).toContain("Theo dõi kênh nhé!");
      expect(final).toContain("#chualanh");
      expect(final.match(/#pengu/gi)?.length).toBe(1);
    });

    it("allows Telegram publish on localhost without HTTPS URL and stores future job in DB without Redis delay", async () => {
      const queueMock = { add: vi.fn() };
      const prismaMock = {
        socialAccount: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: tgAccountId,
              ownerId: "tenant_a",
              platform: "TELEGRAM",
              displayName: "Pengu TG",
              label: "Kênh chính",
              externalAccountId: "@pengu_tg",
              maxPostsPerDay: 5,
              signatureFooter: "— Pengu",
              defaultHashtags: ["#pengu"],
              preferredSlots: ["20:00"],
              isActive: true,
            },
          ]),
        },
        publishJob: {
          findFirst: vi.fn().mockResolvedValue(null),
          groupBy: vi.fn().mockResolvedValue([]),
          create: vi.fn().mockImplementation(async ({ data }) => ({
            id: "44444444-4444-4444-8444-444444444444",
            ...data,
          })),
        },
      };

      const storageMock = {
        getPublicUrl: vi.fn().mockReturnValue(null), // Localhost mode!
      };
      const pkgServiceMock = {
        getPublishPackage: vi.fn().mockResolvedValue({
          comicVersionId: versionId,
          caption: "Default caption",
          pages: [{ pageNumber: 1, storageKey: "renders/slide-1.png" }],
        }),
      };

      const service = new SocialPublishService(
        prismaMock as any,
        storageMock as any,
        pkgServiceMock as any,
        {} as any,
        makeRegistry(storageMock),
        queueMock as any,
      );

      const futureIso = new Date(Date.now() + 60 * 60_000).toISOString();
      const res = await service.createPublishJobs(
        comicId,
        {
          accountIds: [tgAccountId],
          scheduledAt: futureIso,
        },
        "tenant_a",
      );

      expect(res.queuedCount).toBe(1);
      expect(res.jobs[0].status).toBe("SCHEDULED");
      // DB-First Scheduler: must NOT enqueue a long-lived delayed job into BullMQ
      expect(queueMock.add).not.toHaveBeenCalled();
    });

    it("enforces maxPostsPerDay daily quota guard", async () => {
      const prismaMock = {
        socialAccount: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: tgAccountId,
              ownerId: "tenant_a",
              platform: "TELEGRAM",
              displayName: "Pengu TG",
              label: null,
              externalAccountId: "@pengu_tg",
              maxPostsPerDay: 2,
              isActive: true,
            },
          ]),
        },
        publishJob: {
          findFirst: vi.fn().mockResolvedValue(null),
          groupBy: vi
            .fn()
            .mockResolvedValue([
              { socialAccountId: tgAccountId, _count: { _all: 2 } },
            ]),
        },
      };
      const storageMock = { getPublicUrl: vi.fn().mockReturnValue(null) };
      const pkgServiceMock = {
        getPublishPackage: vi.fn().mockResolvedValue({
          comicVersionId: versionId,
          caption: "Cap",
          pages: [{ pageNumber: 1, storageKey: "renders/slide-1.png" }],
        }),
      };

      const service = new SocialPublishService(
        prismaMock as any,
        storageMock as any,
        pkgServiceMock as any,
        {} as any,
        makeRegistry(storageMock),
        { add: vi.fn() } as any,
      );

      await expect(
        service.createPublishJobs(
          comicId,
          { accountIds: [tgAccountId] },
          "tenant_a",
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("sweeps due SCHEDULED jobs atomically into QUEUED and dispatches to BullMQ", async () => {
      const queueMock = { add: vi.fn() };
      const prismaMock = {
        publishJob: {
          findMany: vi.fn().mockResolvedValue([
            { id: "job-due-1", metadata: {} },
            { id: "job-native-fb", metadata: { nativeScheduled: true } },
          ]),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      };

      const service = new SocialPublishService(
        prismaMock as any,
        {} as any,
        {} as any,
        {} as any,
        makeRegistry(),
        queueMock as any,
      );

      const promoted = await service.sweepDueScheduledJobs();
      expect(promoted).toBe(1);
      expect(prismaMock.publishJob.updateMany).toHaveBeenCalledTimes(1);
      expect(queueMock.add).toHaveBeenCalledTimes(1);
    });
  });
});
