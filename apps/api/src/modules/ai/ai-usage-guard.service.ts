import { HttpException, HttpStatus, Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service.js";
import { getAiExecutionContext } from "./ai-execution-context.js";

export type AiUsageCategory = "LLM" | "IMAGE";

export interface RecordAiUsageInput {
  ownerId?: string;
  category: AiUsageCategory;
  provider: string;
  model: string;
  operation: string;
  keySource?: "BYOK" | "SYSTEM_ENV";
  inputTokens?: number;
  outputTokens?: number;
  imageCount?: number;
  durationMs?: number;
  status?: "OK" | "FAILED" | "BLOCKED";
  errorMessage?: string | null;
  correlationId?: string | null;
  comicId?: string | null;
}

export interface AiUsageSummaryDto {
  windowStartIso: string;
  resetHourUtc: number;
  dailyBudgetUsd: number;
  todaySpentUsd: number;
  remainingBudgetUsd: number;
  percentBudgetUsed: number;
  dailyMaxImages: number;
  todayImages: number;
  todayTokens: number;
  todayCalls: number;
  maxCallsPerRun: number;
  monthSpentUsd: number;
  isWarning: boolean;
  isBlocked: boolean;
  byProvider: Array<{
    provider: string;
    category: string;
    calls: number;
    tokens: number;
    images: number;
    usd: number;
  }>;
  recentLogs: Array<{
    id: string;
    category: string;
    provider: string;
    model: string;
    operation: string;
    inputTokens: number;
    outputTokens: number;
    imageCount: number;
    estimatedUsd: number;
    durationMs: number;
    status: string;
    errorMessage: string | null;
    createdAt: string;
  }>;
}

export function computeDailyWindowStart(
  now: Date = new Date(),
  resetHourUtc = 0,
): Date {
  const safeHour = ((Math.floor(resetHourUtc) % 24) + 24) % 24;
  const start = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      safeHour,
      0,
      0,
      0,
    ),
  );
  if (now.getTime() < start.getTime()) {
    start.setUTCDate(start.getUTCDate() - 1);
  }
  return start;
}

export function estimateAiCostUsd(params: {
  category: AiUsageCategory;
  provider: string;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  imageCount?: number;
}): number {
  const provider = params.provider.toLowerCase();
  if (provider === "fallback" || provider === "pollinations") {
    return 0;
  }

  if (params.category === "IMAGE") {
    const count = Math.max(0, params.imageCount ?? 1);
    if (provider === "cloudflare" || provider === "huggingface") return 0;
    if (provider === "together") return Number((count * 0.003).toFixed(6));
    if (provider === "gemini") return Number((count * 0.02).toFixed(6));
    if (provider === "openai") return Number((count * 0.04).toFixed(6));
    return Number((count * 0.01).toFixed(6));
  }

  const inTok = Math.max(0, params.inputTokens ?? 0);
  const outTok = Math.max(0, params.outputTokens ?? 0);
  const model = (params.model ?? "").toLowerCase();

  let inPerM = 0.2;
  let outPerM = 0.6;
  if (provider === "gemini") {
    inPerM = model.includes("pro") ? 1.25 : 0.15;
    outPerM = model.includes("pro") ? 5.0 : 0.6;
  } else if (provider === "openai") {
    if (model.includes("gpt-4o") && !model.includes("mini")) {
      inPerM = 2.5;
      outPerM = 10.0;
    } else {
      // FIT-AI Qwen-27B / gpt-4o-mini / Groq / OpenRouter budget tier
      inPerM = 0.2;
      outPerM = 0.6;
    }
  }

  const usd = (inTok / 1_000_000) * inPerM + (outTok / 1_000_000) * outPerM;
  return Number(usd.toFixed(6));
}

@Injectable()
export class AiUsageGuardService {
  private readonly logger = new Logger(AiUsageGuardService.name);

  constructor(private readonly prisma: PrismaService) {}

  getResetHourUtc(): number {
    const raw = Number(process.env.AI_BUDGET_RESET_HOUR_UTC ?? "0");
    return Number.isFinite(raw) ? raw : 0;
  }

  getDailyBudgetUsd(): number {
    const raw = Number(process.env.AI_DAILY_BUDGET_USD ?? "2.0");
    return Number.isFinite(raw) && raw > 0 ? raw : 2.0;
  }

  getDailyMaxImages(): number {
    const raw = Number(process.env.AI_DAILY_MAX_IMAGES ?? "80");
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 80;
  }

  getMaxCallsPerRun(): number {
    const raw = Number(process.env.AI_MAX_CALLS_PER_RUN ?? "25");
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 25;
  }

  async assertWithinBudget(params: {
    category: AiUsageCategory;
    provider?: string;
    operation?: string;
    ownerId?: string;
    correlationId?: string;
    allowBudgetOverride?: boolean;
  }): Promise<void> {
    const ctx = getAiExecutionContext();
    const ownerId = params.ownerId ?? ctx.ownerId ?? "default";
    const correlationId = params.correlationId ?? ctx.correlationId;
    const allowOverride =
      params.allowBudgetOverride ?? ctx.allowBudgetOverride ?? false;

    if (
      allowOverride ||
      params.provider === "fallback" ||
      params.provider === "pollinations"
    ) {
      return;
    }

    const windowStart = computeDailyWindowStart(
      new Date(),
      this.getResetHourUtc(),
    );

    try {
      const [todayAgg, runCalls] = await Promise.all([
        this.prisma.aiUsageAudit.aggregate({
          where: {
            ownerId,
            status: "OK",
            createdAt: { gte: windowStart },
          },
          _sum: {
            estimatedUsd: true,
            imageCount: true,
          },
        }),
        correlationId
          ? this.prisma.aiUsageAudit.count({
              where: { correlationId, status: { in: ["OK", "FAILED"] } },
            })
          : Promise.resolve(0),
      ]);

      const todayUsd = Number((todayAgg._sum.estimatedUsd ?? 0).toFixed(6));
      const todayImages = todayAgg._sum.imageCount ?? 0;
      const dailyBudgetUsd = this.getDailyBudgetUsd();
      const dailyMaxImages = this.getDailyMaxImages();
      const maxCallsPerRun = this.getMaxCallsPerRun();

      if (correlationId && runCalls >= maxCallsPerRun) {
        await this.recordUsage({
          ownerId,
          category: params.category,
          provider: params.provider ?? "guard",
          model: "budget-guard",
          operation: params.operation ?? ctx.operation ?? "unknown",
          status: "BLOCKED",
          errorMessage: `Exceeded AI_MAX_CALLS_PER_RUN (${runCalls}/${maxCallsPerRun})`,
          correlationId,
          comicId: ctx.comicId,
        });
        throw new HttpException(
          {
            errorCode: "AI_BUDGET_EXCEEDED",
            retryable: false,
            message: `Phiên chạy đã đạt giới hạn tối đa ${maxCallsPerRun} lệnh AI (${correlationId}). Dừng tự động để chống vòng lặp.`,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (params.category === "IMAGE" && todayImages >= dailyMaxImages) {
        await this.recordUsage({
          ownerId,
          category: "IMAGE",
          provider: params.provider ?? "guard",
          model: "budget-guard",
          operation: params.operation ?? ctx.operation ?? "image_gen",
          status: "BLOCKED",
          errorMessage: `Exceeded AI_DAILY_MAX_IMAGES (${todayImages}/${dailyMaxImages})`,
          correlationId,
          comicId: ctx.comicId,
        });
        throw new HttpException(
          {
            errorCode: "AI_BUDGET_EXCEEDED",
            retryable: false,
            message: `Đã đạt giới hạn ${dailyMaxImages} ảnh AI hôm nay. Hạn mức sẽ khôi phục lúc 07:00 sáng (GMT+7).`,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (todayUsd >= dailyBudgetUsd) {
        await this.recordUsage({
          ownerId,
          category: params.category,
          provider: params.provider ?? "guard",
          model: "budget-guard",
          operation: params.operation ?? ctx.operation ?? "unknown",
          status: "BLOCKED",
          errorMessage: `Exceeded AI_DAILY_BUDGET_USD ($${todayUsd.toFixed(3)}/$${dailyBudgetUsd.toFixed(2)})`,
          correlationId,
          comicId: ctx.comicId,
        });
        throw new HttpException(
          {
            errorCode: "AI_BUDGET_EXCEEDED",
            retryable: false,
            message: `Đã chạm hạn mức AI ngày ($${todayUsd.toFixed(2)} / $${dailyBudgetUsd.toFixed(2)}). Hạn mức khôi phục lúc 07:00 sáng (GMT+7).`,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(
        `AiUsageGuardService check skipped: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  async recordUsage(input: RecordAiUsageInput): Promise<void> {
    const ctx = getAiExecutionContext();
    const ownerId = input.ownerId ?? ctx.ownerId ?? "default";
    const status = input.status ?? "OK";
    const estimatedUsd =
      status === "OK"
        ? estimateAiCostUsd({
            category: input.category,
            provider: input.provider,
            model: input.model,
            inputTokens: input.inputTokens,
            outputTokens: input.outputTokens,
            imageCount: input.imageCount,
          })
        : 0;

    try {
      await this.prisma.aiUsageAudit.create({
        data: {
          ownerId,
          category: input.category,
          provider: input.provider,
          model: (input.model || "unknown").slice(0, 150),
          operation: (input.operation || ctx.operation || "unknown").slice(0, 60),
          keySource: input.keySource ?? "SYSTEM_ENV",
          inputTokens: Math.max(0, Math.floor(input.inputTokens ?? 0)),
          outputTokens: Math.max(0, Math.floor(input.outputTokens ?? 0)),
          imageCount: Math.max(0, Math.floor(input.imageCount ?? 0)),
          estimatedUsd,
          durationMs: Math.max(0, Math.floor(input.durationMs ?? 0)),
          status,
          errorMessage: input.errorMessage ?? null,
          correlationId: input.correlationId ?? ctx.correlationId ?? null,
          comicId: input.comicId ?? ctx.comicId ?? null,
        },
      });
    } catch (err) {
      this.logger.warn(
        `recordUsage failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async getUsageSummary(ownerId = "default"): Promise<AiUsageSummaryDto> {
    const now = new Date();
    const resetHourUtc = this.getResetHourUtc();
    const windowStart = computeDailyWindowStart(now, resetHourUtc);
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0),
    );

    const dailyBudgetUsd = this.getDailyBudgetUsd();
    const dailyMaxImages = this.getDailyMaxImages();
    const maxCallsPerRun = this.getMaxCallsPerRun();

    const [todayRows, monthAgg, recentLogs] = await Promise.all([
      this.prisma.aiUsageAudit.findMany({
        where: { ownerId, createdAt: { gte: windowStart } },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.aiUsageAudit.aggregate({
        where: { ownerId, status: "OK", createdAt: { gte: monthStart } },
        _sum: { estimatedUsd: true },
      }),
      this.prisma.aiUsageAudit.findMany({
        where: { ownerId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);

    let todaySpentUsd = 0;
    let todayImages = 0;
    let todayTokens = 0;
    let todayCalls = 0;
    const providerMap = new Map<
      string,
      {
        provider: string;
        category: string;
        calls: number;
        tokens: number;
        images: number;
        usd: number;
      }
    >();

    for (const row of todayRows) {
      if (row.status === "OK") {
        todaySpentUsd += row.estimatedUsd;
        todayImages += row.imageCount;
        todayTokens += row.inputTokens + row.outputTokens;
        todayCalls++;
      }
      const mapKey = `${row.category}:${row.provider}`;
      const existing = providerMap.get(mapKey) ?? {
        provider: row.provider,
        category: row.category,
        calls: 0,
        tokens: 0,
        images: 0,
        usd: 0,
      };
      existing.calls++;
      existing.tokens += row.inputTokens + row.outputTokens;
      existing.images += row.imageCount;
      existing.usd = Number((existing.usd + row.estimatedUsd).toFixed(5));
      providerMap.set(mapKey, existing);
    }

    todaySpentUsd = Number(todaySpentUsd.toFixed(4));
    const remainingBudgetUsd = Math.max(
      0,
      Number((dailyBudgetUsd - todaySpentUsd).toFixed(4)),
    );
    const percentBudgetUsed = Math.min(
      100,
      Math.round((todaySpentUsd / dailyBudgetUsd) * 100),
    );
    const monthSpentUsd = Number((monthAgg._sum.estimatedUsd ?? 0).toFixed(4));

    return {
      windowStartIso: windowStart.toISOString(),
      resetHourUtc,
      dailyBudgetUsd,
      todaySpentUsd,
      remainingBudgetUsd,
      percentBudgetUsed,
      dailyMaxImages,
      todayImages,
      todayTokens,
      todayCalls,
      maxCallsPerRun,
      monthSpentUsd,
      isWarning: percentBudgetUsed >= 80 || todayImages >= dailyMaxImages * 0.8,
      isBlocked: todaySpentUsd >= dailyBudgetUsd || todayImages >= dailyMaxImages,
      byProvider: Array.from(providerMap.values()).sort(
        (a, b) => b.usd - a.usd || b.calls - a.calls,
      ),
      recentLogs: recentLogs.map((r) => ({
        id: r.id,
        category: r.category,
        provider: r.provider,
        model: r.model,
        operation: r.operation,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        imageCount: r.imageCount,
        estimatedUsd: r.estimatedUsd,
        durationMs: r.durationMs,
        status: r.status,
        errorMessage: r.errorMessage,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }
}
