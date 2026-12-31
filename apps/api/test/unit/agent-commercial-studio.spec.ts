import { describe, expect, it, vi } from "vitest";
import { AgentHarnessService } from "../../src/modules/agent/agent-harness.service.js";
import {
  buildProgressStages,
  computeRunCredits,
  humanizeAgentStep,
} from "../../src/modules/agent/agent-presenter.util.js";
import type { AgentToolContext } from "../../src/modules/agent/tools/agent-tool.interface.js";
import { RefinementToolsProvider } from "../../src/modules/agent/tools/refinement.tools.js";

function makeCtx(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
  return {
    runId: "run-studio-1",
    ownerId: "default",
    stepNumber: 4,
    autonomyMode: "SEMI_AUTO_PUBLISH_GATE",
    artworkStrategy: "API_AUTO",
    brandKitId: null,
    storyId: "story-1",
    comicId: "comic-1",
    comicVersionId: "ver-1",
    routingOverrides: {},
    state: {},
    updateRunPatch: vi.fn(),
    ...overrides,
  };
}

describe("Commercial Agent Studio (Presenter, Credits, Refinement Tools & Steering)", () => {
  it("humanizes steps and computes Pengu Credits accurately", () => {
    const steps = [
      { toolName: "select_and_prepare_story", status: "OK", toolOutput: { summary: "Đã dịch" } },
      { toolName: "create_comic_and_storyboard", status: "OK", toolOutput: { summary: "Đã tạo 8 khung" } },
      { toolName: "dispatch_panel_images", status: "YIELD", toolOutput: { data: { enqueued: 8 }, summary: "Đang vẽ 8 khung" } },
      { toolName: "render_comic_slides", status: "OK", toolOutput: { summary: "Đã xuất 8 slide" } },
      { toolName: "generate_platform_captions", status: "OK", toolOutput: { summary: "Đã soạn caption" } },
    ];

    expect(computeRunCredits(steps)).toBe(13); // 1 + 2 + 8 + 1 + 1

    const pres = humanizeAgentStep({
      toolName: "user_message",
      thought: "Đổi câu kết khung 8 ấm hơn",
      status: "OK",
    });
    expect(pres.isUserMessage).toBe(true);
    expect(pres.creditsUsed).toBe(0);
    expect(pres.friendlySummary).toBe("Đổi câu kết khung 8 ấm hơn");

    const stages = buildProgressStages({
      status: "WAITING_APPROVAL",
      currentPhase: "LINT",
      hasStory: true,
      hasComic: true,
      hasLint: true,
      panelsTotal: 8,
      panelsWithImage: 0,
      renderedSlidesCount: 0,
      hasCaptions: false,
    });
    expect(stages.find((s) => s.key === "LINT")?.status).toBe("done");
    expect(stages.find((s) => s.key === "ARTWORK")?.status).toBe("active");
    expect(stages.find((s) => s.key === "PUBLISH")?.status).toBe("pending");
  });

  it("revise_storyboard_panels updates only requested panels", async () => {
    const updateMock = vi.fn(async () => ({}));
    const mockPrisma = {
      panel: {
        findMany: vi.fn(async () => [
          { id: "p1", panelNumber: 1 },
          { id: "p8", panelNumber: 8 },
        ]),
        update: updateMock,
      },
    };
    const provider = new RefinementToolsProvider(mockPrisma as any, {} as any);
    const tool = provider
      .getTools()
      .find((t) => t.name === "revise_storyboard_panels")!;

    const res = await tool.execute(
      {
        edits: [
          {
            panelNumber: 8,
            narration: "Và mùa xuân năm ấy, chiếc khăn đỏ vẫn còn ấm.",
          },
        ],
      },
      makeCtx(),
    );

    expect(res.ok).toBe(true);
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "p8" },
        data: expect.objectContaining({
          narration: "Và mùa xuân năm ấy, chiếc khăn đỏ vẫn còn ấm.",
        }),
      }),
    );
  });

  it("sendUserMessage records user_message step, extends maxSteps, and re-enqueues tick", async () => {
    const createStepMock = vi.fn(async () => ({}));
    const updateRunMock = vi.fn(async (args: any) => ({ id: "run-1", ...args.data }));
    const addQueueMock = vi.fn(async () => ({}));

    const mockPrisma = {
      agentRun: {
        findUnique: vi.fn(async () => ({
          id: "run-1",
          status: "WAITING_APPROVAL",
          stepCount: 15,
          maxSteps: 18,
          stateJson: { messages: [] },
        })),
        update: updateRunMock,
      },
      agentStep: {
        create: createStepMock,
      },
    };

    const harness = new AgentHarnessService(
      mockPrisma as any,
      {} as any,
      {} as any,
      { add: addQueueMock } as any,
    );

    await harness.sendUserMessage("run-1", {
      message: "Sửa lời khung 8 ngắn lại và viết lại caption Facebook",
    });

    expect(createStepMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          toolName: "user_message",
          stepNumber: 16,
        }),
      }),
    );
    expect(updateRunMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "RUNNING",
          maxSteps: 22,
        }),
      }),
    );
    expect(addQueueMock).toHaveBeenCalledTimes(1);
  });
});
