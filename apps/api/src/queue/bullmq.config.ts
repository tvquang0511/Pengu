import type { WorkerOptions } from "bullmq";
import { Redis } from "ioredis";

/**
 * Create an ioredis connection compatible with both:
 * - Managed Redis URLs with TLS (e.g. Upstash: rediss://default:<pass>@<host>.upstash.io:6379)
 * - Local Docker Redis (REDIS_HOST + REDIS_PORT)
 */
export function createBullRedisConnection(): Redis {
  const redisUrl = process.env.REDIS_URL?.trim();

  if (redisUrl) {
    const useTls = redisUrl.startsWith("rediss://");
    return new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      ...(useTls ? { tls: {} } : {}),
    });
  }

  return new Redis({
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
  });
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/**
 * Upstash-friendly BullMQ Worker options:
 * - drainDelay (seconds): how long a worker waits before polling again when the queue is empty.
 *   Default in BullMQ is 5s; raising to 30s cuts idle Redis commands by ~6x while still
 *   picking up newly pushed jobs immediately via blocking BZPOPMIN.
 * - stalledInterval (ms): how often BullMQ scans for stalled jobs.
 *   Default is 30,000ms (30s); raising to 300,000ms (5m) cuts background scans by 10x.
 * - lockDuration (ms): 60,000ms avoids frequent lock-renewal pings during AI/image generation.
 * - concurrency: 1 keeps memory safe on Render Free (512MB RAM) when Sharp processes images.
 */
export const BULLMQ_WORKER_OPTIONS: Omit<WorkerOptions, "connection"> = {
  concurrency: parsePositiveInt(process.env.BULLMQ_CONCURRENCY, 1),
  drainDelay: parsePositiveInt(process.env.BULLMQ_DRAIN_DELAY_SEC, 30),
  stalledInterval: parsePositiveInt(
    process.env.BULLMQ_STALLED_INTERVAL_MS,
    300_000,
  ),
  lockDuration: 60_000,
};
