import { describe, expect, it, vi } from "vitest";
import { AgentHarnessService } from "../../src/modules/agent/agent-harness.service.js";
import { ExtensionBridgeService } from "../../src/modules/agent/extension-bridge.service.js";

describe("Apify True Async Scrape & Chrome Extension Auto-Bridge", () => {
  it("re-schedules WAITING_ASYNC tick without calling LLM while Apify actor is still running", async () => {
    const updateMock = vi.fn(async () => ({}));
    const addQueueMock = vi.fn(async () => ({}));
    const mockPrisma = {
      agentRun: {
        findUnique: vi.fn(async () => ({
          id: "run-apify-1",
          ownerId: "default",
          status: "WAITING_ASYNC",
          stepCount: 2,
          maxSteps: 18,
          comicVersionId: null,
          stateJson: {
            pendingApify: {
              sourceId: "src-1",
              sourceName: "TikTok Viral",
              apifyRunId: "apify-123",
              startedAt: new Date().toISOString(),
              pollCount: 1,
            },
          },
        })),
        update: updateMock,
      },
    };
    const mockApify = {
      syncSourceRun: vi.fn(async () => ({ status: "RUNNING", synced: false })),
    };

    const harness = new AgentHarnessService(
      mockPrisma as any,
      { decideNextAction: vi.fn() } as any,
      {} as any,
      { add: addQueueMock } as any,
      mockApify as any,
    );

    const out = await harness.executeTick("run-apify-1");
    expect(out.status).toBe("WAITING_ASYNC");
    expect(mockApify.syncSourceRun).toHaveBeenCalledWith("src-1");
    expect(addQueueMock).toHaveBeenCalledWith(
      "agent-tick",
      { runId: "run-apify-1" },
      expect.objectContaining({ delay: 20_000 }),
    );
  });

  it("auto-resumes waiting AgentRun as soon as all panel images are uploaded via Extension", async () => {
    const resumeMock = vi.fn(async () => ({}));
    const mockPrisma = {
      agentRun: {
        findFirst: vi.fn(async () => ({
          id: "run-ext-1",
          comicVersionId: "ver-ext-1",
          status: "WAITING_APPROVAL",
          pendingCheckpoint: "ARTWORK_EXTENSION",
        })),
      },
      panel: {
        findMany: vi.fn(async () => [
          { id: "p1", assets: [{ id: "a1" }] },
          { id: "p2", assets: [{ id: "a2" }] },
        ]),
      },
    };

    const bridge = new ExtensionBridgeService(
      mockPrisma as any,
      { resumeRun: resumeMock } as any,
    );

    await bridge.handlePanelUploaded("ver-ext-1");
    expect(resumeMock).toHaveBeenCalledTimes(1);
    expect(resumeMock).toHaveBeenCalledWith(
      "run-ext-1",
      expect.stringContaining("2/2"),
    );
  });
});
