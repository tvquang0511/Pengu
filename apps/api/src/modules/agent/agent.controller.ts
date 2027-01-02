import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Sse,
} from "@nestjs/common";
import { AgentHarnessService } from "./agent-harness.service.js";
import { AGENT_PERSONAS } from "./agent-personas.catalog.js";
import { AgentSchedulerService } from "./agent-scheduler.service.js";
import { ExtensionBridgeService } from "./extension-bridge.service.js";
import { AgentToolRegistry } from "./tools/agent-tool.registry.js";

@Controller("agent")
export class AgentController {
  constructor(
    private readonly harness: AgentHarnessService,
    private readonly scheduler: AgentSchedulerService,
    private readonly toolRegistry: AgentToolRegistry,
    private readonly extensionBridge: ExtensionBridgeService,
  ) {}

  @Get("personas")
  listPersonas() {
    return { items: AGENT_PERSONAS };
  }

  @Get("tools")
  listTools() {
    return {
      tools: this.toolRegistry.getAllTools().map((t) => ({
        name: t.name,
        phase: t.phase,
        description: t.description,
      })),
    };
  }

  @Post("runs")
  startRun(@Body() body: unknown) {
    return this.harness.startRun(body, "default");
  }

  @Get("runs")
  listRuns(
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : undefined;
    return this.harness.listRuns({
      ownerId: "default",
      status,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
  }

  @Get("runs/:id")
  getRunDetail(@Param("id") id: string) {
    return this.harness.getRunDetail(id);
  }

  @Get("runs/:id/workspace")
  async getRunWorkspace(@Param("id") id: string) {
    const workspace = await this.harness.getRunWorkspace(id);
    return {
      ...workspace,
      extensionPresence: this.extensionBridge.getExtensionPresence(),
    };
  }

  @Post("runs/:id/dispatch-extension")
  dispatchExtensionForRun(@Param("id") id: string) {
    return this.extensionBridge.dispatchForRun(id);
  }

  @Post("runs/:id/message")
  sendUserMessage(@Param("id") id: string, @Body() body: unknown) {
    return this.harness.sendUserMessage(id, body);
  }

  @Patch("runs/:id/panels/:panelId")
  quickEditPanel(
    @Param("id") id: string,
    @Param("panelId") panelId: string,
    @Body()
    body: {
      narration?: string;
      sceneDescription?: string;
      dialogueText?: string;
    },
  ) {
    return this.harness.quickEditPanel(id, panelId, body ?? {});
  }

  @Post("runs/:id/approve")
  approveCheckpoint(@Param("id") id: string, @Body() body: unknown) {
    return this.harness.approveCheckpoint(id, body);
  }

  @Post("runs/:id/resume")
  resumeRun(
    @Param("id") id: string,
    @Body()
    body?: {
      note?: string;
      routingOverrides?: Record<string, any>;
    },
  ) {
    return this.harness.resumeRun(id, body?.note, body?.routingOverrides);
  }

  @Post("runs/:id/cancel")
  cancelRun(@Param("id") id: string) {
    return this.harness.cancelRun(id);
  }

  @Get("schedules")
  listSchedules() {
    return this.scheduler.listSchedules("default");
  }

  @Post("schedules")
  createSchedule(@Body() body: unknown) {
    return this.scheduler.createSchedule(body, "default");
  }

  @Patch("schedules/:id")
  updateSchedule(@Param("id") id: string, @Body() body: unknown) {
    return this.scheduler.updateSchedule(id, body);
  }

  @Delete("schedules/:id")
  deleteSchedule(@Param("id") id: string) {
    return this.scheduler.deleteSchedule(id);
  }

  @Post("schedules/:id/trigger")
  triggerSchedule(@Param("id") id: string) {
    return this.scheduler.triggerScheduleNow(id);
  }

  // --- Chrome Extension Auto-Bridge (SSE + Pull Fallback) ---

  @Get("extension/status")
  getExtensionStatus() {
    return this.extensionBridge.getExtensionPresence();
  }

  @Sse("extension/stream")
  streamExtensionJobs() {
    return this.extensionBridge.getEventStream();
  }

  @Get("extension/pending-job")
  async claimPendingExtensionJob() {
    const job = await this.extensionBridge.claimNextPendingJob();
    return { job };
  }

  @Post("extension/runs/:runId/report")
  reportExtensionIssue(
    @Param("runId") runId: string,
    @Body() body: { message?: string },
  ) {
    return this.extensionBridge.reportExtensionIssue(
      runId,
      body?.message ?? "Extension tạm dừng xử lý.",
    );
  }
}
