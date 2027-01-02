import { InjectQueue } from "@nestjs/bullmq";
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import type { Queue } from "bullmq";
import { z } from "zod";
import { PrismaService } from "../../database/prisma.service.js";
import {
  runWithAiContext,
  type AiRouteOverride,
  type AiTaskKey,
} from "../ai/ai-execution-context.js";
import { estimateAiCostUsd } from "../ai/ai-usage-guard.service.js";
import { ApifyDiscoveryService } from "../discovery/apify/apify-discovery.service.js";
import { findAgentPersona } from "./agent-personas.catalog.js";
import {
  buildProgressStages,
  computeRunCredits,
  humanizeAgentStep,
} from "./agent-presenter.util.js";
import { AGENT_QUEUE_NAME } from "./agent-queue.constants.js";
import { DeterministicPipelineRunner } from "./engine/deterministic-pipeline.runner.js";
import { AgentLlmClient, type AgentLlmMessage } from "./llm/agent-llm.client.js";
import {
  buildAgentSystemPrompt,
  buildWorkspaceSnapshot,
} from "./llm/agent-system.prompt.js";
import type { AgentRunStateData } from "./tools/agent-tool.interface.js";
import { AgentToolRegistry } from "./tools/agent-tool.registry.js";

export { AGENT_QUEUE_NAME };

const REVISION_TOOL_NAMES = new Set([
  "revise_storyboard_panels",
  "regenerate_specific_panels",
  "render_comic_slides",
  "generate_platform_captions",
  "request_human_approval",
]);

type ExtensionDispatchListener = (params: {
  runId: string;
  comicId: string;
  versionId: string;
}) => void | Promise<void>;

const extensionDispatchListeners = new Set<ExtensionDispatchListener>();

export function registerExtensionDispatchHook(
  listener: ExtensionDispatchListener,
): () => void {
  extensionDispatchListeners.add(listener);
  return () => {
    extensionDispatchListeners.delete(listener);
  };
}

export function notifyExtensionDispatch(params: {
  runId: string;
  comicId: string;
  versionId: string;
}): void {
  for (const listener of extensionDispatchListeners) {
    Promise.resolve(listener(params)).catch(() => undefined);
  }
}

const RouteOverrideValueSchema = z.object({
  credentialId: z.string().uuid().nullable().optional(),
  provider: z.string().max(40).nullable().optional(),
  model: z.string().max(150).nullable().optional(),
  strict: z.boolean().optional(),
});

export const CreateAgentRunSchema = z.object({
  goalType: z
    .enum(["FULL_PIPELINE", "FROM_STORY", "DISCOVERY_TRIAGE"])
    .optional()
    .default("FULL_PIPELINE"),
  autonomyMode: z
    .enum([
      "COPILOT_CHECKPOINTS",
      "SEMI_AUTO_PUBLISH_GATE",
      "FULL_AUTONOMOUS",
    ])
    .optional()
    .default("SEMI_AUTO_PUBLISH_GATE"),
  artworkStrategy: z
    .enum(["API_AUTO", "PAUSE_FOR_WEB_EXTENSION"])
    .optional()
    .default("API_AUTO"),
  brandKitId: z.string().uuid().nullable().optional(),
  personaId: z.string().max(60).nullable().optional(),
  storyId: z.string().uuid().nullable().optional(),
  userInstruction: z.string().max(16000).nullable().optional(),
  maxSteps: z.number().int().min(3).max(30).optional().default(18),
  routingOverrides: z
    .record(z.string(), RouteOverrideValueSchema)
    .optional()
    .default({}),
});

export const ApproveCheckpointSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  note: z.string().max(1000).optional(),
  scheduledAt: z.string().optional(),
  accountIds: z.array(z.string().uuid()).optional(),
});

@Injectable()
export class AgentHarnessService {
  private readonly logger = new Logger(AgentHarnessService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly llmClient: AgentLlmClient,
    private readonly toolRegistry: AgentToolRegistry,
    @Optional()
    @InjectQueue(AGENT_QUEUE_NAME)
    private readonly agentQueue?: Queue,
    @Optional()
    private readonly apifyDiscovery?: ApifyDiscoveryService,
    @Optional()
    private readonly pipelineRunner?: DeterministicPipelineRunner,
  ) {}

  async enqueueTick(runId: string, delayMs = 0): Promise<void> {
    if (!this.agentQueue) {
      this.logger.warn(
        `Agent queue not injected; skipping enqueueTick(${runId}).`,
      );
      return;
    }
    await this.agentQueue.add(
      "agent-tick",
      { runId },
      {
        delay: delayMs,
        jobId: `agent-tick-${runId}-${Date.now()}`,
        attempts: 2,
        backoff: { type: "fixed", delay: 5000 },
        removeOnComplete: { age: 86400 },
        removeOnFail: { age: 604800 },
      },
    );
  }

  async startRun(rawBody: unknown, ownerId = "default") {
    const parsed = CreateAgentRunSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Cấu hình phiên chạy Agent không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    if (dto.goalType === "FROM_STORY" && !dto.storyId) {
      throw new BadRequestException(
        "Mục tiêu FROM_STORY yêu cầu truyền storyId.",
      );
    }

    const persona = findAgentPersona(dto.personaId);
    const combinedInstruction = [
      persona ? `[Persona: ${persona.name}] ${persona.instructionPreset}` : "",
      dto.userInstruction?.trim() || "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const run = await this.prisma.agentRun.create({
      data: {
        ownerId,
        goalType: dto.goalType,
        autonomyMode: dto.autonomyMode,
        artworkStrategy: dto.artworkStrategy,
        status: "QUEUED",
        currentPhase: "INIT",
        brandKitId: dto.brandKitId ?? null,
        storyId: dto.storyId ?? null,
        userInstruction: combinedInstruction || null,
        maxSteps: dto.maxSteps,
        routingOverrides: dto.routingOverrides as any,
        stateJson: {
          mode:
            dto.goalType === "DISCOVERY_TRIAGE"
              ? "LEGACY_AGENT"
              : "PIPELINE_V2",
          rawUserInstruction: dto.userInstruction?.trim() || "",
          personaId: dto.personaId ?? null,
          messages: [],
          approvedCheckpoints: [],
          captions: {},
          asyncPollCount: 0,
          selectedDirection: persona?.recommendedDirection,
          selectedPanelCount: persona?.defaultPanelCount,
        } as any,
      },
    });

    await this.enqueueTick(run.id, 300);
    return run;
  }

  async listRuns(params?: {
    ownerId?: string;
    status?: string;
    limit?: number;
  }) {
    const ownerId = params?.ownerId ?? "default";
    const status = params?.status?.trim().toUpperCase();
    const limit = Math.max(1, Math.min(50, params?.limit ?? 25));

    const runs = await this.prisma.agentRun.findMany({
      where: {
        ownerId,
        ...(status && status !== "ALL" ? { status } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return { items: runs, total: runs.length };
  }

  async getRunDetail(runId: string) {
    const run = await this.prisma.agentRun.findUnique({
      where: { id: runId },
      include: {
        steps: {
          orderBy: { stepNumber: "asc" },
        },
      },
    });

    if (!run) {
      throw new NotFoundException(`Không tìm thấy AgentRun "${runId}".`);
    }

    const [story, comic] = await Promise.all([
      run.storyId
        ? this.prisma.story.findUnique({
            where: { id: run.storyId },
            select: { id: true, title: true, status: true, language: true },
          })
        : Promise.resolve(null),
      run.comicId
        ? this.prisma.comic.findUnique({
            where: { id: run.comicId },
            select: {
              id: true,
              title: true,
              direction: true,
              status: true,
            },
          })
        : Promise.resolve(null),
    ]);

    return {
      ...run,
      story,
      comic,
    };
  }

  /**
   * Rich workspace payload for the Commercial 2-Column Split Studio:
   * Returns humanized chat/activity feed, Pengu Credits, 6-stage progress,
   * and live visual artifacts (story, storyboard panels, images, rendered slides, captions, social accounts).
   */
  async getRunWorkspace(runId: string) {
    const run = await this.prisma.agentRun.findUnique({
      where: { id: runId },
      include: {
        steps: {
          orderBy: { stepNumber: "asc" },
        },
      },
    });

    if (!run) {
      throw new NotFoundException(`Không tìm thấy AgentRun "${runId}".`);
    }

    const [story, comic, version, socialAccounts] = await Promise.all([
      run.storyId
        ? this.prisma.story.findUnique({
            where: { id: run.storyId },
            select: {
              id: true,
              title: true,
              summary: true,
              originalText: true,
              language: true,
              status: true,
              metadata: true,
            },
          })
        : Promise.resolve(null),
      run.comicId
        ? this.prisma.comic.findUnique({
            where: { id: run.comicId },
            include: {
              artStyle: { select: { id: true, name: true } },
            },
          })
        : Promise.resolve(null),
      run.comicVersionId
        ? this.prisma.comicVersion.findUnique({
            where: { id: run.comicVersionId },
            include: {
              panels: {
                orderBy: { panelNumber: "asc" },
                include: {
                  assets: {
                    orderBy: { createdAt: "desc" },
                    select: { id: true, type: true, width: true, height: true },
                  },
                },
              },
            },
          })
        : Promise.resolve(null),
      this.prisma.socialAccount.findMany({
        where: { isActive: true },
        select: { id: true, platform: true, displayName: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const state = ((run.stateJson as AgentRunStateData | null) ??
      {}) as AgentRunStateData;

    const panels = (version?.panels ?? []).map((p) => {
      const panelImg = p.assets.find((a) => a.type === "PANEL_IMAGE");
      const slideImg = p.assets.find((a) => a.type === "COMIC_PAGE");
      return {
        id: p.id,
        panelNumber: p.panelNumber,
        sceneDescription: p.sceneDescription ?? "",
        narration: p.narration ?? "",
        dialogue: Array.isArray(p.dialogue) ? p.dialogue : [],
        imagePrompt: p.imagePrompt ?? "",
        status: p.status,
        panelImageAssetId: panelImg?.id ?? null,
        renderedSlideAssetId: slideImg?.id ?? null,
      };
    });

    const panelsWithImage = panels.filter((p) => p.panelImageAssetId).length;
    const renderedSlidesCount = panels.filter(
      (p) => p.renderedSlideAssetId,
    ).length;

    const versionMeta =
      (version?.metadata as Record<string, any> | null) ?? {};
    const storyMeta = (story?.metadata as Record<string, any> | null) ?? {};

    const humanizedSteps = run.steps.map((s) => ({
      ...s,
      presentation: humanizeAgentStep(s),
    }));

    const creditsUsed = computeRunCredits(run.steps);
    const progressStages = buildProgressStages({
      status: run.status,
      currentPhase: run.currentPhase,
      hasStory: Boolean(run.storyId),
      hasComic: Boolean(run.comicId && panels.length > 0),
      hasLint: Boolean(state.lastLint || versionMeta.lintReport),
      panelsTotal: panels.length,
      panelsWithImage,
      renderedSlidesCount,
      hasCaptions: Object.keys(state.captions ?? {}).length > 0,
    });

    return {
      run: {
        ...run,
        steps: humanizedSteps,
        creditsUsed,
      },
      progressStages,
      story: story
        ? {
            id: story.id,
            title: story.title,
            summary: story.summary,
            language: story.language,
            status: story.status,
            openingHook: storyMeta?.adaptation?.openingHook ?? null,
            direction:
              storyMeta?.adaptation?.direction ??
              state.selectedDirection ??
              null,
            previewText: (
              storyMeta?.localization?.localizedText ??
              story.originalText ??
              ""
            ).slice(0, 2400),
          }
        : null,
      comic: comic
        ? {
            id: comic.id,
            title: comic.title,
            direction: comic.direction,
            status: comic.status,
            artStyleName: comic.artStyle?.name ?? null,
          }
        : null,
      version: version
        ? {
            id: version.id,
            versionNumber: version.versionNumber,
            totalPanels: version.totalPanels,
            lintReport: versionMeta.lintReport ?? state.lastLint ?? null,
          }
        : null,
      panels,
      captions: state.captions ?? {},
      socialAccounts,
      activeTask: state.activeTask ?? null,
      failedAtStage: state.failedAtStage ?? null,
      lastErrorContext: state.lastErrorContext ?? null,
      plan: state.plan ?? null,
      mode: state.mode ?? "LEGACY_AGENT",
    };
  }

  /**
   * Conversational Steering: allows user to chat instructions to revise panels,
   * regenerate specific images, or rewrite captions at any paused/completed state.
   */
  async sendUserMessage(runId: string, rawBody: unknown) {
    const parsed = z
      .object({
        message: z.string().min(2).max(2000),
      })
      .safeParse(rawBody ?? {});

    if (!parsed.success) {
      throw new BadRequestException("Nội dung nhắn chỉ đạo không hợp lệ.");
    }

    const run = await this.prisma.agentRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException(`Không tìm thấy AgentRun "${runId}".`);

    const text = parsed.data.message.trim();
    const state = ((run.stateJson as AgentRunStateData | null) ??
      {}) as AgentRunStateData;
    const nextStepNumber = run.stepCount + 1;

    await this.prisma.agentStep.create({
      data: {
        runId: run.id,
        stepNumber: nextStepNumber,
        phase: "CHAT",
        thought: text,
        toolName: "user_message",
        toolInput: { message: text } as any,
        toolOutput: { ok: true, summary: text } as any,
        status: "OK",
        durationMs: 0,
      },
    });

    const messages = [
      ...(state.messages ?? []),
      {
        role: "user" as const,
        content: `CHỈ ĐẠO CHỈNH SỬA TỪ NGƯỜI DÙNG: ${text}`,
      },
    ].slice(-10);

    const nextMaxSteps =
      nextStepNumber + 6 > run.maxSteps ? nextStepNumber + 6 : run.maxSteps;

    const updated = await this.prisma.agentRun.update({
      where: { id: run.id },
      data: {
        status: "RUNNING",
        stepCount: nextStepNumber,
        maxSteps: nextMaxSteps,
        pendingCheckpoint: null,
        checkpointSummary: null,
        errorMessage: null,
        completedAt: null,
        stateJson: {
          ...state,
          mode: "REVISION_LOOP",
          activeTask: {
            stage: "REVISION",
            label: "Đang xử lý yêu cầu chỉnh sửa từ bạn...",
            startedAt: new Date().toISOString(),
          },
          consecutiveSameToolCount: 0,
          messages,
        } as any,
      },
    });

    await this.enqueueTick(run.id, 300);
    return updated;
  }

  /**
   * Inline quick edit for a single panel from the Live Artifact Canvas.
   */
  async quickEditPanel(
    runId: string,
    panelId: string,
    rawBody: { narration?: string; sceneDescription?: string; dialogueText?: string },
  ) {
    const run = await this.prisma.agentRun.findUnique({ where: { id: runId } });
    if (!run || !run.comicVersionId) {
      throw new NotFoundException("Không tìm thấy phiên hoặc Storyboard tương ứng.");
    }

    const panel = await this.prisma.panel.findFirst({
      where: { id: panelId, comicVersionId: run.comicVersionId },
    });
    if (!panel) {
      throw new NotFoundException("Không tìm thấy khung tranh trong phiên này.");
    }

    const updateData: Record<string, unknown> = {};
    if (rawBody.narration !== undefined) {
      updateData.narration = rawBody.narration.trim();
    }
    if (rawBody.sceneDescription !== undefined) {
      updateData.sceneDescription = rawBody.sceneDescription.trim();
    }
    if (rawBody.dialogueText !== undefined) {
      const trimmed = rawBody.dialogueText.trim();
      updateData.dialogue = trimmed
        ? [{ speaker: "Nhân vật", text: trimmed, position: "top-left" }]
        : [];
    }

    return this.prisma.panel.update({
      where: { id: panel.id },
      data: updateData as any,
    });
  }

  async approveCheckpoint(runId: string, rawBody: unknown) {
    const parsed = ApproveCheckpointSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu duyệt checkpoint không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const run = await this.prisma.agentRun.findUnique({
      where: { id: runId },
    });
    if (!run) throw new NotFoundException(`Không tìm thấy AgentRun "${runId}".`);

    if (run.status !== "WAITING_APPROVAL") {
      throw new BadRequestException(
        `Phiên chạy đang ở trạng thái ${run.status}, không có checkpoint chờ duyệt.`,
      );
    }

    const dto = parsed.data;
    if (dto.decision === "REJECT") {
      return this.prisma.agentRun.update({
        where: { id: runId },
        data: {
          status: "CANCELLED",
          pendingCheckpoint: null,
          finalSummary:
            dto.note?.trim() || "Người dùng đã từ chối tại checkpoint duyệt.",
          completedAt: new Date(),
        },
      });
    }

    const state = ((run.stateJson as AgentRunStateData | null) ?? {}) as AgentRunStateData;
    const checkpoint = run.pendingCheckpoint ?? "PUBLISH";
    const approved = Array.from(
      new Set([...(state.approvedCheckpoints ?? []), checkpoint]),
    );
    const messages = [...(state.messages ?? [])];
    messages.push({
      role: "user",
      content: `Người dùng ĐÃ DUYỆT checkpoint "${checkpoint}".${
        dto.note ? ` Ghi chú: ${dto.note}.` : ""
      }${dto.scheduledAt ? ` Hẹn giờ đăng: ${dto.scheduledAt}.` : ""}${
        dto.accountIds?.length
          ? ` AccountIds ưu tiên: ${dto.accountIds.join(",")}.`
          : ""
      } Hãy tiếp tục bước tiếp theo.`,
    });

    const updated = await this.prisma.agentRun.update({
      where: { id: runId },
      data: {
        status: "RUNNING",
        pendingCheckpoint: null,
        checkpointSummary: null,
        stateJson: {
          ...state,
          approvedCheckpoints: approved,
          messages: messages.slice(-10),
        } as any,
      },
    });

    await this.enqueueTick(runId, 300);
    return updated;
  }

  async resumeRun(
    runId: string,
    note?: string,
    routingOverrides?: Partial<Record<AiTaskKey, AiRouteOverride>>,
  ) {
    const run = await this.prisma.agentRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException(`Không tìm thấy AgentRun "${runId}".`);

    if (
      run.status !== "WAITING_APPROVAL" &&
      run.status !== "WAITING_ASYNC" &&
      run.status !== "FAILED"
    ) {
      throw new BadRequestException(
        `Không thể tiếp tục phiên đang ở trạng thái ${run.status}.`,
      );
    }

    const state = ((run.stateJson as AgentRunStateData | null) ?? {}) as AgentRunStateData;
    const messages = [...(state.messages ?? [])];
    messages.push({
      role: "user",
      content:
        note?.trim() ||
        "Người dùng yêu cầu tiếp tục phiên chạy từ trạng thái hiện tại. Hãy kiểm tra snapshot và chạy bước kế tiếp.",
    });

    const existingOverrides =
      ((run.routingOverrides as Partial<Record<AiTaskKey, AiRouteOverride>>) ??
        {}) as Partial<Record<AiTaskKey, AiRouteOverride>>;
    const mergedOverrides = routingOverrides
      ? { ...existingOverrides, ...routingOverrides }
      : existingOverrides;

    const updated = await this.prisma.agentRun.update({
      where: { id: runId },
      data: {
        status: "RUNNING",
        pendingCheckpoint: null,
        checkpointSummary: null,
        errorMessage: null,
        routingOverrides: mergedOverrides as any,
        stateJson: {
          ...state,
          asyncPollCount: 0,
          consecutiveSameToolCount: 0,
          messages: messages.slice(-10),
        } as any,
      },
    });

    await this.enqueueTick(runId, 300);
    return updated;
  }

  async cancelRun(runId: string) {
    const run = await this.prisma.agentRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException(`Không tìm thấy AgentRun "${runId}".`);

    return this.prisma.agentRun.update({
      where: { id: runId },
      data: {
        status: "CANCELLED",
        pendingCheckpoint: null,
        completedAt: new Date(),
      },
    });
  }

  private async getPanelProgress(comicVersionId: string | null) {
    if (!comicVersionId) {
      return { panelsTotal: 0, panelsWithImage: 0, renderedSlidesCount: 0 };
    }
    const panels = await this.prisma.panel.findMany({
      where: { comicVersionId },
      include: {
        assets: {
          select: { type: true },
        },
      },
    });
    const panelsTotal = panels.length;
    const panelsWithImage = panels.filter((p) =>
      p.assets.some((a) => a.type === "PANEL_IMAGE"),
    ).length;
    const renderedSlidesCount = panels.filter((p) =>
      p.assets.some((a) => a.type === "COMIC_PAGE"),
    ).length;
    return { panelsTotal, panelsWithImage, renderedSlidesCount };
  }

  /**
   * Re-entrant single-tick execution. Designed to finish within < 45s
   * so BullMQ lockDuration (60s) & Render 512MB RAM stay completely safe.
   */
  async executeTick(runId: string): Promise<{
    status: string;
    stepNumber?: number;
    toolName?: string;
  }> {
    const run = await this.prisma.agentRun.findUnique({ where: { id: runId } });
    if (!run) return { status: "NOT_FOUND" };

    if (
      run.status === "COMPLETED" ||
      run.status === "CANCELLED" ||
      run.status === "FAILED" ||
      run.status === "WAITING_APPROVAL"
    ) {
      return { status: run.status };
    }

    const state: AgentRunStateData = {
      ...((run.stateJson as AgentRunStateData | null) ?? {}),
    };
    const progress = await this.getPanelProgress(run.comicVersionId);

    // Handle WAITING_ASYNC without calling LLM!
    if (run.status === "WAITING_ASYNC") {
      // Case A: Waiting for Apify True Async Scrape to complete
      if (state.pendingApify && this.apifyDiscovery) {
        const pending = state.pendingApify;
        const nextPoll = (pending.pollCount ?? 0) + 1;

        let syncResult: any = null;
        try {
          syncResult = await this.apifyDiscovery.syncSourceRun(pending.sourceId);
        } catch (err) {
          this.logger.warn(
            `Apify async poll error for source ${pending.sourceId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }

        const remoteStatus = String(
          syncResult?.status ?? syncResult?.runStatus ?? "",
        ).toUpperCase();
        const stillRunning =
          remoteStatus === "RUNNING" ||
          remoteStatus === "READY" ||
          syncResult?.synced === false;

        if (stillRunning && nextPoll <= 15) {
          state.pendingApify = { ...pending, pollCount: nextPoll };
          await this.prisma.agentRun.update({
            where: { id: run.id },
            data: { stateJson: state as any },
          });
          await this.enqueueTick(run.id, 20_000);
          return { status: "WAITING_ASYNC" };
        }

        // Apify finished (or max poll reached) -> load fresh trends and wake up Agent!
        state.pendingApify = null;
        const trendsRes: any = await this.apifyDiscovery
          .listTrends({ status: "NEW" })
          .catch(() => []);
        const trends = (
          Array.isArray(trendsRes) ? trendsRes : trendsRes?.items ?? []
        ).slice(0, 5);
        const trendLines = trends
          .map(
            (t: any, idx: number) =>
              `${idx + 1}) trendId="${t.id}" | [${t.platform}] "${t.topicTitle}"`,
          )
          .join("\n");

        const messages = [...(state.messages ?? [])];
        messages.push({
          role: "user",
          content:
            trends.length > 0
              ? `Apify đã cào xong nguồn "${pending.sourceName}"! Danh sách Viral Trend mới nhất:\n${trendLines}\nHãy gọi collect_apify_and_viral_trends(action="remix_trend", trendId="...") với 1 trendId ở trên.`
              : `Apify đã hoàn tất cào nguồn "${pending.sourceName}" nhưng chưa có Trend mới. Hãy gọi list_story_candidates để chọn bài trong Hộp duyệt.`,
        });
        state.messages = messages.slice(-10);
      } else {
        // Case B: Waiting for Panel Images
        if (
          progress.panelsTotal > 0 &&
          progress.panelsWithImage < progress.panelsTotal
        ) {
          const pollCount = (state.asyncPollCount ?? 0) + 1;
          if (pollCount > 12) {
            await this.prisma.agentRun.update({
              where: { id: run.id },
              data: {
                status: "WAITING_APPROVAL",
                pendingCheckpoint: "ARTWORK_EXTENSION",
                checkpointSummary: `Quá thời gian chờ ảnh tự động (${progress.panelsWithImage}/${progress.panelsTotal} khung đã xong). Bạn có thể kiểm tra trong Xưởng Comic hoặc bấm Tiếp tục.`,
                stateJson: { ...state, asyncPollCount: pollCount } as any,
              },
            });
            return { status: "WAITING_APPROVAL" };
          }

          await this.prisma.agentRun.update({
            where: { id: run.id },
            data: {
              stateJson: { ...state, asyncPollCount: pollCount } as any,
            },
          });

          const nextDelay =
            pollCount <= 3 ? 15_000 : pollCount <= 7 ? 25_000 : 40_000;
          await this.enqueueTick(run.id, nextDelay);
          return { status: "WAITING_ASYNC" };
        }

        // Async images finished! Wake up cleanly.
        const messages = [...(state.messages ?? [])];
        messages.push({
          role: "user",
          content: `Tất cả ${progress.panelsWithImage}/${progress.panelsTotal} khung tranh đã có ảnh. Hãy gọi render_comic_slides.`,
        });
        state.messages = messages.slice(-10);
        state.asyncPollCount = 0;
      }
    }

    // Pengu Agent v2: Deterministic 8-Stage Spine (0ms orchestration, zero planner timeouts)
    if (state.mode === "PIPELINE_V2" && this.pipelineRunner) {
      const outcome = await this.pipelineRunner.executeStageTick({
        ...run,
        stateJson: state,
      });
      if (typeof outcome.nextDelayMs === "number") {
        await this.enqueueTick(run.id, outcome.nextDelayMs);
      }
      return {
        status: outcome.status,
        toolName: outcome.toolName ?? outcome.stage,
      };
    }

    // Hard Guardrail #3: Max Steps
    if (run.stepCount >= run.maxSteps) {
      await this.prisma.agentRun.update({
        where: { id: run.id },
        data: {
          status: "FAILED",
          errorMessage: `Đã đạt trần tối đa ${run.maxSteps} bước (maxSteps) để bảo vệ hạn mức AI.`,
          completedAt: new Date(),
        },
      });
      return { status: "FAILED" };
    }

    if (run.status === "QUEUED" || !run.startedAt) {
      await this.prisma.agentRun.update({
        where: { id: run.id },
        data: {
          status: "RUNNING",
          startedAt: run.startedAt ?? new Date(),
        },
      });
    }

    const routingOverrides =
      ((run.routingOverrides as Partial<Record<AiTaskKey, AiRouteOverride>>) ??
        {}) as Partial<Record<AiTaskKey, AiRouteOverride>>;

    const snapshot = buildWorkspaceSnapshot({
      runId: run.id,
      goalType: run.goalType,
      autonomyMode: run.autonomyMode,
      artworkStrategy: run.artworkStrategy,
      stepCount: run.stepCount,
      maxSteps: run.maxSteps,
      userInstruction: run.userInstruction,
      brandKitId: run.brandKitId,
      storyId: run.storyId,
      comicId: run.comicId,
      comicVersionId: run.comicVersionId,
      panelsTotal: progress.panelsTotal,
      panelsWithImage: progress.panelsWithImage,
      renderedSlidesCount: progress.renderedSlidesCount,
      state,
    });

    const recentMessages: AgentLlmMessage[] = [
      { role: "system", content: buildAgentSystemPrompt() },
      ...(state.messages ?? []).slice(-8).map((m) => ({
        role: (m.role === "tool" ? "user" : m.role) as "user" | "assistant",
        content: m.toolName ? `[Kết quả ${m.toolName}] ${m.content}` : m.content,
      })),
      { role: "user", content: snapshot },
    ];

    const stepNumber = run.stepCount + 1;
    const tickStartedAt = Date.now();

    try {
      const availableTools =
        state.mode === "REVISION_LOOP"
          ? this.toolRegistry
              .getAllTools()
              .filter((t) => REVISION_TOOL_NAMES.has(t.name))
          : this.toolRegistry.getAllTools();

      const llmTurn = await runWithAiContext(
        {
          ownerId: run.ownerId,
          correlationId: run.id,
          comicId: run.comicId ?? undefined,
          operation: "AGENT_PLANNER",
          runRoutingOverrides: routingOverrides,
        },
        () =>
          this.llmClient.decideNextAction(recentMessages, availableTools),
      );

      const stepCostUsd = estimateAiCostUsd({
        category: "LLM",
        provider: llmTurn.provider,
        model: llmTurn.model,
        inputTokens: llmTurn.inputTokens,
        outputTokens: llmTurn.outputTokens,
      });

      if (!llmTurn.toolCall) {
        await this.prisma.agentStep.create({
          data: {
            runId: run.id,
            stepNumber,
            phase: run.currentPhase,
            thought: llmTurn.thought,
            toolName: "no_tool_call",
            toolInput: {} as any,
            toolOutput: {
              ok: false,
              summary: "LLM không chọn tool cụ thể trong lượt này.",
            } as any,
            status: "ERROR",
            durationMs: Date.now() - tickStartedAt,
            provider: llmTurn.provider,
            model: llmTurn.model,
            inputTokens: llmTurn.inputTokens,
            outputTokens: llmTurn.outputTokens,
            estimatedUsd: stepCostUsd,
          },
        });

        const nextMessages = [
          ...(state.messages ?? []),
          {
            role: "user" as const,
            content:
              "Bạn chưa gọi tool nào. Hãy chọn đúng 1 tool phù hợp theo [LIVE WORKSPACE SNAPSHOT] và gọi ngay.",
          },
        ].slice(-10);

        await this.prisma.agentRun.update({
          where: { id: run.id },
          data: {
            stepCount: stepNumber,
            totalTokens:
              run.totalTokens + llmTurn.inputTokens + llmTurn.outputTokens,
            estimatedUsd: Number((run.estimatedUsd + stepCostUsd).toFixed(6)),
            stateJson: { ...state, messages: nextMessages } as any,
          },
        });

        await this.enqueueTick(run.id, 800);
        return { status: "RUNNING", stepNumber, toolName: "no_tool_call" };
      }

      const { name: toolName, arguments: toolArgs } = llmTurn.toolCall;

      // Loop Breaker: detect repeated identical tool call
      const signature = `${toolName}:${JSON.stringify(toolArgs ?? {})}`;
      const consecutive =
        state.lastToolSignature === signature
          ? (state.consecutiveSameToolCount ?? 0) + 1
          : 1;
      state.lastToolSignature = signature;
      state.consecutiveSameToolCount = consecutive;

      if (consecutive >= 3) {
        const msg = `Phát hiện Agent gọi lặp "${toolName}" ${consecutive} lần liên tiếp với cùng tham số. Đã tạm dừng để bảo vệ hạn mức.`;
        await this.prisma.agentRun.update({
          where: { id: run.id },
          data: {
            status: "WAITING_APPROVAL",
            pendingCheckpoint: "STORYBOARD",
            checkpointSummary: msg,
            stateJson: state as any,
          },
        });
        return { status: "WAITING_APPROVAL", stepNumber, toolName };
      }

      const runPatch: {
        storyId?: string;
        comicId?: string;
        comicVersionId?: string;
        currentPhase?: string;
        pendingCheckpoint?: string | null;
        checkpointSummary?: string | null;
        finalSummary?: string | null;
      } = {};

      const toolResult = await this.toolRegistry.executeTool(toolName, toolArgs, {
        runId: run.id,
        ownerId: run.ownerId,
        stepNumber,
        autonomyMode: run.autonomyMode,
        artworkStrategy: run.artworkStrategy,
        brandKitId: run.brandKitId,
        storyId: run.storyId,
        comicId: run.comicId,
        comicVersionId: run.comicVersionId,
        routingOverrides,
        state,
        updateRunPatch: (patch) => Object.assign(runPatch, patch),
      });

      const stepStatus =
        toolResult.yieldState === "WAITING_ASYNC" ||
        toolResult.yieldState === "WAITING_APPROVAL"
          ? "YIELD"
          : toolResult.ok
            ? "OK"
            : "ERROR";

      await this.prisma.agentStep.create({
        data: {
          runId: run.id,
          stepNumber,
          phase: toolResult.phase ?? runPatch.currentPhase ?? run.currentPhase,
          thought: llmTurn.thought,
          toolName,
          toolInput: (toolArgs ?? {}) as any,
          toolOutput: toolResult as any,
          status: stepStatus,
          durationMs: Date.now() - tickStartedAt,
          provider: llmTurn.provider,
          model: llmTurn.model,
          inputTokens: llmTurn.inputTokens,
          outputTokens: llmTurn.outputTokens,
          estimatedUsd: stepCostUsd,
        },
      });

      const compactData = toolResult.data
        ? `\nDATA: ${JSON.stringify(toolResult.data).slice(0, 1800)}`
        : "";

      const nextMessages = [
        ...(state.messages ?? []),
        {
          role: "assistant" as const,
          content: `Gọi ${toolName}(${JSON.stringify(toolArgs ?? {}).slice(0, 220)})`,
        },
        {
          role: "tool" as const,
          toolName,
          content: `${toolResult.summary.slice(0, 600)}${compactData}`,
        },
      ].slice(-10);
      state.messages = nextMessages;
      (state as Record<string, unknown>).transientRetryCount = 0;

      let nextStatus: string = "RUNNING";
      let completedAt: Date | undefined;

      if (toolResult.yieldState === "COMPLETED") {
        nextStatus = "COMPLETED";
        completedAt = new Date();
      } else if (toolResult.yieldState === "WAITING_APPROVAL") {
        nextStatus = "WAITING_APPROVAL";
      } else if (toolResult.yieldState === "WAITING_ASYNC") {
        nextStatus = "WAITING_ASYNC";
      }

      await this.prisma.agentRun.update({
        where: { id: run.id },
        data: {
          status: nextStatus,
          stepCount: stepNumber,
          totalTokens:
            run.totalTokens + llmTurn.inputTokens + llmTurn.outputTokens,
          estimatedUsd: Number((run.estimatedUsd + stepCostUsd).toFixed(6)),
          currentPhase:
            runPatch.currentPhase ?? toolResult.phase ?? run.currentPhase,
          storyId: runPatch.storyId ?? run.storyId,
          comicId: runPatch.comicId ?? run.comicId,
          comicVersionId: runPatch.comicVersionId ?? run.comicVersionId,
          pendingCheckpoint:
            runPatch.pendingCheckpoint !== undefined
              ? runPatch.pendingCheckpoint
              : nextStatus === "WAITING_APPROVAL"
                ? toolResult.checkpoint ?? run.pendingCheckpoint
                : null,
          checkpointSummary:
            runPatch.checkpointSummary !== undefined
              ? runPatch.checkpointSummary
              : nextStatus === "WAITING_APPROVAL"
                ? toolResult.summary
                : null,
          finalSummary: runPatch.finalSummary ?? run.finalSummary,
          completedAt,
          stateJson: state as any,
        },
      });

      if (nextStatus === "RUNNING") {
        await this.enqueueTick(run.id, 500);
      } else if (nextStatus === "WAITING_ASYNC") {
        await this.enqueueTick(run.id, 15_000);
      } else if (
        nextStatus === "WAITING_APPROVAL" &&
        (runPatch.pendingCheckpoint === "ARTWORK_EXTENSION" ||
          toolResult.checkpoint === "ARTWORK_EXTENSION")
      ) {
        const cId = runPatch.comicId ?? run.comicId;
        const vId = runPatch.comicVersionId ?? run.comicVersionId;
        if (cId && vId) {
          for (const listener of extensionDispatchListeners) {
            Promise.resolve(
              listener({ runId: run.id, comicId: cId, versionId: vId }),
            ).catch(() => undefined);
          }
        }
      }

      return { status: nextStatus, stepNumber, toolName };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const isTransient =
        /timeout|aborted|fetch failed|ECONNRESET|ETIMEDOUT|429|502|503|504/i.test(
          errMsg,
        );
      const retryCount = Number(
        (state as Record<string, unknown>).transientRetryCount ?? 0,
      );

      if (isTransient && retryCount < 2) {
        (state as Record<string, unknown>).transientRetryCount = retryCount + 1;
        this.logger.warn(
          `AgentRun ${run.id} hit transient error at step ${stepNumber} (${errMsg}). Auto-retrying (${retryCount + 1}/2) in 5s...`,
        );
        await this.prisma.agentRun.update({
          where: { id: run.id },
          data: {
            stateJson: state as any,
          },
        });
        await this.enqueueTick(run.id, 5_000);
        return { status: "RUNNING", stepNumber };
      }

      this.logger.error(
        `AgentRun ${run.id} failed at step ${stepNumber}: ${errMsg}`,
      );

      await this.prisma.agentRun.update({
        where: { id: run.id },
        data: {
          status: "FAILED",
          errorMessage: errMsg.slice(0, 1000),
          completedAt: new Date(),
        },
      });

      return { status: "FAILED", stepNumber };
    }
  }
}
