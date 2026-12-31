import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service.js";
import {
  AiCredentialsService,
  type AiCredentialCategory,
  type ResolvedAiCredential,
} from "./ai-credentials.service.js";
import {
  getAiExecutionContext,
  type AiRouteOverride,
  type AiTaskKey,
  type ResolvedAiRouteRuntime,
} from "./ai-execution-context.js";

export interface AiTaskCatalogItem {
  taskKey: AiTaskKey;
  category: AiCredentialCategory;
  label: string;
  description: string;
  recommendedHint: string;
}

export const AI_TASK_CATALOG: AiTaskCatalogItem[] = [
  {
    taskKey: "AGENT_PLANNER",
    category: "LLM",
    label: "Bộ não điều phối Agent",
    description: "Suy luận, chọn tool_call và điều phối pipeline tự động",
    recommendedHint: "Gemini 2.5 Flash / Qwen-27B",
  },
  {
    taskKey: "STORY_SCORE",
    category: "LLM",
    label: "Chấm điểm & Gợi ý Hướng đi",
    description: "Chấm điểm ứng viên trong Hộp duyệt và đề xuất Top-2 Direction",
    recommendedHint: "Model nhanh, chi phí thấp (Gemini Flash-Lite / Groq)",
  },
  {
    taskKey: "TREND_SYNTHESIS",
    category: "LLM",
    label: "Giải phẫu Trend & Remix Hạt giống",
    description: "Phân tích dữ liệu Apify Viral Radar và tạo truyện từ Trend",
    recommendedHint: "Model ngữ cảnh rộng (Gemini Flash / Qwen-27B)",
  },
  {
    taskKey: "STORY_LOCALIZE",
    category: "LLM",
    label: "Dịch song ngữ văn học",
    description: "Chuyển ngữ truyện tiếng Anh sang tiếng Việt giàu cảm xúc",
    recommendedHint: "Qwen-27B / Gemini Flash",
  },
  {
    taskKey: "STORY_ADAPT",
    category: "LLM",
    label: "Chuyển thể Bản thảo",
    description: "Rút Hook, cấu trúc kịch bản và hồ sơ nhân vật",
    recommendedHint: "Qwen-27B / Gemini Flash",
  },
  {
    taskKey: "STORYBOARD_WRITE",
    category: "LLM",
    label: "Viết Storyboard & Prompt vẽ",
    description: "Chia khung tranh, viết lời dẫn/thoại và mô tả hình ảnh",
    recommendedHint: "Model chủ lực chất lượng cao nhất",
  },
  {
    taskKey: "STORYBOARD_LINT_FIX",
    category: "LLM",
    label: "Kiểm định & Tự sửa Linter",
    description: "Đánh giá mạch cảm xúc và tự sửa lỗi Storyboard (Auto-Fix)",
    recommendedHint: "Model tuân thủ JSON chặt",
  },
  {
    taskKey: "SOCIAL_CAPTION",
    category: "LLM",
    label: "Viết Smart Caption MXH",
    description: "Soạn caption, CTA và hashtag riêng cho Facebook / IG / TikTok",
    recommendedHint: "Model copywriting tự nhiên",
  },
  {
    taskKey: "PANEL_IMAGE",
    category: "IMAGE",
    label: "Vẽ ảnh Khung tranh",
    description: "Sinh ảnh minh họa từng khung truyện 1080×1350",
    recommendedHint: "Cloudflare Workers AI Flux / HuggingFace",
  },
  {
    taskKey: "CHARACTER_SHEET",
    category: "IMAGE",
    label: "Vẽ Character Sheet",
    description: "Sinh bảng tham chiếu nhân vật nhất quán",
    recommendedHint: "Together Flux / Cloudflare / Gemini Image",
  },
];

const TASK_CATALOG_MAP = new Map<AiTaskKey, AiTaskCatalogItem>(
  AI_TASK_CATALOG.map((item) => [item.taskKey, item]),
);

export const VALID_AI_TASK_KEYS = new Set<string>(
  AI_TASK_CATALOG.map((item) => item.taskKey),
);

interface CachedTaskRoute {
  id: string;
  ownerId: string;
  taskKey: AiTaskKey;
  credentialId: string | null;
  provider: string | null;
  modelOverride: string | null;
  isEnabled: boolean;
}

export interface UpsertTaskRouteInput {
  taskKey: string;
  credentialId?: string | null;
  provider?: string | null;
  modelOverride?: string | null;
  isEnabled?: boolean;
}

@Injectable()
export class AiTaskRoutingService implements OnModuleInit {
  private readonly logger = new Logger(AiTaskRoutingService.name);
  private readonly cache = new Map<string, Map<AiTaskKey, CachedTaskRoute>>();

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly credentials?: AiCredentialsService,
  ) {}

  async onModuleInit() {
    await this.refreshCache("default");
  }

  async refreshCache(ownerId = "default"): Promise<void> {
    try {
      const rows = await this.prisma.aiTaskRoute.findMany({
        where: { ownerId },
      });
      const map = new Map<AiTaskKey, CachedTaskRoute>();
      for (const row of rows) {
        if (!VALID_AI_TASK_KEYS.has(row.taskKey)) continue;
        map.set(row.taskKey as AiTaskKey, {
          id: row.id,
          ownerId: row.ownerId,
          taskKey: row.taskKey as AiTaskKey,
          credentialId: row.credentialId,
          provider: row.provider,
          modelOverride: row.modelOverride,
          isEnabled: row.isEnabled,
        });
      }
      this.cache.set(ownerId, map);
    } catch (err) {
      this.logger.warn(
        `AiTaskRoutingService.refreshCache skipped: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  getCatalog(): AiTaskCatalogItem[] {
    return AI_TASK_CATALOG;
  }

  private buildRuntimeFromCandidate(
    taskKey: AiTaskKey,
    category: AiCredentialCategory,
    tier: ResolvedAiRouteRuntime["tier"],
    ownerId: string,
    candidate: {
      credentialId?: string | null;
      provider?: string | null;
      modelOverride?: string | null;
      strict?: boolean;
    },
  ): ResolvedAiRouteRuntime | null {
    const cleanCredId = candidate.credentialId?.trim() || undefined;
    const cleanProvider = candidate.provider?.trim().toLowerCase() || undefined;
    const cleanModel = candidate.modelOverride?.trim() || undefined;

    if (cleanCredId) {
      const cred = this.credentials?.getCachedCredentialById(
        cleanCredId,
        ownerId,
      );
      if (cred && cred.category === category) {
        return {
          taskKey,
          category,
          tier,
          credentialId: cred.id,
          credentialLabel: cred.label,
          provider: cred.provider,
          apiKey: cred.apiKey,
          baseUrl: cred.baseUrl,
          modelOverride: cleanModel ?? cred.model,
          extraConfig: cred.extraConfig,
          strict: Boolean(candidate.strict),
        };
      }
      // Credential was disabled or deleted -> non-strict: fall through unless provider is also set
      if (!cleanProvider) return null;
    }

    if (cleanProvider && cleanProvider !== "auto") {
      // Check if there's an enabled BYOK credential matching this provider
      const cred = this.credentials?.getCachedCredential(
        category,
        cleanProvider as ResolvedAiCredential["provider"],
        ownerId,
      );
      return {
        taskKey,
        category,
        tier,
        credentialId: cred?.id,
        credentialLabel: cred?.label,
        provider: cleanProvider,
        apiKey: cred?.apiKey,
        baseUrl: cred?.baseUrl,
        modelOverride: cleanModel ?? cred?.model,
        extraConfig: cred?.extraConfig,
        strict: Boolean(candidate.strict),
      };
    }

    if (cleanModel) {
      // Model override only, reuse global preferred credential
      const preferred = this.credentials?.getPreferredCachedCredential(
        category,
        ownerId,
      );
      return {
        taskKey,
        category,
        tier,
        credentialId: preferred?.id,
        credentialLabel: preferred?.label,
        provider: preferred?.provider,
        apiKey: preferred?.apiKey,
        baseUrl: preferred?.baseUrl,
        modelOverride: cleanModel,
        extraConfig: preferred?.extraConfig,
        strict: Boolean(candidate.strict),
      };
    }

    return null;
  }

  /**
   * Non-Strict 4-Tier Resolution Chain:
   * Tier 1: Step Override (tool_call aiOverride)
   * Tier 2: Run Override (AgentRun.routingOverrides[taskKey])
   * Tier 3: Task Default (Settings AiTaskRoute)
   * Tier 4: Global Default (BYOK default -> SYSTEM_ENV)
   */
  resolveRoute(
    taskKey: AiTaskKey,
    options?: {
      ownerId?: string;
      runOverrides?: Partial<Record<AiTaskKey, AiRouteOverride>>;
      stepOverride?: AiRouteOverride;
    },
  ): ResolvedAiRouteRuntime {
    const meta = TASK_CATALOG_MAP.get(taskKey);
    const category: AiCredentialCategory = meta?.category ?? "LLM";
    const ctx = getAiExecutionContext();
    const ownerId = options?.ownerId ?? ctx.ownerId ?? "default";

    // Tier 1: Step Override
    const stepOverride = options?.stepOverride ?? ctx.stepOverride;
    if (stepOverride) {
      const resolved = this.buildRuntimeFromCandidate(
        taskKey,
        category,
        "STEP_OVERRIDE",
        ownerId,
        {
          credentialId: stepOverride.credentialId,
          provider: stepOverride.provider,
          modelOverride: stepOverride.model,
          strict: stepOverride.strict,
        },
      );
      if (resolved) return resolved;
    }

    // Tier 2: Run Override
    const runOverride =
      options?.runOverrides?.[taskKey] ?? ctx.runRoutingOverrides?.[taskKey];
    if (runOverride) {
      const resolved = this.buildRuntimeFromCandidate(
        taskKey,
        category,
        "RUN_OVERRIDE",
        ownerId,
        {
          credentialId: runOverride.credentialId,
          provider: runOverride.provider,
          modelOverride: runOverride.model,
          strict: runOverride.strict,
        },
      );
      if (resolved) return resolved;
    }

    // Tier 3: Settings Task Default
    const saved = this.cache.get(ownerId)?.get(taskKey);
    if (saved && saved.isEnabled) {
      const resolved = this.buildRuntimeFromCandidate(
        taskKey,
        category,
        "TASK_DEFAULT",
        ownerId,
        {
          credentialId: saved.credentialId,
          provider: saved.provider,
          modelOverride: saved.modelOverride,
        },
      );
      if (resolved) return resolved;
    }

    // Tier 4: Global BYOK Default -> System Env
    const globalCred = this.credentials?.getPreferredCachedCredential(
      category,
      ownerId,
    );
    if (globalCred) {
      return {
        taskKey,
        category,
        tier: "GLOBAL_DEFAULT",
        credentialId: globalCred.id,
        credentialLabel: globalCred.label,
        provider: globalCred.provider,
        apiKey: globalCred.apiKey,
        baseUrl: globalCred.baseUrl,
        modelOverride: globalCred.model,
        extraConfig: globalCred.extraConfig,
        strict: false,
      };
    }

    return {
      taskKey,
      category,
      tier: "SYSTEM_ENV",
      provider:
        category === "LLM"
          ? (process.env.LLM_PROVIDER ?? "auto").trim().toLowerCase()
          : (process.env.IMAGE_PROVIDER ?? "auto").trim().toLowerCase(),
      strict: false,
    };
  }

  async listRoutingOverview(ownerId = "default") {
    await this.refreshCache(ownerId);
    const savedMap = this.cache.get(ownerId) ?? new Map<AiTaskKey, CachedTaskRoute>();
    const credentials = (await this.credentials?.listPublicCredentials(ownerId)) ?? [];

    const tasks = AI_TASK_CATALOG.map((item) => {
      const saved = savedMap.get(item.taskKey) ?? null;
      const effective = this.resolveRoute(item.taskKey, { ownerId });
      return {
        ...item,
        savedRoute: saved
          ? {
              id: saved.id,
              credentialId: saved.credentialId,
              provider: saved.provider,
              modelOverride: saved.modelOverride,
              isEnabled: saved.isEnabled,
            }
          : null,
        effective: {
          tier: effective.tier,
          provider: effective.provider ?? "auto",
          credentialId: effective.credentialId ?? null,
          credentialLabel: effective.credentialLabel ?? null,
          model: effective.modelOverride ?? null,
        },
      };
    });

    return {
      ownerId,
      nonStrictFallback: true,
      tasks,
      credentials: credentials.filter((c) => c.isEnabled),
    };
  }

  async saveRoutes(routes: UpsertTaskRouteInput[], ownerId = "default") {
    if (!Array.isArray(routes)) {
      throw new BadRequestException("routes phải là mảng cấu hình công đoạn.");
    }

    for (const r of routes) {
      const key = String(r.taskKey ?? "").trim().toUpperCase();
      if (!VALID_AI_TASK_KEYS.has(key)) {
        throw new BadRequestException(`taskKey không hợp lệ: ${key}`);
      }
      const credId = r.credentialId?.trim() || null;
      const provider = r.provider?.trim().toLowerCase() || null;
      const modelOverride = r.modelOverride?.trim() || null;

      if (!credId && (!provider || provider === "auto") && !modelOverride) {
        await this.prisma.aiTaskRoute.deleteMany({
          where: { ownerId, taskKey: key },
        });
        continue;
      }

      await this.prisma.aiTaskRoute.upsert({
        where: { ownerId_taskKey: { ownerId, taskKey: key } },
        create: {
          ownerId,
          taskKey: key,
          credentialId: credId,
          provider: provider === "auto" ? null : provider,
          modelOverride,
          isEnabled: r.isEnabled ?? true,
        },
        update: {
          credentialId: credId,
          provider: provider === "auto" ? null : provider,
          modelOverride,
          isEnabled: r.isEnabled ?? true,
        },
      });
    }

    await this.refreshCache(ownerId);
    return this.listRoutingOverview(ownerId);
  }

  async resetRoute(taskKey: string, ownerId = "default") {
    const key = taskKey.trim().toUpperCase();
    if (!VALID_AI_TASK_KEYS.has(key)) {
      throw new BadRequestException(`taskKey không hợp lệ: ${key}`);
    }
    await this.prisma.aiTaskRoute.deleteMany({
      where: { ownerId, taskKey: key },
    });
    await this.refreshCache(ownerId);
    return this.listRoutingOverview(ownerId);
  }
}
