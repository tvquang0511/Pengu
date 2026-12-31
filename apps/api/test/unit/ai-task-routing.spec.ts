import { describe, expect, it, vi } from "vitest";
import { runWithAiContext } from "../../src/modules/ai/ai-execution-context.js";
import { AiTaskRoutingService } from "../../src/modules/ai/ai-task-routing.service.js";

function createMockCredentials() {
  const creds = [
    {
      id: "11111111-1111-1111-1111-111111111111",
      ownerId: "default",
      label: "FIT-AI Qwen-27B",
      category: "LLM" as const,
      provider: "openai" as const,
      apiKey: "sk-fitai",
      baseUrl: "https://api-fit.hcmus.edu.vn/v1",
      model: "Qwen-27B",
      extraConfig: {},
      isDefault: true,
      source: "BYOK" as const,
    },
    {
      id: "22222222-2222-2222-2222-222222222222",
      ownerId: "default",
      label: "Google Gemini Personal",
      category: "LLM" as const,
      provider: "gemini" as const,
      apiKey: "AIza-gemini",
      model: "gemini-2.5-flash",
      extraConfig: {},
      isDefault: false,
      source: "BYOK" as const,
    },
  ];

  return {
    getCachedCredentialById: vi.fn((id: string) =>
      creds.find((c) => c.id === id),
    ),
    getCachedCredential: vi.fn((cat: string, provider: string) =>
      creds.find((c) => c.category === cat && c.provider === provider),
    ),
    getPreferredCachedCredential: vi.fn((cat: string) =>
      creds.find((c) => c.category === cat && c.isDefault),
    ),
    listPublicCredentials: vi.fn(async () => []),
  };
}

describe("AiTaskRoutingService (Non-Strict 4-Tier Resolution)", () => {
  it("resolves Tier 4 -> Tier 3 -> Tier 2 -> Tier 1 in strict priority order", async () => {
    const mockPrisma = {
      aiTaskRoute: {
        findMany: vi.fn(async () => [
          {
            id: "route-1",
            ownerId: "default",
            taskKey: "STORY_SCORE",
            credentialId: "22222222-2222-2222-2222-222222222222",
            provider: null,
            modelOverride: "gemini-3.5-flash-lite",
            isEnabled: true,
          },
        ]),
      },
    };
    const mockCreds = createMockCredentials();
    const svc = new AiTaskRoutingService(mockPrisma as any, mockCreds as any);
    await svc.refreshCache("default");

    // Tier 4: Unconfigured task falls back to Global BYOK Default (FIT-AI Qwen-27B)
    const tier4 = svc.resolveRoute("STORYBOARD_WRITE");
    expect(tier4.tier).toBe("GLOBAL_DEFAULT");
    expect(tier4.provider).toBe("openai");
    expect(tier4.modelOverride).toBe("Qwen-27B");

    // Tier 3: Settings Task Default with same key + modelOverride
    const tier3 = svc.resolveRoute("STORY_SCORE");
    expect(tier3.tier).toBe("TASK_DEFAULT");
    expect(tier3.provider).toBe("gemini");
    expect(tier3.modelOverride).toBe("gemini-3.5-flash-lite");

    // Tier 2: Run Override via AsyncLocalStorage beats Settings Default
    const tier2 = runWithAiContext(
      {
        runRoutingOverrides: {
          STORY_SCORE: {
            credentialId: "11111111-1111-1111-1111-111111111111",
            model: "Qwen-27B-Fast",
          },
        },
      },
      () => svc.resolveRoute("STORY_SCORE"),
    );
    expect(tier2.tier).toBe("RUN_OVERRIDE");
    expect(tier2.provider).toBe("openai");
    expect(tier2.modelOverride).toBe("Qwen-27B-Fast");

    // Tier 1: Step Override beats Run Override
    const tier1 = runWithAiContext(
      {
        runRoutingOverrides: {
          STORY_SCORE: {
            credentialId: "11111111-1111-1111-1111-111111111111",
          },
        },
        stepOverride: {
          provider: "gemini",
          model: "gemini-2.5-pro",
        },
      },
      () => svc.resolveRoute("STORY_SCORE"),
    );
    expect(tier1.tier).toBe("STEP_OVERRIDE");
    expect(tier1.provider).toBe("gemini");
    expect(tier1.modelOverride).toBe("gemini-2.5-pro");
  });

  it("gracefully falls back when a saved credentialId was deleted (non-strict)", async () => {
    const mockPrisma = {
      aiTaskRoute: {
        findMany: vi.fn(async () => [
          {
            id: "route-deleted",
            ownerId: "default",
            taskKey: "STORY_ADAPT",
            credentialId: "99999999-9999-9999-9999-999999999999",
            provider: null,
            modelOverride: null,
            isEnabled: true,
          },
        ]),
      },
    };
    const mockCreds = createMockCredentials();
    const svc = new AiTaskRoutingService(mockPrisma as any, mockCreds as any);
    await svc.refreshCache("default");

    const resolved = svc.resolveRoute("STORY_ADAPT");
    expect(resolved.tier).toBe("GLOBAL_DEFAULT");
    expect(resolved.provider).toBe("openai");
    expect(resolved.credentialLabel).toBe("FIT-AI Qwen-27B");
  });
});
