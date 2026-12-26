import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../../database/prisma.service.js";
import type { ApifyActorTier } from "./apify-actor.registry.js";

export interface ApifyBudgetSummary {
  monthlyBudgetUsd: number;
  monthSpentUsd: number;
  remainingUsd: number;
  percentUsed: number;
  isWarning: boolean;
  isBlocked: boolean;
  tierMaxUsd: Record<ApifyActorTier, number>;
  pendingRunsCount: number;
}

@Injectable()
export class ApifyCostGuardService {
  private readonly logger = new Logger(ApifyCostGuardService.name);

  constructor(private readonly prisma: PrismaService) {}

  getMonthlyBudgetUsd(): number {
    const raw = Number(process.env.APIFY_MONTHLY_BUDGET_USD ?? "5.0");
    return Number.isFinite(raw) && raw > 0 ? raw : 5.0;
  }

  getTierMaxUsd(tier: ApifyActorTier): number {
    const map: Record<ApifyActorTier, number> = {
      BUDGET: Number(process.env.APIFY_MAX_USD_BUDGET_RUN ?? "0.05") || 0.05,
      PRO: Number(process.env.APIFY_MAX_USD_PRO_RUN ?? "0.25") || 0.25,
      EXPENSIVE:
        Number(process.env.APIFY_MAX_USD_EXPENSIVE_RUN ?? "0.50") || 0.5,
    };
    return map[tier] ?? 0.25;
  }

  async getBudgetSummary(): Promise<ApifyBudgetSummary> {
    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0),
    );
    const monthlyBudgetUsd = this.getMonthlyBudgetUsd();

    let monthSpentUsd = 0;
    let pendingRunsCount = 0;

    try {
      const [agg, pending] = await Promise.all([
        this.prisma.apifyRunAudit.aggregate({
          where: { createdAt: { gte: monthStart } },
          _sum: { usageTotalUsd: true },
        }),
        this.prisma.apifyRunAudit.count({
          where: { status: "RUNNING" },
        }),
      ]);
      monthSpentUsd = Number((agg._sum.usageTotalUsd ?? 0).toFixed(4));
      pendingRunsCount = pending;
    } catch (err) {
      this.logger.warn(
        `ApifyRunAudit query skipped (migration may not be applied yet): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    const remainingUsd = Math.max(
      0,
      Number((monthlyBudgetUsd - monthSpentUsd).toFixed(4)),
    );
    const percentUsed = Math.min(
      100,
      Math.round((monthSpentUsd / monthlyBudgetUsd) * 100),
    );

    return {
      monthlyBudgetUsd,
      monthSpentUsd,
      remainingUsd,
      percentUsed,
      isWarning: percentUsed >= 80,
      isBlocked: percentUsed >= 100,
      tierMaxUsd: {
        BUDGET: this.getTierMaxUsd("BUDGET"),
        PRO: this.getTierMaxUsd("PRO"),
        EXPENSIVE: this.getTierMaxUsd("EXPENSIVE"),
      },
      pendingRunsCount,
    };
  }

  async assertCanRun(
    tier: ApifyActorTier,
    allowBudgetOverride = false,
  ): Promise<{ maxTotalChargeUsd: number; summary: ApifyBudgetSummary }> {
    const summary = await this.getBudgetSummary();
    if (summary.isBlocked && tier === "EXPENSIVE" && !allowBudgetOverride) {
      throw new BadRequestException(
        `Đã chạm 100% ngân sách Apify tháng này ($${summary.monthSpentUsd.toFixed(2)}/$${summary.monthlyBudgetUsd.toFixed(2)}). Các Actor tầng EXPENSIVE tạm khóa để bảo vệ chi phí.`,
      );
    }
    const tierCap = this.getTierMaxUsd(tier);
    const maxTotalChargeUsd = summary.isBlocked
      ? Math.min(tierCap, 0.1)
      : Math.min(tierCap, Math.max(0.02, summary.remainingUsd));

    return { maxTotalChargeUsd, summary };
  }

  async recordRunStarted(params: {
    sourceId?: string;
    runId: string;
    datasetId?: string;
    actorId: string;
    actorTier: ApifyActorTier;
    platform: string;
    stage: "SCOUT" | "ENRICH";
  }): Promise<void> {
    try {
      await this.prisma.apifyRunAudit.upsert({
        where: { runId: params.runId },
        update: {
          status: "RUNNING",
          datasetId: params.datasetId ?? undefined,
        },
        create: {
          sourceId: params.sourceId ?? null,
          runId: params.runId,
          datasetId: params.datasetId ?? null,
          actorId: params.actorId,
          actorTier: params.actorTier,
          platform: params.platform,
          stage: params.stage,
          status: "RUNNING",
        },
      });
    } catch (err) {
      this.logger.warn(
        `recordRunStarted failed for ${params.runId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async recordRunFinished(params: {
    runId: string;
    status: "SYNCED" | "FAILED";
    itemsCollected?: number;
    trendsCreated?: number;
    usageTotalUsd?: number;
    errorMessage?: string;
  }): Promise<void> {
    try {
      await this.prisma.apifyRunAudit.updateMany({
        where: { runId: params.runId },
        data: {
          status: params.status,
          itemsCollected: params.itemsCollected ?? 0,
          trendsCreated: params.trendsCreated ?? 0,
          usageTotalUsd:
            typeof params.usageTotalUsd === "number" &&
            Number.isFinite(params.usageTotalUsd)
              ? params.usageTotalUsd
              : undefined,
          errorMessage: params.errorMessage ?? null,
          finishedAt: new Date(),
        },
      });
    } catch (err) {
      this.logger.warn(
        `recordRunFinished failed for ${params.runId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}
