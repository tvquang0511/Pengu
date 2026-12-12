import { ConfigService } from "@nestjs/config";
import { describe, expect, it, vi } from "vitest";
import { AppConfigService } from "../../src/core/config/app-config.service.js";
import { validateEnv } from "../../src/core/config/env.schema.js";
import { AllExceptionsFilter } from "../../src/core/filters/all-exceptions.filter.js";
import { AppLoggerService } from "../../src/core/logger/app-logger.service.js";
import { MaintenanceService } from "../../src/modules/maintenance/maintenance.service.js";

describe("Core Config, Exception Filter & Maintenance Ops", () => {
  it("validates env schema and masks secrets in safe config summary", () => {
    const valid = validateEnv({
      NODE_ENV: "test",
      API_PORT: "4000",
      DATABASE_URL: "postgresql://storycanvas:supersecret@localhost:5432/storycanvas",
      GEMINI_API_KEY: "AIzaSySecretKey1234567890",
      OPENAI_API_KEY: "sk-proj-secret-9999",
    });

    expect(valid.API_PORT).toBe(4000);
    expect(() => validateEnv({ API_PORT: "not-a-port" })).toThrow(
      /Invalid environment configuration/,
    );

    const configService = new ConfigService(valid);
    const appConfig = new AppConfigService(configService as any);
    const summary = appConfig.getSafeConfigSummary();

    expect(summary.databaseUrl).not.toContain("supersecret");
    expect(summary.databaseUrl).toContain("***");
    expect(summary.providers.geminiApiKey).toBe("AIza***7890");
    expect(summary.providers.openaiApiKey).toBe("sk-p***9999");
  });

  it("maps Prisma P2002 error to 409 Conflict with x-request-id", () => {
    const configService = new ConfigService(validateEnv({ NODE_ENV: "test" }));
    const appConfig = new AppConfigService(configService as any);
    const logger = new AppLoggerService(appConfig);
    const filter = new AllExceptionsFilter(logger);

    const headers: Record<string, string> = {};
    let statusSent = 0;
    let bodySent: any = null;

    const mockHost: any = {
      getType: () => "http",
      switchToHttp: () => ({
        getRequest: () => ({
          method: "POST",
          originalUrl: "/api/v1/discovery/sources",
          requestId: "req-1234",
        }),
        getResponse: () => ({
          setHeader: (k: string, v: string) => {
            headers[k] = v;
          },
          status: (code: number) => {
            statusSent = code;
            return {
              json: (payload: unknown) => {
                bodySent = payload;
              },
            };
          },
        }),
      }),
    };

    filter.catch({ code: "P2002", message: "Unique constraint failed" }, mockHost);

    expect(statusSent).toBe(409);
    expect(headers["x-request-id"]).toBe("req-1234");
    expect(bodySent.errorCode).toBe("DB_UNIQUE_CONFLICT");
    expect(bodySent.requestId).toBe("req-1234");
  });

  it("reports queue counts and retries failed jobs via MaintenanceService", async () => {
    const configService = new ConfigService(validateEnv({ NODE_ENV: "test" }));
    const appConfig = new AppConfigService(configService as any);
    const retryMock = vi.fn(async () => undefined);

    const makeQueue = (failedCount: number): any => ({
      getJobCounts: vi.fn(async () => ({
        waiting: 1,
        active: 0,
        completed: 5,
        failed: failedCount,
        delayed: 0,
      })),
      getFailed: vi.fn(async () =>
        Array.from({ length: failedCount }, () => ({ retry: retryMock })),
      ),
      clean: vi.fn(async () => ["job-1", "job-2"]),
    });

    const service = new MaintenanceService(
      appConfig,
      makeQueue(2),
      makeQueue(0),
      makeQueue(0),
      makeQueue(1),
    );

    const overview = await service.getQueuesOverview();
    expect(overview.queues).toHaveLength(4);
    expect(overview.queues[0].counts.failed).toBe(2);

    const retried = await service.retryFailedJobs("story-scoring");
    expect(retried.retriedCount).toBe(2);
    expect(retryMock).toHaveBeenCalledTimes(2);

    const cleaned = await service.cleanQueue("story-scoring", "failed");
    expect(cleaned.removedCount).toBe(2);
  });
});
