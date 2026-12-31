import { InjectQueue } from "@nestjs/bullmq";
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import type { Queue } from "bullmq";
import { z } from "zod";
import { PrismaService } from "../../database/prisma.service.js";
import {
  AGENT_QUEUE_NAME,
  AgentHarnessService,
} from "./agent-harness.service.js";

const ScheduleUpsertSchema = z.object({
  name: z.string().min(2).max(120),
  cronExpr: z.string().min(5).max(60).optional().default("0 8 * * *"),
  timezone: z.string().min(2).max(60).optional().default("Asia/Ho_Chi_Minh"),
  isEnabled: z.boolean().optional().default(false),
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
  routingOverrides: z.record(z.string(), z.any()).optional().default({}),
  userInstruction: z.string().max(2000).nullable().optional(),
});

@Injectable()
export class AgentSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(AgentSchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly harness: AgentHarnessService,
    @Optional()
    @InjectQueue(AGENT_QUEUE_NAME)
    private readonly agentQueue?: Queue,
  ) {}

  async onModuleInit() {
    await this.syncRepeatableJobs().catch((err) => {
      this.logger.warn(
        `AgentSchedulerService.syncRepeatableJobs skipped: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    });
  }

  private repeatableJobKey(scheduleId: string) {
    return `agent-schedule:${scheduleId}`;
  }

  async syncRepeatableJobs() {
    if (!this.agentQueue) return;
    const enabledSchedules = await this.prisma.agentSchedule.findMany({
      where: { isEnabled: true },
    });

    for (const sched of enabledSchedules) {
      await this.upsertQueueRepeatable(sched.id, sched.cronExpr, sched.timezone);
    }
  }

  private async upsertQueueRepeatable(
    scheduleId: string,
    cronExpr: string,
    timezone: string,
  ) {
    if (!this.agentQueue) return;
    const key = this.repeatableJobKey(scheduleId);
    await this.agentQueue.upsertJobScheduler(
      key,
      {
        pattern: cronExpr,
        tz: timezone,
      },
      {
        name: "agent-schedule-trigger",
        data: { scheduleId },
        opts: {
          removeOnComplete: { age: 86400 },
          removeOnFail: { age: 604800 },
        },
      },
    );
  }

  private async removeQueueRepeatable(scheduleId: string) {
    if (!this.agentQueue) return;
    const key = this.repeatableJobKey(scheduleId);
    await this.agentQueue.removeJobScheduler(key).catch(() => undefined);
  }

  async listSchedules(ownerId = "default") {
    const items = await this.prisma.agentSchedule.findMany({
      where: { ownerId },
      orderBy: { createdAt: "desc" },
    });
    return { items };
  }

  async createSchedule(rawBody: unknown, ownerId = "default") {
    const parsed = ScheduleUpsertSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Cấu hình lịch chạy không hợp lệ",
        issues: parsed.error.issues,
      });
    }
    const dto = parsed.data;
    const created = await this.prisma.agentSchedule.create({
      data: {
        ownerId,
        name: dto.name.trim(),
        cronExpr: dto.cronExpr.trim(),
        timezone: dto.timezone.trim(),
        isEnabled: dto.isEnabled,
        goalType: dto.goalType,
        autonomyMode: dto.autonomyMode,
        artworkStrategy: dto.artworkStrategy,
        brandKitId: dto.brandKitId ?? null,
        routingOverrides: dto.routingOverrides as any,
        userInstruction: dto.userInstruction?.trim() || null,
      },
    });

    if (created.isEnabled) {
      await this.upsertQueueRepeatable(
        created.id,
        created.cronExpr,
        created.timezone,
      );
    }

    return created;
  }

  async updateSchedule(id: string, rawBody: unknown) {
    const existing = await this.prisma.agentSchedule.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy AgentSchedule "${id}".`);
    }

    const parsed = ScheduleUpsertSchema.partial().safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Cập nhật lịch chạy không hợp lệ",
        issues: parsed.error.issues,
      });
    }
    const dto = parsed.data;
    const updated = await this.prisma.agentSchedule.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.cronExpr !== undefined ? { cronExpr: dto.cronExpr.trim() } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone.trim() } : {}),
        ...(dto.isEnabled !== undefined ? { isEnabled: dto.isEnabled } : {}),
        ...(dto.goalType !== undefined ? { goalType: dto.goalType } : {}),
        ...(dto.autonomyMode !== undefined
          ? { autonomyMode: dto.autonomyMode }
          : {}),
        ...(dto.artworkStrategy !== undefined
          ? { artworkStrategy: dto.artworkStrategy }
          : {}),
        ...(dto.brandKitId !== undefined ? { brandKitId: dto.brandKitId } : {}),
        ...(dto.routingOverrides !== undefined
          ? { routingOverrides: dto.routingOverrides as any }
          : {}),
        ...(dto.userInstruction !== undefined
          ? { userInstruction: dto.userInstruction?.trim() || null }
          : {}),
      },
    });

    if (updated.isEnabled) {
      await this.upsertQueueRepeatable(
        updated.id,
        updated.cronExpr,
        updated.timezone,
      );
    } else {
      await this.removeQueueRepeatable(updated.id);
    }

    return updated;
  }

  async deleteSchedule(id: string) {
    const existing = await this.prisma.agentSchedule.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Không tìm thấy AgentSchedule "${id}".`);
    }
    await this.removeQueueRepeatable(id);
    await this.prisma.agentSchedule.delete({ where: { id } });
    return { deleted: true, id };
  }

  async triggerScheduleNow(scheduleId: string) {
    const sched = await this.prisma.agentSchedule.findUnique({
      where: { id: scheduleId },
    });
    if (!sched) {
      throw new NotFoundException(`Không tìm thấy AgentSchedule "${scheduleId}".`);
    }

    const run = await this.harness.startRun(
      {
        goalType: sched.goalType,
        autonomyMode: sched.autonomyMode,
        artworkStrategy: sched.artworkStrategy,
        brandKitId: sched.brandKitId,
        routingOverrides: (sched.routingOverrides as Record<string, any>) ?? {},
        userInstruction: sched.userInstruction,
      },
      sched.ownerId,
    );

    await this.prisma.agentSchedule.update({
      where: { id: sched.id },
      data: {
        lastRunAt: new Date(),
        lastRunId: run.id,
      },
    });

    return run;
  }
}
