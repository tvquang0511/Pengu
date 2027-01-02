import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { Observable, Subject, finalize, interval, map, merge } from "rxjs";
import { PrismaService } from "../../database/prisma.service.js";
import {
  PanelUploadService,
  registerPanelUploadedHook,
} from "../images/panel-upload.service.js";
import {
  AgentHarnessService,
  registerExtensionDispatchHook,
} from "./agent-harness.service.js";

export interface ExtensionBridgeJobPayload {
  agentRunId: string;
  comicId: string;
  comicTitle: string;
  artStyleName?: string | null;
  versionId: string;
  apiBaseUrl: string;
  targetProvider: "gemini" | "chatgpt";
  autoStart: boolean;
  dispatchedAt?: number;
  styleReferenceUrl?: string | null;
  panels: Array<{
    panelId: string;
    panelNumber: number;
    narration?: string;
    turnPrompt: string;
    prompt: string;
    negativePrompt?: string | null;
  }>;
  pacing: {
    beforeSubmitDelayMs: [number, number];
    betweenPanelsDelayMs: [number, number];
    generationTimeoutMs: number;
  };
}

export interface ExtensionPresenceStatus {
  online: boolean;
  activeStreams: number;
  lastSeenAt: string | null;
}

const HEARTBEAT_TTL_MS = 45_000;

@Injectable()
export class ExtensionBridgeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExtensionBridgeService.name);
  private readonly jobStream$ = new Subject<ExtensionBridgeJobPayload>();
  private readonly claimedRuns = new Map<string, number>(); // runId -> claimedAt ms
  private priorityDispatchRunId: string | null = null;
  private activeStreamCount = 0;
  private lastHeartbeatAt: number | null = null;
  private unregisterUploadHook?: () => void;
  private unregisterDispatchHook?: () => void;

  constructor(
    private readonly prisma: PrismaService,
    private readonly harness: AgentHarnessService,
    @Optional() private readonly panelUpload?: PanelUploadService,
  ) {}

  onModuleInit() {
    this.unregisterUploadHook = registerPanelUploadedHook((comicVersionId) =>
      this.handlePanelUploaded(comicVersionId),
    );
    this.unregisterDispatchHook = registerExtensionDispatchHook((params) =>
      this.publishExtensionJob(params).then(() => undefined),
    );
  }

  onModuleDestroy() {
    this.unregisterUploadHook?.();
    this.unregisterDispatchHook?.();
    this.jobStream$.complete();
  }

  markHeartbeat() {
    this.lastHeartbeatAt = Date.now();
  }

  getExtensionPresence(): ExtensionPresenceStatus {
    const now = Date.now();
    const recentlySeen =
      this.lastHeartbeatAt !== null &&
      now - this.lastHeartbeatAt <= HEARTBEAT_TTL_MS;
    return {
      online: this.activeStreamCount > 0 || recentlySeen,
      activeStreams: this.activeStreamCount,
      lastSeenAt: this.lastHeartbeatAt
        ? new Date(this.lastHeartbeatAt).toISOString()
        : null,
    };
  }

  /**
   * Real-time SSE stream for the Pengu Chrome Extension.
   * Sends a heartbeat every 15s + instant job pushes when Agent reaches ARTWORK_EXTENSION.
   */
  getEventStream(): Observable<{ type: string; data: unknown }> {
    return new Observable<{ type: string; data: unknown }>((subscriber) => {
      this.activeStreamCount++;
      this.markHeartbeat();

      const heartbeat$ = interval(15_000).pipe(
        map(() => {
          this.markHeartbeat();
          return {
            type: "ping",
            data: { ts: Date.now() },
          };
        }),
      );
      const jobs$ = this.jobStream$.pipe(
        map((payload) => ({
          type: "extension_job",
          data: payload,
        })),
      );

      const sub = merge(heartbeat$, jobs$)
        .pipe(
          finalize(() => {
            this.activeStreamCount = Math.max(0, this.activeStreamCount - 1);
          }),
        )
        .subscribe(subscriber);

      return () => sub.unsubscribe();
    });
  }

  async buildJobPayload(params: {
    runId: string;
    comicId: string;
    versionId: string;
    onlyPanelNumbers?: number[];
    includeTextInImage?: boolean;
  }): Promise<ExtensionBridgeJobPayload | null> {
    if (!this.panelUpload) return null;

    // FIX (Agent v2 Phase 1): Call getVersionExtensionJob (returns full panels[]),
    // NOT getVersionBatchPrompt (which only returns masterPrompt).
    const extJob: any = await this.panelUpload.getVersionExtensionJob(
      params.comicId,
      params.versionId,
      Boolean(params.includeTextInImage),
    );

    const panelsWithAssets = await this.prisma.panel.findMany({
      where: { comicVersionId: params.versionId },
      orderBy: { panelNumber: "asc" },
      include: { assets: { where: { type: "PANEL_IMAGE" } } },
    });
    const hasImgSet = new Set(
      panelsWithAssets
        .filter((p) => p.assets.length > 0)
        .map((p) => p.panelNumber),
    );

    const rawPanels: Array<{
      panelId: string;
      panelNumber: number;
      narration?: string;
      turnPrompt: string;
      prompt: string;
      negativePrompt?: string | null;
    }> = (extJob?.panels ?? []).map((p: any) => {
      const text = String(p.turnPrompt ?? p.prompt ?? p.fullPrompt ?? "");
      return {
        panelId: p.panelId ?? p.id,
        panelNumber: p.panelNumber,
        narration: typeof p.narration === "string" ? p.narration : "",
        turnPrompt: text,
        prompt: text,
        negativePrompt: p.negativePrompt ?? null,
      };
    });

    const targetPanels = params.onlyPanelNumbers?.length
      ? rawPanels.filter((p) => params.onlyPanelNumbers!.includes(p.panelNumber))
      : rawPanels.filter((p) => !hasImgSet.has(p.panelNumber));

    if (targetPanels.length === 0) return null;

    const port = process.env.PORT ?? "4000";
    const apiBaseUrl = (
      process.env.API_PUBLIC_URL ?? `http://localhost:${port}/api/v1`
    ).replace(/\/+$/, "");

    return {
      agentRunId: params.runId,
      comicId: params.comicId,
      comicTitle: extJob?.comicTitle ?? "Pengu Comic",
      artStyleName: extJob?.artStyleName ?? null,
      versionId: params.versionId,
      apiBaseUrl,
      targetProvider: "gemini",
      autoStart: true,
      dispatchedAt: Date.now(),
      styleReferenceUrl: extJob?.styleReferenceUrl ?? null,
      panels: targetPanels,
      pacing: {
        beforeSubmitDelayMs: [1200, 2400],
        betweenPanelsDelayMs: [3500, 6000],
        generationTimeoutMs: 95_000,
      },
    };
  }

  async publishExtensionJob(params: {
    runId: string;
    comicId: string;
    versionId: string;
    onlyPanelNumbers?: number[];
    includeTextInImage?: boolean;
  }): Promise<boolean> {
    const payload = await this.buildJobPayload(params);
    if (!payload) return false;
    this.claimedRuns.set(params.runId, Date.now());
    this.jobStream$.next(payload);
    this.logger.log(
      `Dispatched Extension Bridge batch for AgentRun ${params.runId} (${payload.panels.length} panels)`,
    );
    return true;
  }

  /**
   * Manual re-dispatch button from 07 Agent Studio UI.
   */
  async dispatchForRun(runId: string): Promise<{
    dispatched: boolean;
    panelCount: number;
    presence: ExtensionPresenceStatus;
  }> {
    const run = await this.prisma.agentRun.findUnique({ where: { id: runId } });
    if (!run || !run.comicId || !run.comicVersionId) {
      throw new NotFoundException(
        `AgentRun "${runId}" chưa có ComicVersion để gửi sang Extension.`,
      );
    }

    this.claimedRuns.delete(runId);
    const payload = await this.buildJobPayload({
      runId: run.id,
      comicId: run.comicId,
      versionId: run.comicVersionId,
    });
    if (!payload) {
      return {
        dispatched: false,
        panelCount: 0,
        presence: this.getExtensionPresence(),
      };
    }

    this.priorityDispatchRunId = run.id;
    if (this.activeStreamCount > 0) {
      this.claimedRuns.set(run.id, Date.now());
      this.jobStream$.next(payload);
    }
    return {
      dispatched: true,
      panelCount: payload.panels.length,
      presence: this.getExtensionPresence(),
    };
  }

  /**
   * Pull fallback for Chrome MV3 Service Worker (called via chrome.alarms every 30s).
   */
  async claimNextPendingJob(): Promise<ExtensionBridgeJobPayload | null> {
    this.markHeartbeat();
    const now = Date.now();
    for (const [id, ts] of this.claimedRuns.entries()) {
      if (now - ts > 3 * 60_000) this.claimedRuns.delete(id);
    }

    // Prioritize an explicitly re-dispatched run first
    if (this.priorityDispatchRunId) {
      const targetId = this.priorityDispatchRunId;
      this.priorityDispatchRunId = null;
      const run = await this.prisma.agentRun.findUnique({
        where: { id: targetId },
      });
      if (run && run.comicId && run.comicVersionId) {
        const payload = await this.buildJobPayload({
          runId: run.id,
          comicId: run.comicId,
          versionId: run.comicVersionId,
        });
        if (payload) {
          this.claimedRuns.set(run.id, now);
          return payload;
        }
      }
    }

    const waitingRuns = await this.prisma.agentRun.findMany({
      where: {
        status: "WAITING_APPROVAL",
        pendingCheckpoint: "ARTWORK_EXTENSION",
        comicId: { not: null },
        comicVersionId: { not: null },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
    });

    for (const run of waitingRuns) {
      if (this.claimedRuns.has(run.id)) continue;
      const payload = await this.buildJobPayload({
        runId: run.id,
        comicId: run.comicId!,
        versionId: run.comicVersionId!,
      });
      if (payload) {
        this.claimedRuns.set(run.id, now);
        return payload;
      }
    }

    return null;
  }

  /**
   * Auto-Resume Hook: triggered whenever any PANEL_IMAGE is uploaded.
   * When all panels of a waiting AgentRun have images, automatically wakes up the Agent!
   */
  async handlePanelUploaded(comicVersionId: string): Promise<void> {
    const waitingRun = await this.prisma.agentRun.findFirst({
      where: {
        comicVersionId,
        status: "WAITING_APPROVAL",
        pendingCheckpoint: "ARTWORK_EXTENSION",
      },
      orderBy: { updatedAt: "desc" },
    });

    if (!waitingRun) return;

    const panels = await this.prisma.panel.findMany({
      where: { comicVersionId },
      include: { assets: { where: { type: "PANEL_IMAGE" } } },
    });

    if (panels.length === 0) return;
    const readyCount = panels.filter((p) => p.assets.length > 0).length;

    if (readyCount >= panels.length) {
      this.claimedRuns.delete(waitingRun.id);
      this.logger.log(
        `All ${readyCount}/${panels.length} panel images uploaded for AgentRun ${waitingRun.id}. Auto-resuming Agent!`,
      );
      await this.harness
        .resumeRun(
          waitingRun.id,
          `Chrome Extension đã tự động đẩy đủ ${readyCount}/${panels.length} ảnh khung tranh. Tiếp tục chế bản slide PNG.`,
        )
        .catch((err) =>
          this.logger.warn(
            `Auto-resume failed for AgentRun ${waitingRun.id}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          ),
        );
    }
  }

  async reportExtensionIssue(runId: string, message: string) {
    this.claimedRuns.delete(runId);
    await this.prisma.agentRun.updateMany({
      where: { id: runId, status: "WAITING_APPROVAL" },
      data: {
        checkpointSummary: `Chrome Extension tạm dừng: ${message.slice(0, 400)}. Bạn có thể kiểm tra tab Gemini rồi bấm Tiếp tục.`,
      },
    });
    return { ok: true };
  }
}
