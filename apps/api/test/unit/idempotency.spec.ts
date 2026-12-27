import { ConflictException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import {
  extractIdempotencyKey,
  IdempotencyService,
} from "../../src/core/idempotency/idempotency.service.js";

describe("IdempotencyService", () => {
  it("extracts key from header or body cleanly", () => {
    expect(
      extractIdempotencyKey({ "idempotency-key": "req-123" }, {}),
    ).toBe("req-123");
    expect(
      extractIdempotencyKey({}, { idempotencyKey: "body-456" }),
    ).toBe("body-456");
  });

  it("replays COMPLETED result on duplicate key without re-executing handler", async () => {
    const store = new Map<string, any>();
    const mockPrisma = {
      idempotencyRecord: {
        create: vi.fn(async ({ data }: any) => {
          if (store.has(data.key)) {
            const err: any = new Error("Unique constraint");
            err.code = "P2002";
            throw err;
          }
          store.set(data.key, { ...data });
          return data;
        }),
        findUnique: vi.fn(async ({ where }: any) => store.get(where.key) ?? null),
        update: vi.fn(async ({ where, data }: any) => {
          const prev = store.get(where.key);
          const next = { ...prev, ...data };
          store.set(where.key, next);
          return next;
        }),
      },
    };

    const service = new IdempotencyService(mockPrisma as any);
    const handler = vi.fn().mockResolvedValue({ comicId: "c-1", ok: true });

    const first = await service.execute({
      key: "agent-step-1",
      scope: "create_comic",
      payload: { storyId: "s-1" },
      handler,
    });
    expect(first).toEqual({ comicId: "c-1", ok: true });
    expect(handler).toHaveBeenCalledTimes(1);

    const replay = await service.execute({
      key: "agent-step-1",
      scope: "create_comic",
      payload: { storyId: "s-1" },
      handler,
    });
    expect(replay).toEqual({
      comicId: "c-1",
      ok: true,
      _idempotentReplay: true,
    });
    expect(handler).toHaveBeenCalledTimes(1);

    // Different payload with same key -> 409 conflict
    await expect(
      service.execute({
        key: "agent-step-1",
        scope: "create_comic",
        payload: { storyId: "s-OTHER" },
        handler,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("recovers stale IN_PROGRESS lock after lockTimeout expires", async () => {
    const store = new Map<string, any>();
    const mockPrisma = {
      idempotencyRecord: {
        create: vi.fn(async () => {
          const err: any = new Error("Unique constraint");
          err.code = "P2002";
          throw err;
        }),
        findUnique: vi.fn(async ({ where }: any) => store.get(where.key) ?? null),
        update: vi.fn(async ({ where, data }: any) => {
          const prev = store.get(where.key);
          const next = { ...prev, ...data };
          store.set(where.key, next);
          return next;
        }),
      },
    };

    const service = new IdempotencyService(mockPrisma as any);
    // Seed a stale IN_PROGRESS record whose lockedUntil is in the past
    const scopedKey = "default:render_version:stale-key";
    const { hashIdempotencyPayload } = await import(
      "../../src/core/idempotency/idempotency.service.js"
    );
    store.set(scopedKey, {
      key: scopedKey,
      scope: "render_version",
      requestHash: hashIdempotencyPayload({ versionId: "v1" }),
      status: "IN_PROGRESS",
      lockedUntil: new Date(Date.now() - 60_000),
      expiresAt: new Date(Date.now() + 3_600_000),
    });

    const handler = vi.fn().mockResolvedValue({ rendered: 8 });
    const out = await service.execute({
      key: "stale-key",
      scope: "render_version",
      payload: { versionId: "v1" },
      handler,
    });
    expect(out).toEqual({ rendered: 8 });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
