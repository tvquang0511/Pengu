import { describe, expect, it, vi } from "vitest";
import { resolveAgentQueueName } from "../../src/modules/agent/agent-queue.constants.js";
import { AgentIntentCompiler } from "../../src/modules/agent/engine/agent-intent.compiler.js";
import { DeterministicPipelineRunner } from "../../src/modules/agent/engine/deterministic-pipeline.runner.js";
import { ExtensionBridgeService } from "../../src/modules/agent/extension-bridge.service.js";
import { optionalUuidSchema } from "../../src/modules/agent/tools/schema-helpers.util.js";

describe("Pengu Agent v2 — Hybrid Spine & Infrastructure Fixes", () => {
  describe("AgentIntentCompiler (Strict Priority: User > Persona > BrandKit)", () => {
    const compiler = new AgentIntentCompiler();

    it("locks targetPanelCount=4 from user prompt even when Persona defaults to 8", () => {
      const plan = compiler.compile({
        rawUserInstruction: "Làm bộ truyện 4 khung ngắn để test tự động vẽ qua Extension.",
        goalType: "FULL_PIPELINE",
        personaId: "life-lessons", // defaults to 8 panels, LISTICLE_HEALING
        brandKit: {
          defaultDirection: "SYMBOLIC_ABSTRACT",
          defaultPanelCount: 10,
        },
      });

      expect(plan.targetPanelCount).toBe(4);
      expect(plan.direction).toBe("LISTICLE_HEALING");
      expect(plan.sourceMode).toBe("BEST_INBOX_CANDIDATE");
    });

    it("extracts explicit direction and Apify fresh scan mode from user prompt", () => {
      const plan = compiler.compile({
        rawUserInstruction:
          "Cào dữ liệu mới bằng Apify rồi làm truyện 6 ô tranh góc nhìn thứ nhất",
        goalType: "FULL_PIPELINE",
        personaId: "healing-doodle",
        brandKit: {
          defaultDirection: "SYMBOLIC_ABSTRACT",
          defaultPanelCount: 8,
        },
      });

      expect(plan.sourceMode).toBe("APIFY_FRESH_SCAN");
      expect(plan.direction).toBe("POV_FIRST_PERSON");
      expect(plan.targetPanelCount).toBe(6);
    });

    it("detects RAW_PASTED_TEXT for long narratives and ATTACHED_STORY when storyId exists", () => {
      const rawPlan = compiler.compile({
        rawUserInstruction: "Câu chuyện của tôi bắt đầu vào một chiều mưa. ".repeat(15),
        goalType: "FULL_PIPELINE",
        brandKit: { defaultDirection: "CHARACTER_COMIC", defaultPanelCount: 8 },
      });
      expect(rawPlan.sourceMode).toBe("RAW_PASTED_TEXT");

      const attachedPlan = compiler.compile({
        rawUserInstruction: "Viết 5 khung",
        goalType: "FROM_STORY",
        storyId: "11111111-1111-4111-8111-111111111111",
        brandKit: { defaultDirection: "CHARACTER_COMIC", defaultPanelCount: 8 },
      });
      expect(attachedPlan.sourceMode).toBe("ATTACHED_STORY");
      expect(attachedPlan.targetPanelCount).toBe(5);
    });
  });

  describe("ExtensionBridgeService (getVersionExtensionJob fix & Presence)", () => {
    it("calls getVersionExtensionJob and returns only missing-image panels", async () => {
      const panelUploadMock = {
        getVersionExtensionJob: vi.fn().mockResolvedValue({
          comicTitle: "Truyện Test 4 Khung",
          styleReferenceUrl: null,
          panels: [
            { panelId: "p1", panelNumber: 1, prompt: "Prompt 1" },
            { panelId: "p2", panelNumber: 2, prompt: "Prompt 2" },
            { panelId: "p3", panelNumber: 3, prompt: "Prompt 3" },
          ],
        }),
      };

      const prismaMock = {
        panel: {
          findMany: vi.fn().mockResolvedValue([
            { panelNumber: 1, assets: [{ id: "a1" }] },
            { panelNumber: 2, assets: [] },
            { panelNumber: 3, assets: [] },
          ]),
        },
      };

      const bridge = new ExtensionBridgeService(
        prismaMock as any,
        {} as any,
        panelUploadMock as any,
      );

      expect(bridge.getExtensionPresence().online).toBe(false);
      bridge.markHeartbeat();
      expect(bridge.getExtensionPresence().online).toBe(true);

      const payload = await bridge.buildJobPayload({
        runId: "run-1",
        comicId: "comic-1",
        versionId: "ver-1",
      });

      expect(panelUploadMock.getVersionExtensionJob).toHaveBeenCalledWith(
        "comic-1",
        "ver-1",
        false,
      );
      expect(payload).not.toBeNull();
      expect(payload!.panels).toHaveLength(2);
      expect(payload!.panels.map((p) => p.panelNumber)).toEqual([2, 3]);
    });
  });

  describe("Schema Helpers & Queue Isolation", () => {
    it("sanitizes empty/placeholder UUIDs cleanly without throwing", () => {
      expect(optionalUuidSchema.parse("")).toBeUndefined();
      expect(optionalUuidSchema.parse("default")).toBeUndefined();
      expect(optionalUuidSchema.parse("null")).toBeUndefined();
      expect(optionalUuidSchema.parse("not-a-uuid")).toBeUndefined();
      expect(
        optionalUuidSchema.parse("11111111-1111-4111-8111-111111111111"),
      ).toBe("11111111-1111-4111-8111-111111111111");
    });

    it("isolates local queue name from production", () => {
      const name = resolveAgentQueueName();
      expect(name.startsWith("agent-orchestrator-")).toBe(true);
    });
  });

  describe("DeterministicPipelineRunner", () => {
    it("records failedAtStage when a stage errors so 1-click failover resumes at the exact stage", async () => {
      const prismaMock = {
        agentRun: {
          update: vi.fn().mockResolvedValue({}),
        },
        agentStep: {
          create: vi.fn().mockResolvedValue({}),
        },
      };
      const brandKitsMock = {
        findByIdOrDefault: vi.fn().mockResolvedValue({
          id: "bk-1",
          name: "Pengu Default",
          defaultDirection: "SYMBOLIC_ABSTRACT",
          defaultPanelCount: 8,
        }),
      };
      const failingTool = {
        name: "select_and_prepare_story",
        phase: "STORY_PREP",
        inputSchema: {
          safeParse: (v: any) => ({ success: true, data: v }),
        },
        execute: vi.fn().mockRejectedValue(new Error("FIT-AI timeout")),
      };
      const toolRegistryMock = {
        getTool: vi.fn().mockReturnValue(failingTool),
      };

      const runner = new DeterministicPipelineRunner(
        prismaMock as any,
        brandKitsMock as any,
        toolRegistryMock as any,
        new AgentIntentCompiler(),
      );

      const outcome = await runner.executeStageTick({
        id: "run-fail-1",
        ownerId: "default",
        goalType: "FROM_STORY",
        autonomyMode: "SEMI_AUTO_PUBLISH_GATE",
        artworkStrategy: "API_AUTO",
        storyId: "11111111-1111-4111-8111-111111111111",
        stepCount: 1,
        stateJson: {
          mode: "PIPELINE_V2",
          currentStage: "02_PREPARE_STORY",
          plan: {
            intent: "PRODUCE_COMIC",
            sourceMode: "ATTACHED_STORY",
            targetPanelCount: 4,
            direction: "SYMBOLIC_ABSTRACT",
            includeTextInImage: false,
            editorialNotes: "",
          },
        },
      });

      expect(outcome.status).toBe("FAILED");
      expect(outcome.stage).toBe("02_PREPARE_STORY");
      const lastUpdateCall = prismaMock.agentRun.update.mock.calls.at(-1)?.[0];
      expect(lastUpdateCall.data.stateJson.failedAtStage).toBe(
        "02_PREPARE_STORY",
      );
      expect(lastUpdateCall.data.errorMessage).toContain("Chuyển thể bản thảo");
    });
  });
});
