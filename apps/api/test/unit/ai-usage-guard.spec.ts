import { HttpException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import {
  AiUsageGuardService,
  computeDailyWindowStart,
  estimateAiCostUsd,
} from "../../src/modules/ai/ai-usage-guard.service.js";

describe("AiUsageGuardService", () => {
  it("computes daily reset window anchored at 00:00 UTC (07:00 GMT+7)", () => {
    const morningIct = new Date("2026-12-27T01:30:00Z"); // 08:30 GMT+7
    const start = computeDailyWindowStart(morningIct, 0);
    expect(start.toISOString()).toBe("2026-12-27T00:00:00.000Z");

    const beforeReset = new Date("2026-12-27T01:30:00Z");
    const customStart = computeDailyWindowStart(beforeReset, 3);
    expect(customStart.toISOString()).toBe("2026-12-26T03:00:00.000Z");
  });

  it("estimates USD cost accurately for LLM and Image providers", () => {
    const llmUsd = estimateAiCostUsd({
      category: "LLM",
      provider: "openai",
      model: "Qwen-27B",
      inputTokens: 100_000,
      outputTokens: 50_000,
    });
    expect(llmUsd).toBeCloseTo(0.05, 4);

    expect(
      estimateAiCostUsd({
        category: "IMAGE",
        provider: "cloudflare",
        imageCount: 5,
      }),
    ).toBe(0);

    expect(
      estimateAiCostUsd({
        category: "IMAGE",
        provider: "openai",
        imageCount: 2,
      }),
    ).toBeCloseTo(0.08, 4);
  });

  it("blocks calls when daily USD budget or per-run call cap is exceeded", async () => {
    const mockPrisma = {
      aiUsageAudit: {
        aggregate: vi.fn().mockResolvedValue({
          _sum: { estimatedUsd: 2.05, imageCount: 4 },
        }),
        count: vi.fn().mockResolvedValue(2),
        create: vi.fn().mockResolvedValue({ id: "audit-1" }),
      },
    };
    const service = new AiUsageGuardService(mockPrisma as any);

    await expect(
      service.assertWithinBudget({
        category: "LLM",
        provider: "openai",
        operation: "storyboard",
      }),
    ).rejects.toThrow(HttpException);

    expect(mockPrisma.aiUsageAudit.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "BLOCKED" }),
      }),
    );
  });
});
