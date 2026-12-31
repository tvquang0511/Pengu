import { describe, expect, it, vi } from "vitest";
import { AgentHarnessService } from "../../src/modules/agent/agent-harness.service.js";
import type { AgentToolContext } from "../../src/modules/agent/tools/agent-tool.interface.js";
import { AgentToolRegistry } from "../../src/modules/agent/tools/agent-tool.registry.js";
import { PublishAndControlToolsProvider } from "../../src/modules/agent/tools/publish-and-control.tools.js";

function makeBaseCtx(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
  return {
    runId: "run-1",
    ownerId: "default",
    stepNumber: 1,
    autonomyMode: "SEMI_AUTO_PUBLISH_GATE",
    artworkStrategy: "API_AUTO",
    brandKitId: null,
    storyId: "story-1",
    comicId: "comic-1",
    comicVersionId: "ver-1",
    routingOverrides: {},
    state: {
      approvedCheckpoints: [],
      captions: {},
    },
    updateRunPatch: vi.fn(),
    ...overrides,
  };
}

describe("Agent Harness Guardrails", () => {
  it("blocks dispatch_panel_images & render_comic_slides before lint_storyboard (No-Render-Before-Lint Gate)", async () => {
    const emptyProvider = { getTools: () => [] };
    const prodProvider = {
      getTools: () => [
        {
          name: "dispatch_panel_images",
          description: "",
          phase: "ARTWORK",
          inputSchema: { safeParse: (d: any) => ({ success: true, data: d }) } as any,
          parametersJsonSchema: { type: "object" as const, properties: {} },
          execute: vi.fn(async () => ({ ok: true, summary: "should not run" })),
        },
      ],
    };

    const registry = new AgentToolRegistry(
      emptyProvider as any,
      prodProvider as any,
      emptyProvider as any,
    );

    const ctx = makeBaseCtx({ state: {} });
    const result = await registry.executeTool("dispatch_panel_images", {}, ctx);
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("LINT_REQUIRED_BEFORE_ARTWORK");
  });

  it("blocks schedule_social_publish in SEMI_AUTO_PUBLISH_GATE without PUBLISH approval (Hard Approval Gate)", async () => {
    const mockSocialPublish = {
      createPublishJobs: vi.fn(),
    };
    const provider = new PublishAndControlToolsProvider(
      {} as any,
      {} as any,
      mockSocialPublish as any,
    );
    const publishTool = provider
      .getTools()
      .find((t) => t.name === "schedule_social_publish")!;

    const ctx = makeBaseCtx({
      autonomyMode: "SEMI_AUTO_PUBLISH_GATE",
      state: { approvedCheckpoints: [] },
    });

    const result = await publishTool.execute({}, ctx);
    expect(result.yieldState).toBe("WAITING_APPROVAL");
    expect(result.checkpoint).toBe("PUBLISH");
    expect(mockSocialPublish.createPublishJobs).not.toHaveBeenCalled();
  });

  it("fails safely when AgentRun reaches maxSteps", async () => {
    const mockUpdate = vi.fn(async () => ({}));
    const mockPrisma = {
      agentRun: {
        findUnique: vi.fn(async () => ({
          id: "run-max",
          ownerId: "default",
          status: "RUNNING",
          stepCount: 18,
          maxSteps: 18,
          comicVersionId: null,
          stateJson: {},
        })),
        update: mockUpdate,
      },
    };

    const harness = new AgentHarnessService(
      mockPrisma as any,
      {} as any,
      {} as any,
    );
    const out = await harness.executeTick("run-max");
    expect(out.status).toBe("FAILED");
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "FAILED" }),
      }),
    );
  });
});
