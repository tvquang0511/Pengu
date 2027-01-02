import { Injectable, Logger, Optional } from "@nestjs/common";
import { PrismaService } from "../../../database/prisma.service.js";
import {
  runWithAiContext,
  type AiRouteOverride,
  type AiTaskKey,
} from "../../ai/ai-execution-context.js";
import { BrandKitsService } from "../../brand-kits/brand-kits.service.js";
import { ApifyDiscoveryService } from "../../discovery/apify/apify-discovery.service.js";
import { notifyExtensionDispatch } from "../agent-harness.service.js";
import type {
  AgentRunStateData,
  AgentToolContext,
  AgentToolResult,
  CompiledExecutionPlan,
  PipelineStage,
} from "../tools/agent-tool.interface.js";
import { AgentToolRegistry } from "../tools/agent-tool.registry.js";
import { AgentIntentCompiler } from "./agent-intent.compiler.js";

const STAGE_FRIENDLY_NAMES: Record<PipelineStage, string> = {
  "01_RESOLVE_SOURCE": "Tìm nguồn truyện",
  "02_PREPARE_STORY": "Chuyển thể bản thảo",
  "03_WRITE_STORYBOARD": "Viết kịch bản Storyboard",
  "04_LINT_AND_AUTOFIX": "Kiểm định chất lượng",
  "05_DISPATCH_ARTWORK": "Vẽ minh họa khung tranh",
  "06_RENDER_SLIDES": "Chế bản slide 1080×1350",
  "07_WRITE_CAPTIONS": "Soạn nội dung đăng bài",
  "08_PUBLISH_AND_FINISH": "Xuất bản & hoàn tất",
};

const STAGE_LABELS: Record<PipelineStage, string> = {
  "01_RESOLVE_SOURCE": "Đang xác định & thu thập truyện nguồn...",
  "02_PREPARE_STORY": "Đang dịch & chuyển thể cấu trúc bản thảo...",
  "03_WRITE_STORYBOARD": "Đang phân cảnh kịch bản Storyboard chi tiết...",
  "04_LINT_AND_AUTOFIX": "Đang kiểm định chất lượng kịch bản (Linter)...",
  "05_DISPATCH_ARTWORK": "Đang điều phối vẽ minh họa các khung tranh...",
  "06_RENDER_SLIDES": "Đang chế bản & dàn trang bộ slide 1080×1350...",
  "07_WRITE_CAPTIONS": "Đang soạn Smart Caption & hashtag theo nền tảng...",
  "08_PUBLISH_AND_FINISH": "Đang hoàn tất xuất bản & đóng gói thành phẩm...",
};

export interface PipelineTickOutcome {
  status: string;
  stage?: PipelineStage;
  toolName?: string;
  nextDelayMs?: number;
}

@Injectable()
export class DeterministicPipelineRunner {
  private readonly logger = new Logger(DeterministicPipelineRunner.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly brandKits: BrandKitsService,
    private readonly toolRegistry: AgentToolRegistry,
    private readonly intentCompiler: AgentIntentCompiler,
    @Optional() private readonly apifyDiscovery?: ApifyDiscoveryService,
  ) {}

  private async setActiveTask(
    runId: string,
    state: AgentRunStateData,
    stage: PipelineStage,
    customLabel?: string,
  ) {
    state.activeTask = {
      stage,
      label: customLabel ?? STAGE_LABELS[stage],
      startedAt: new Date().toISOString(),
    };
    await this.prisma.agentRun.update({
      where: { id: runId },
      data: {
        status: "RUNNING",
        startedAt: new Date(),
        stateJson: state as any,
      },
    });
  }

  private async invokeTool(params: {
    run: any;
    state: AgentRunStateData;
    routingOverrides: Partial<Record<AiTaskKey, AiRouteOverride>>;
    toolName: string;
    toolArgs: Record<string, unknown>;
    runPatch: Record<string, unknown>;
    stepCounter: { value: number };
  }): Promise<AgentToolResult> {
    const tool = this.toolRegistry.getTool(params.toolName);
    if (!tool) {
      throw new Error(`Không tìm thấy tool "${params.toolName}"`);
    }

    const stepNumber = ++params.stepCounter.value;
    const startedAt = Date.now();

    const parsed = tool.inputSchema.safeParse(params.toolArgs ?? {});
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      throw new Error(`Tham số tool ${params.toolName} chưa hợp lệ: ${msg}`);
    }

    const toolCtx: AgentToolContext = {
      runId: params.run.id,
      ownerId: params.run.ownerId,
      stepNumber,
      autonomyMode: params.run.autonomyMode,
      artworkStrategy: params.run.artworkStrategy,
      brandKitId: params.run.brandKitId,
      storyId: (params.runPatch.storyId as string | undefined) ?? params.run.storyId,
      comicId: (params.runPatch.comicId as string | undefined) ?? params.run.comicId,
      comicVersionId:
        (params.runPatch.comicVersionId as string | undefined) ??
        params.run.comicVersionId,
      routingOverrides: params.routingOverrides,
      state: params.state,
      updateRunPatch: (patch) => {
        Object.assign(params.runPatch, patch);
      },
    };

    const result = await runWithAiContext(
      {
        ownerId: params.run.ownerId,
        correlationId: params.run.id,
        comicId: toolCtx.comicId ?? undefined,
        operation: params.toolName.toUpperCase(),
        runRoutingOverrides: params.routingOverrides,
      },
      () => tool.execute(parsed.data, toolCtx),
    );

    await this.prisma.agentStep.create({
      data: {
        runId: params.run.id,
        stepNumber,
        phase: result.phase ?? tool.phase,
        thought: `Pengu Agent · ${params.toolName}`,
        toolName: params.toolName,
        toolInput: params.toolArgs as any,
        toolOutput: {
          ok: result.ok,
          summary: result.summary,
          errorCode: result.errorCode,
          yieldState: result.yieldState,
          checkpoint: result.checkpoint,
          data: result.data ?? null,
        } as any,
        status: result.ok ? "OK" : "ERROR",
        durationMs: Date.now() - startedAt,
      },
    });

    if (!result.ok) {
      throw new Error(result.summary || `Tool ${params.toolName} thất bại`);
    }

    return result;
  }

  private async getPanelProgress(comicVersionId: string | null) {
    if (!comicVersionId) {
      return { panelsTotal: 0, panelsWithImage: 0, renderedSlidesCount: 0 };
    }
    const panels = await this.prisma.panel.findMany({
      where: { comicVersionId },
      include: { assets: { select: { type: true } } },
    });
    return {
      panelsTotal: panels.length,
      panelsWithImage: panels.filter((p) =>
        p.assets.some((a) => a.type === "PANEL_IMAGE"),
      ).length,
      renderedSlidesCount: panels.filter((p) =>
        p.assets.some((a) => a.type === "COMIC_PAGE"),
      ).length,
    };
  }

  /**
   * Executes exactly ONE deterministic pipeline stage per BullMQ tick.
   */
  async executeStageTick(run: any): Promise<PipelineTickOutcome> {
    const state: AgentRunStateData = {
      ...((run.stateJson as AgentRunStateData | null) ?? {}),
    };
    const routingOverrides = ((run.routingOverrides as Partial<
      Record<AiTaskKey, AiRouteOverride>
    >) ?? {}) as Partial<Record<AiTaskKey, AiRouteOverride>>;

    const runPatch: Record<string, unknown> = {};
    const stepCounter = { value: run.stepCount ?? 0 };

    // 0. Compile plan once at start of run (0ms deterministic)
    let plan: CompiledExecutionPlan | undefined = state.plan;
    if (!plan) {
      const kit = await this.brandKits.findByIdOrDefault(
        run.brandKitId,
        run.ownerId,
      );
      state.brandKitName = kit.name;
      plan = this.intentCompiler.compile({
        rawUserInstruction: state.rawUserInstruction ?? run.userInstruction,
        goalType: run.goalType,
        storyId: run.storyId,
        personaId: state.personaId,
        brandKit: {
          defaultDirection: kit.defaultDirection,
          defaultPanelCount: kit.defaultPanelCount,
          name: kit.name,
        },
      });
      state.plan = plan;
      state.selectedDirection = plan.direction;
      state.selectedPanelCount = plan.targetPanelCount;
      state.currentStage = "01_RESOLVE_SOURCE";
    }

    const stage: PipelineStage =
      state.failedAtStage ?? state.currentStage ?? "01_RESOLVE_SOURCE";
    state.failedAtStage = null;
    state.lastErrorContext = null;

    await this.setActiveTask(
      run.id,
      state,
      stage,
      stage === "03_WRITE_STORYBOARD"
        ? `Đang phân cảnh Storyboard (${plan.targetPanelCount} khung · ${plan.direction})...`
        : STAGE_LABELS[stage],
    );

    try {
      let nextStage: PipelineStage | null = null;
      let yieldStatus: "RUNNING" | "WAITING_ASYNC" | "WAITING_APPROVAL" | "COMPLETED" =
        "RUNNING";
      let nextDelayMs = 400;
      let lastToolName = "";

      switch (stage) {
        case "01_RESOLVE_SOURCE": {
          if (run.storyId) {
            nextStage = "02_PREPARE_STORY";
            break;
          }

          if (plan.sourceMode === "RAW_PASTED_TEXT") {
            lastToolName = "create_story_from_raw_text";
            const rawText = (state.rawUserInstruction ?? run.userInstruction ?? "").trim();
            await this.invokeTool({
              run,
              state,
              routingOverrides,
              toolName: "create_story_from_raw_text",
              toolArgs: {
                rawText,
                language: "vi",
              },
              runPatch,
              stepCounter,
            });
            nextStage = "02_PREPARE_STORY";
            break;
          }

          if (
            plan.sourceMode === "APIFY_FRESH_SCAN" ||
            plan.sourceMode === "APIFY_EXISTING_TREND"
          ) {
            if (plan.sourceMode === "APIFY_FRESH_SCAN" && !state.pendingApify) {
              lastToolName = "collect_apify_and_viral_trends";
              const triggerRes = await this.invokeTool({
                run,
                state,
                routingOverrides,
                toolName: "collect_apify_and_viral_trends",
                toolArgs: { action: "trigger_scan" },
                runPatch,
                stepCounter,
              });
              if (triggerRes.yieldState === "WAITING_ASYNC") {
                yieldStatus = "WAITING_ASYNC";
                nextDelayMs = 20_000;
                nextStage = "01_RESOLVE_SOURCE";
                // Switch to EXISTING_TREND once Apify finishes polling
                plan.sourceMode = "APIFY_EXISTING_TREND";
                break;
              }
            }

            // Sync & list available Apify trends
            lastToolName = "collect_apify_and_viral_trends";
            const listRes = await this.invokeTool({
              run,
              state,
              routingOverrides,
              toolName: "collect_apify_and_viral_trends",
              toolArgs: { action: "sync_and_list" },
              runPatch,
              stepCounter,
            });
            const trends = ((listRes.data as any)?.trends ?? []) as Array<{
              trendId: string;
            }>;

            if (trends.length > 0) {
              await this.invokeTool({
                run,
                state,
                routingOverrides,
                toolName: "collect_apify_and_viral_trends",
                toolArgs: {
                  action: "remix_trend",
                  trendId: trends[0].trendId,
                },
                runPatch,
                stepCounter,
              });
              nextStage = "02_PREPARE_STORY";
              break;
            }
            // Fallback to inbox if no Apify trends
          }

          // BEST_INBOX_CANDIDATE
          lastToolName = "list_story_candidates";
          let listRes = await this.invokeTool({
            run,
            state,
            routingOverrides,
            toolName: "list_story_candidates",
            toolArgs: { decision: "PENDING", limit: 10 },
            runPatch,
            stepCounter,
          });
          let candidates = ((listRes.data as any)?.candidates ?? []) as Array<{
            storyId: string;
            overallScore?: number | null;
            hasComic?: boolean;
          }>;

          if (candidates.length === 0) {
            await this.invokeTool({
              run,
              state,
              routingOverrides,
              toolName: "collect_fresh_candidates",
              toolArgs: { maxSources: 2 },
              runPatch,
              stepCounter,
            });
            listRes = await this.invokeTool({
              run,
              state,
              routingOverrides,
              toolName: "list_story_candidates",
              toolArgs: { decision: "ALL", limit: 10 },
              runPatch,
              stepCounter,
            });
            candidates = ((listRes.data as any)?.candidates ?? []) as Array<{
              storyId: string;
              overallScore?: number | null;
              hasComic?: boolean;
            }>;
          }

          if (candidates.length === 0) {
            throw new Error(
              "Hộp duyệt hiện chưa có ứng viên truyện nào. Hãy thêm truyện hoặc bật nguồn săn truyện rồi thử lại.",
            );
          }

          // Prefer candidate without comic yet, highest score
          const sorted = [...candidates].sort((a, b) => {
            if (Boolean(a.hasComic) !== Boolean(b.hasComic)) {
              return a.hasComic ? 1 : -1;
            }
            return (b.overallScore ?? 0) - (a.overallScore ?? 0);
          });

          runPatch.storyId = sorted[0].storyId;
          nextStage = "02_PREPARE_STORY";
          break;
        }

        case "02_PREPARE_STORY": {
          const storyId = (runPatch.storyId as string | undefined) ?? run.storyId;
          if (!storyId) {
            nextStage = "01_RESOLVE_SOURCE";
            break;
          }
          lastToolName = "select_and_prepare_story";
          await this.invokeTool({
            run,
            state,
            routingOverrides,
            toolName: "select_and_prepare_story",
            toolArgs: {
              storyId,
              targetDirection: plan.direction,
              targetPanelCount: plan.targetPanelCount,
            },
            runPatch,
            stepCounter,
          });
          nextStage = "03_WRITE_STORYBOARD";
          break;
        }

        case "03_WRITE_STORYBOARD": {
          const storyId = (runPatch.storyId as string | undefined) ?? run.storyId;
          lastToolName = "create_comic_and_storyboard";
          await this.invokeTool({
            run,
            state,
            routingOverrides,
            toolName: "create_comic_and_storyboard",
            toolArgs: {
              storyId,
              direction: plan.direction,
              targetPanelCount: plan.targetPanelCount,
            },
            runPatch,
            stepCounter,
          });
          nextStage = "04_LINT_AND_AUTOFIX";
          break;
        }

        case "04_LINT_AND_AUTOFIX": {
          lastToolName = "lint_storyboard";
          let lintRes = await this.invokeTool({
            run,
            state,
            routingOverrides,
            toolName: "lint_storyboard",
            toolArgs: { mode: "full" },
            runPatch,
            stepCounter,
          });

          let rounds = state.lastLint?.autoFixRounds ?? 0;
          while (state.lastLint && !state.lastLint.passed && rounds < 2) {
            lastToolName = "auto_fix_storyboard";
            await this.invokeTool({
              run,
              state,
              routingOverrides,
              toolName: "auto_fix_storyboard",
              toolArgs: {},
              runPatch,
              stepCounter,
            });
            rounds = state.lastLint.autoFixRounds ?? rounds + 1;
            if (state.lastLint.passed) break;
          }

          const approved = state.approvedCheckpoints ?? [];
          if (
            run.autonomyMode === "COPILOT_CHECKPOINTS" &&
            !approved.includes("STORYBOARD")
          ) {
            runPatch.currentPhase = "APPROVAL";
            runPatch.pendingCheckpoint = "STORYBOARD";
            runPatch.checkpointSummary = `Đã hoàn thành kịch bản Storyboard ${plan.targetPanelCount} khung (${state.lastLint?.overallScore ?? 100}/100 điểm). Xin duyệt để chuyển sang bước vẽ minh họa.`;
            yieldStatus = "WAITING_APPROVAL";
            nextStage = "05_DISPATCH_ARTWORK";
          } else {
            nextStage = "05_DISPATCH_ARTWORK";
          }
          void lintRes;
          break;
        }

        case "05_DISPATCH_ARTWORK": {
          const versionId =
            (runPatch.comicVersionId as string | undefined) ?? run.comicVersionId;
          const progress = await this.getPanelProgress(versionId);

          if (
            progress.panelsTotal > 0 &&
            progress.panelsWithImage >= progress.panelsTotal
          ) {
            nextStage = "06_RENDER_SLIDES";
            break;
          }

          lastToolName = "dispatch_panel_images";
          const artRes = await this.invokeTool({
            run,
            state,
            routingOverrides,
            toolName: "dispatch_panel_images",
            toolArgs: { provider: "auto" },
            runPatch,
            stepCounter,
          });

          if (artRes.yieldState === "WAITING_APPROVAL") {
            yieldStatus = "WAITING_APPROVAL";
            nextStage = "05_DISPATCH_ARTWORK";
            const comicId =
              (runPatch.comicId as string | undefined) ?? run.comicId;
            if (comicId && versionId) {
              notifyExtensionDispatch({
                runId: run.id,
                comicId,
                versionId,
              });
            }
          } else if (artRes.yieldState === "WAITING_ASYNC") {
            yieldStatus = "WAITING_ASYNC";
            nextDelayMs = 15_000;
            nextStage = "05_DISPATCH_ARTWORK";
          } else {
            nextStage = "06_RENDER_SLIDES";
          }
          break;
        }

        case "06_RENDER_SLIDES": {
          lastToolName = "render_comic_slides";
          await this.invokeTool({
            run,
            state,
            routingOverrides,
            toolName: "render_comic_slides",
            toolArgs: {},
            runPatch,
            stepCounter,
          });
          nextStage = "07_WRITE_CAPTIONS";
          break;
        }

        case "07_WRITE_CAPTIONS": {
          lastToolName = "generate_platform_captions";
          await this.invokeTool({
            run,
            state,
            routingOverrides,
            toolName: "generate_platform_captions",
            toolArgs: { platforms: ["FACEBOOK", "INSTAGRAM"] },
            runPatch,
            stepCounter,
          });

          const approved = state.approvedCheckpoints ?? [];
          const lintPassed = Boolean(state.lastLint?.passed ?? true);
          if (
            (run.autonomyMode !== "FULL_AUTONOMOUS" || !lintPassed) &&
            !approved.includes("PUBLISH")
          ) {
            runPatch.currentPhase = "APPROVAL";
            runPatch.pendingCheckpoint = "PUBLISH";
            runPatch.checkpointSummary = `Bộ truyện đã render xong trọn bộ slide 1080×1350 và viết xong Smart Caption Facebook & Instagram. Xin duyệt để xuất bản hoặc hoàn tất gói tải xuống.`;
            yieldStatus = "WAITING_APPROVAL";
            nextStage = "08_PUBLISH_AND_FINISH";
          } else {
            nextStage = "08_PUBLISH_AND_FINISH";
          }
          break;
        }

        case "08_PUBLISH_AND_FINISH": {
          lastToolName = "schedule_social_publish";
          const pubRes = await this.invokeTool({
            run,
            state,
            routingOverrides,
            toolName: "schedule_social_publish",
            toolArgs: {},
            runPatch,
            stepCounter,
          });

          if (pubRes.yieldState === "WAITING_APPROVAL") {
            yieldStatus = "WAITING_APPROVAL";
            nextStage = "08_PUBLISH_AND_FINISH";
            break;
          }

          lastToolName = "complete_agent_run";
          const summary = `Hoàn tất sản xuất bộ truyện (${plan.direction}, ${plan.targetPanelCount} khung). Kịch bản đạt ${state.lastLint?.overallScore ?? 100}/100 điểm, đã chế bản trọn bộ PNG 1080×1350 và soạn xong lời dẫn đăng bài. ${pubRes.summary}`;
          await this.invokeTool({
            run,
            state,
            routingOverrides,
            toolName: "complete_agent_run",
            toolArgs: { finalSummary: summary, status: "COMPLETED" },
            runPatch,
            stepCounter,
          });
          yieldStatus = "COMPLETED";
          nextStage = null;
          break;
        }
      }

      state.activeTask = null;
      if (nextStage) {
        state.currentStage = nextStage;
      }

      await this.prisma.agentRun.update({
        where: { id: run.id },
        data: {
          ...runPatch,
          status: yieldStatus,
          stepCount: stepCounter.value,
          ...(yieldStatus === "COMPLETED" ? { completedAt: new Date() } : {}),
          stateJson: state as any,
        },
      });

      return {
        status: yieldStatus,
        stage,
        toolName: lastToolName || stage,
        nextDelayMs:
          yieldStatus === "RUNNING" || yieldStatus === "WAITING_ASYNC"
            ? nextDelayMs
            : undefined,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `DeterministicPipelineRunner failed at stage ${stage} for run ${run.id}: ${msg}`,
      );

      state.activeTask = null;
      state.failedAtStage = stage;
      state.currentStage = stage;
      state.lastErrorContext = {
        stage,
        message: msg.slice(0, 600),
      };

      await this.prisma.agentRun.update({
        where: { id: run.id },
        data: {
          ...runPatch,
          status: "FAILED",
          stepCount: stepCounter.value,
          errorMessage: `Tạm dừng ở bước ${STAGE_FRIENDLY_NAMES[stage]}: ${msg.slice(0, 760)}`,
          stateJson: state as any,
        },
      });

      return { status: "FAILED", stage };
    }
  }
}
