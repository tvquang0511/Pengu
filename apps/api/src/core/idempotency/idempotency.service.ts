import { ConflictException, Injectable, Logger } from "@nestjs/common";
import { createHash } from "node:crypto";
import { PrismaService } from "../../database/prisma.service.js";

export type IdempotencyScope =
  | "create_comic"
  | "create_version"
  | "generate_images"
  | "render_version"
  | "social_publish";

export function extractIdempotencyKey(
  headers?: Record<string, string | string[] | undefined>,
  body?: unknown,
): string | undefined {
  const fromHeader =
    headers?.["idempotency-key"] ?? headers?.["x-idempotency-key"];
  if (typeof fromHeader === "string" && fromHeader.trim()) {
    return fromHeader.trim().slice(0, 120);
  }
  if (Array.isArray(fromHeader) && fromHeader[0]?.trim()) {
    return fromHeader[0].trim().slice(0, 120);
  }
  if (body && typeof body === "object" && "idempotencyKey" in body) {
    const val = (body as Record<string, unknown>).idempotencyKey;
    if (typeof val === "string" && val.trim()) {
      return val.trim().slice(0, 120);
    }
  }
  return undefined;
}

function canonicalizePayload(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return JSON.stringify(payload ?? null);
  }
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(payload as Record<string, unknown>).sort()) {
    if (key === "idempotencyKey") continue;
    clone[key] = (payload as Record<string, unknown>)[key];
  }
  return JSON.stringify(clone);
}

export function hashIdempotencyPayload(payload: unknown): string {
  return createHash("sha256").update(canonicalizePayload(payload)).digest("hex");
}

@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(private readonly prisma: PrismaService) {}

  async execute<T>(params: {
    key?: string;
    scope: IdempotencyScope;
    payload: unknown;
    ownerId?: string;
    lockTimeoutSec?: number;
    ttlHours?: number;
    handler: () => Promise<T>;
  }): Promise<T> {
    const rawKey = params.key?.trim();
    if (!rawKey) {
      return params.handler();
    }

    const ownerId = params.ownerId ?? "default";
    const scopedKey = `${ownerId}:${params.scope}:${rawKey}`.slice(0, 180);
    const requestHash = hashIdempotencyPayload(params.payload);
    const now = new Date();
    const lockTimeoutMs = Math.max(15, params.lockTimeoutSec ?? 120) * 1000;
    const lockedUntil = new Date(now.getTime() + lockTimeoutMs);
    const expiresAt = new Date(
      now.getTime() + Math.max(1, params.ttlHours ?? 24) * 3_600_000,
    );

    let acquired = false;
    try {
      await this.prisma.idempotencyRecord.create({
        data: {
          ownerId,
          key: scopedKey,
          scope: params.scope,
          requestHash,
          status: "IN_PROGRESS",
          lockedUntil,
          expiresAt,
        },
      });
      acquired = true;
    } catch (err: any) {
      const code = err?.code ?? err?.cause?.code;
      if (code !== "P2002") {
        throw err;
      }
    }

    if (!acquired) {
      const existing = await this.prisma.idempotencyRecord.findUnique({
        where: { key: scopedKey },
      });

      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new ConflictException({
            errorCode: "IDEMPOTENCY_PAYLOAD_MISMATCH",
            retryable: false,
            message: `Idempotency-Key "${rawKey}" đã được dùng với dữ liệu đầu vào khác.`,
          });
        }

        if (existing.status === "COMPLETED") {
          const cached = existing.responseJson as Record<string, unknown> | null;
          if (cached && typeof cached === "object" && !Array.isArray(cached)) {
            return { ...cached, _idempotentReplay: true } as T;
          }
          return cached as T;
        }

        if (
          existing.status === "IN_PROGRESS" &&
          existing.lockedUntil.getTime() > now.getTime()
        ) {
          throw new ConflictException({
            errorCode: "IDEMPOTENCY_IN_PROGRESS",
            retryable: true,
            message: `Yêu cầu với Idempotency-Key "${rawKey}" đang được xử lý. Vui lòng chờ rồi thử lại.`,
          });
        }

        // Stale IN_PROGRESS lock or previous FAILED attempt -> allow takeover
        await this.prisma.idempotencyRecord.update({
          where: { key: scopedKey },
          data: {
            status: "IN_PROGRESS",
            errorMessage: null,
            lockedUntil,
            expiresAt,
          },
        });
      }
    }

    try {
      const result = await params.handler();
      await this.prisma.idempotencyRecord.update({
        where: { key: scopedKey },
        data: {
          status: "COMPLETED",
          responseJson: (result ?? null) as any,
          errorMessage: null,
        },
      });
      return result;
    } catch (err) {
      await this.prisma.idempotencyRecord
        .update({
          where: { key: scopedKey },
          data: {
            status: "FAILED",
            errorMessage: err instanceof Error ? err.message : String(err),
          },
        })
        .catch((updateErr) =>
          this.logger.warn(
            `Failed to mark idempotency key ${scopedKey} FAILED: ${String(updateErr)}`,
          ),
        );
      throw err;
    }
  }

  async cleanupExpired(): Promise<number> {
    const res = await this.prisma.idempotencyRecord.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return res.count;
  }
}
