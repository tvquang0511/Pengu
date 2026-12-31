import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { Observable, Subject, interval, map, merge } from "rxjs";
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
  versionId: string;
  apiBaseUrl: string;
  targetProvider: "gemini" | "chatgpt";
  autoStart: boolean;
  styleReferenceUrl?: string | null;
  panels: Array<{
    panelId: string;
    panelNumber: number;
    prompt: string;
    negativePrompt?: string | null;
  }>;
  pacing: {
    beforeSubmitDelayMs: [number, number];
    betweenPanelsDelayMs: [number, number];
    generationTimeoutMs: number;
  };
}

@Injectable()
export class ExtensionBridgeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExtensionBridgeService.name);
  private readonly jobStream$ = new Subject<ExtensionBridgeJobPayload>();
  private readonly claimedRuns = new Map<string, number>(); // runId -> claimedAt ms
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

  /**
   * Real-time SSE stream for the Pengu Chrome Extension.
   * Sends a heartbeat every 15s + instant job pushes when Agent reaches ARTWORK_EXTENSION.
   */
  getEventStream(): Observable<{ type: string; data: unknown }> {
    const heartbeat$ = interval(15_000).pipe(
      map(() => ({
        type: "ping",
        data: { ts: Date.now() },
      })),
    );
    const jobs$ = this.jobStream$.pipe(
      map((payload) => ({
        type: "extension_job",
        data: payload,
      })),
    );
    return merge(heartbeat$, jobs$);
  }

  async buildJobPayload(params: {
    runId: string;
    comicId: string;
    versionId: string;
    onlyPanelNumbers?: number[];
  }): Promise<ExtensionBridgeJobPayload | null> {
    if (!this.panelUpload) return null;

    const batch: any = await this.panelUpload.getVersionBatchPrompt(
      params.comicId,
      params.versionId,
      false,
    );

    const panelsWithAssets = await this.prisma.panel.findMany({
      where: { comicVersionId: params.versionId },
      orderBy: { panelNumber: "asc" },
      include: { assets: { where: { type: "PANEL_IMAGE" } } },
    });
    const hasImgSet = new Set(
      panelsWithAssets.filter((p) => p.assets.length > 0).map((p) => p.panelNumber),
    );

    const rawPanels: Array<{
      panelId: string;
      panelNumber: number;
      prompt: string;
      negativePrompt?: string | null;
    }> = (batch?.panels ?? []).map((p: any) => ({
      panelId: p.panelId ?? p.id,
      panelNumber: p.panelNumber,
      prompt: p.prompt ?? p.fullPrompt ?? "",
      negativePrompt: p.negativePrompt ?? null,
    }));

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
      comicTitle: batch?.comicTitle ?? "Pengu Comic",
      versionId: params.versionId,
      apiBaseUrl,
      targetProvider: "gemini",
      autoStart: true,
      styleReferenceUrl: batch?.styleReferenceUrl ?? null,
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
   * Pull fallback for Chrome MV3 Service Worker (called via chrome.alarms every 20s).
   * Ensures jobs are never missed even if the Service Worker was asleep when SSE emitted.
   */
  async claimNextPendingJob(): Promise<ExtensionBridgeJobPayload | null> {
    const now = Date.now();
    // Clean expired claims (> 3 minutes)
    for (const [id, ts] of this.claimedRuns.entries()) {
      if (now - ts > 3 * 60_000) this.claimedRuns.delete(id);
    }

    const waitingRuns = await this.prisma.agentRun.findMany({
      where: {
        status: "WAITING_APPROVAL",
        pendingCheckpoint: "ARTWORK_EXTENSION",
        comicId: { not: null },
        comicVersionId: { not: null },
      },
      orderBy: { updatedAt: "asc" },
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
          `Chrome Extension đã tự động đẩy đủ ${readyCount}/${panels.length} ảnh khung tranh. Hãy gọi render_comic_slides ngay.`,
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
