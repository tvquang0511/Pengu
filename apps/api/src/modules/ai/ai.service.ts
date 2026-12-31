import { Injectable, Logger, Optional } from "@nestjs/common";
import { AiCredentialsService } from "./ai-credentials.service.js";
import {
  getAiExecutionContext,
  runWithAiContext,
  type AiTaskKey,
} from "./ai-execution-context.js";
import { AiTaskRoutingService } from "./ai-task-routing.service.js";
import { AiUsageGuardService } from "./ai-usage-guard.service.js";
import type {
  LlmAdaptationOutput,
  LlmLocalizationOutput,
  LlmProvider,
  LlmScoringOutput,
  LlmSeedGenerationOutput,
  LlmStoryboardOutput,
  LlmTrendStoryRemixOutput,
  LlmViralTrendSynthesisOutput,
  StoryAdaptationPromptInput,
  StoryLocalizationPromptInput,
  StoryScoringPromptInput,
  StorySeedPromptInput,
  StoryboardPromptInput,
  TrendStoryRemixPromptInput,
  ViralTrendSynthesisPromptInput,
} from "./llm-provider.interface.js";
import { buildStoryAdaptationPrompt } from "./prompts/story-adaptation.prompt.js";
import {
  buildStoryLocalizationPrompt,
  MAX_LOCALIZATION_TOTAL_CHARS,
  splitStoryIntoTranslationChunks,
} from "./prompts/story-localization.prompt.js";
import { buildStorySeedPrompt } from "./prompts/story-seed.prompt.js";
import { buildStoryboardPrompt } from "./prompts/storyboard.prompt.js";
import { buildTrendStoryRemixPrompt } from "./prompts/trend-story-remix.prompt.js";
import { FallbackLlmProvider } from "./providers/fallback-llm.provider.js";
import { GeminiLlmProvider } from "./providers/gemini-llm.provider.js";
import { OpenAiLlmProvider } from "./providers/openai-llm.provider.js";

export type RequestedLlmProvider = "auto" | "gemini" | "openai" | "fallback";

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private readonly geminiProvider: GeminiLlmProvider,
    private readonly openAiProvider: OpenAiLlmProvider,
    private readonly fallbackProvider: FallbackLlmProvider,
    @Optional() private readonly credentials?: AiCredentialsService,
    @Optional() private readonly usageGuard?: AiUsageGuardService,
    @Optional() private readonly taskRouting?: AiTaskRoutingService,
  ) {}

  getProviderStatus() {
    const active = this.resolveProvider("auto");
    const preferredByok = this.credentials?.getPreferredCachedCredential("LLM");
    const envPreferred = (process.env.LLM_PROVIDER ?? "").trim().toLowerCase();
    const defaultPriority =
      preferredByok?.provider === "openai" || (!preferredByok && envPreferred === "openai")
        ? ["openai", "gemini", "fallback"]
        : ["gemini", "openai", "fallback"];

    const activeByok =
      active.name === "openai" || active.name === "gemini"
        ? this.credentials?.getCachedCredential("LLM", active.name)
        : undefined;

    return {
      activeProvider: active.name,
      activeKeySource: activeByok ? "BYOK" : "SYSTEM_ENV",
      activeCredentialLabel: activeByok?.label ?? null,
      defaultPriority,
      models: {
        openai: this.openAiProvider.getModel(),
        gemini: this.geminiProvider.getModel(),
      },
      openaiBaseUrl: this.openAiProvider.getBaseUrl(),
      configured: {
        gemini: this.geminiProvider.isConfigured(),
        openai: this.openAiProvider.isConfigured(),
        fallback: true,
      },
    };
  }

  resolveProvider(requested: RequestedLlmProvider = "auto"): LlmProvider {
    const preferredByok = this.credentials?.getPreferredCachedCredential("LLM");
    const envPreferred = (process.env.LLM_PROVIDER ?? "").trim().toLowerCase();
    const target =
      requested !== "auto"
        ? requested
        : preferredByok?.provider === "openai" || preferredByok?.provider === "gemini"
          ? preferredByok.provider
          : envPreferred === "gemini" ||
              envPreferred === "openai" ||
              envPreferred === "fallback"
            ? envPreferred
            : "auto";

    if (target === "gemini") {
      return this.geminiProvider.isConfigured()
        ? this.geminiProvider
        : this.fallbackProvider;
    }

    if (target === "openai") {
      return this.openAiProvider.isConfigured()
        ? this.openAiProvider
        : this.fallbackProvider;
    }

    if (target === "fallback") {
      return this.fallbackProvider;
    }

    if (this.geminiProvider.isConfigured()) {
      return this.geminiProvider;
    }
    if (this.openAiProvider.isConfigured()) {
      return this.openAiProvider;
    }
    return this.fallbackProvider;
  }

  buildManualBridgePrompt(input: StoryAdaptationPromptInput): string {
    const { systemInstruction, userPrompt } = buildStoryAdaptationPrompt(input);
    return `${systemInstruction}\n\n---\n\n${userPrompt}`;
  }

  buildManualStoryboardPrompt(input: StoryboardPromptInput): string {
    const { systemInstruction, userPrompt } = buildStoryboardPrompt(input);
    return `${systemInstruction}\n\n---\n\n${userPrompt}`;
  }

  buildManualSeedPrompt(input: StorySeedPromptInput): string {
    const { systemInstruction, userPrompt } = buildStorySeedPrompt(input);
    return `${systemInstruction}\n\n---\n\n${userPrompt}`;
  }

  buildManualTrendRemixPrompt(input: TrendStoryRemixPromptInput): string {
    const { systemInstruction, userPrompt } = buildTrendStoryRemixPrompt(input);
    return `${systemInstruction}\n\n---\n\n${userPrompt}`;
  }

  buildManualLocalizationPrompt(input: StoryLocalizationPromptInput): string {
    const { systemInstruction, userPrompt } = buildStoryLocalizationPrompt(input);
    return `${systemInstruction}\n\n---\n\n${userPrompt}`;
  }

  private buildProviderChain(
    requested: RequestedLlmProvider = "auto",
  ): LlmProvider[] {
    const primary = this.resolveProvider(requested);
    const chain: LlmProvider[] = [primary];

    if (primary.name === "openai" && this.geminiProvider.isConfigured()) {
      chain.push(this.geminiProvider);
    } else if (primary.name === "gemini" && this.openAiProvider.isConfigured()) {
      chain.push(this.openAiProvider);
    }

    if (primary.name !== "fallback") {
      chain.push(this.fallbackProvider);
    }

    return chain;
  }

  private async runWithFallback<T>(
    requestedProvider: RequestedLlmProvider,
    taskDescription: string,
    executor: (provider: LlmProvider) => Promise<T>,
    operation = "llm_call",
    taskKey?: AiTaskKey,
  ): Promise<T> {
    const resolvedRoute =
      taskKey && this.taskRouting
        ? this.taskRouting.resolveRoute(taskKey)
        : undefined;

    const effectiveRequested: RequestedLlmProvider =
      requestedProvider !== "auto"
        ? requestedProvider
        : resolvedRoute?.provider === "openai" ||
            resolvedRoute?.provider === "gemini" ||
            resolvedRoute?.provider === "fallback"
          ? resolvedRoute.provider
          : "auto";

    const chain = this.buildProviderChain(effectiveRequested);
    const strictRouting = Boolean(resolvedRoute?.strict);
    let lastError: unknown;

    if (chain[0] && chain[0].name !== "fallback") {
      await this.usageGuard?.assertWithinBudget({
        category: "LLM",
        provider: chain[0].name,
        operation,
      });
    }

    const attempts = strictRouting ? chain.slice(0, 1) : chain;

    for (let i = 0; i < attempts.length; i++) {
      const provider = attempts[i];
      const startedAt = Date.now();
      try {
        if (i === 0) {
          this.logger.log(
            `${taskDescription} using provider "${provider.name}"${resolvedRoute ? ` [route=${resolvedRoute.tier}${resolvedRoute.modelOverride ? `:${resolvedRoute.modelOverride}` : ""}]` : ""}`,
          );
        } else {
          this.logger.warn(
            `${taskDescription}: retrying with fallback provider "${provider.name}"`,
          );
        }

        const activeRouteForAttempt =
          resolvedRoute &&
          (!resolvedRoute.provider || resolvedRoute.provider === provider.name)
            ? resolvedRoute
            : undefined;

        const output = await runWithAiContext(
          {
            ...getAiExecutionContext(),
            taskKey: taskKey ?? getAiExecutionContext().taskKey,
            resolvedRoute: activeRouteForAttempt,
          },
          () => executor(provider),
        );

        const telemetry = (output as { telemetry?: Record<string, any> })?.telemetry;
        const keySource =
          activeRouteForAttempt?.credentialId ||
          ((provider.name === "openai" || provider.name === "gemini") &&
            this.credentials?.getCachedCredential("LLM", provider.name))
            ? "BYOK"
            : "SYSTEM_ENV";
        await this.usageGuard?.recordUsage({
          category: "LLM",
          provider: provider.name,
          model: String(telemetry?.model ?? provider.name),
          operation: taskKey ?? operation,
          keySource,
          inputTokens: Number(telemetry?.inputTokens ?? 0),
          outputTokens: Number(telemetry?.outputTokens ?? 0),
          durationMs: Number(telemetry?.latencyMs ?? Date.now() - startedAt),
          status: "OK",
        });
        return output;
      } catch (error) {
        lastError = error;
        await this.usageGuard?.recordUsage({
          category: "LLM",
          provider: provider.name,
          model: provider.name,
          operation: taskKey ?? operation,
          durationMs: Date.now() - startedAt,
          status: "FAILED",
          errorMessage: error instanceof Error ? error.message : String(error),
        });
        this.logger.warn(
          `Provider "${provider.name}" failed for ${taskDescription} (${(error as Error).message}).`,
        );
      }
    }

    throw lastError;
  }

  async adaptStory(
    input: StoryAdaptationPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmAdaptationOutput> {
    return this.runWithFallback(
      requestedProvider,
      `Adapting story "${input.title}"`,
      (provider) => provider.adaptStory(input),
      "STORY_ADAPT",
      "STORY_ADAPT",
    );
  }

  async generateStoryboard(
    input: StoryboardPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmStoryboardOutput> {
    return this.runWithFallback(
      requestedProvider,
      `Generating ${input.targetPanelCount}-panel storyboard for "${input.title}"`,
      (provider) => provider.generateStoryboard(input),
      "STORYBOARD_WRITE",
      "STORYBOARD_WRITE",
    );
  }

  async scoreStory(
    input: StoryScoringPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmScoringOutput> {
    return this.runWithFallback(
      requestedProvider,
      `Scoring story "${input.title}"`,
      (provider) => provider.scoreStory(input),
      "STORY_SCORE",
      "STORY_SCORE",
    );
  }

  async localizeStory(
    input: StoryLocalizationPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
    options?: { rejectFallback?: boolean },
  ): Promise<LlmLocalizationOutput> {
    if (input.originalText.length > MAX_LOCALIZATION_TOTAL_CHARS) {
      throw new Error(
        `Nội dung gốc quá dài (${input.originalText.length.toLocaleString("vi-VN")} ký tự, tối đa ${MAX_LOCALIZATION_TOTAL_CHARS.toLocaleString("vi-VN")} ký tự). Vui lòng tách hoặc rút gọn trước khi chuyển ngữ.`,
      );
    }

    const chunks = splitStoryIntoTranslationChunks(input.originalText);
    if (chunks.length <= 1) {
      const out = await this.runWithFallback(
        requestedProvider,
        `Localizing story "${input.title}"`,
        (provider) => provider.localizeStory(input),
        "STORY_LOCALIZE",
        "STORY_LOCALIZE",
      );
      if (
        options?.rejectFallback &&
        requestedProvider !== "fallback" &&
        out.telemetry.provider === "fallback"
      ) {
        throw new Error(
          "Không có AI provider khả dụng để chuyển ngữ (tất cả provider đều lỗi hoặc chưa cấu hình API key).",
        );
      }
      return out;
    }

    const translatedParts: string[] = [];
    const notes: string[] = [];
    let finalTitle = input.title;
    let firstTelemetry: LlmLocalizationOutput["telemetry"] | null = null;
    let totalLatency = 0;

    for (let idx = 0; idx < chunks.length; idx++) {
      const partOut = await this.runWithFallback(
        requestedProvider,
        `Localizing story "${input.title}" (part ${idx + 1}/${chunks.length})`,
        (provider) =>
          provider.localizeStory({
            ...input,
            originalText: chunks[idx],
            chunkIndex: idx,
            totalChunks: chunks.length,
          }),
        "STORY_LOCALIZE",
        "STORY_LOCALIZE",
      );
      if (
        options?.rejectFallback &&
        requestedProvider !== "fallback" &&
        partOut.telemetry.provider === "fallback"
      ) {
        throw new Error(
          `AI provider thất bại ở đoạn ${idx + 1}/${chunks.length}. Không lưu bản dịch thiếu để tránh mất nội dung.`,
        );
      }
      if (idx === 0) {
        finalTitle = partOut.result.title;
        firstTelemetry = partOut.telemetry;
      }
      totalLatency += partOut.telemetry.latencyMs;
      translatedParts.push(partOut.result.localizedText.trim());
      if (partOut.result.culturalNotes?.trim()) {
        notes.push(partOut.result.culturalNotes.trim());
      }
    }

    return {
      result: {
        title: finalTitle,
        localizedText: translatedParts.join("\n\n"),
        culturalNotes:
          notes.length > 0 ? Array.from(new Set(notes)).join(" · ").slice(0, 600) : undefined,
      },
      telemetry: {
        ...(firstTelemetry ?? {
          provider: "auto",
          model: "unknown",
          promptVersion: "story-localization-v2.0",
          latencyMs: totalLatency,
        }),
        latencyMs: totalLatency,
      },
    };
  }

  async generateStoryFromSeed(
    input: StorySeedPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmSeedGenerationOutput> {
    return this.runWithFallback(
      requestedProvider,
      `Generating story from seed (${input.visualAnchor})`,
      (provider) => provider.generateStoryFromSeed(input),
      "TREND_SYNTHESIS",
      "TREND_SYNTHESIS",
    );
  }

  async synthesizeViralTrends(
    input: ViralTrendSynthesisPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmViralTrendSynthesisOutput> {
    return this.runWithFallback(
      requestedProvider,
      `Synthesizing viral trends from ${input.platform} (${input.posts.length} posts)`,
      (provider) => provider.synthesizeViralTrends(input),
      "TREND_SYNTHESIS",
      "TREND_SYNTHESIS",
    );
  }

  async remixTrendIntoStory(
    input: TrendStoryRemixPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmTrendStoryRemixOutput> {
    return this.runWithFallback(
      requestedProvider,
      `Remixing viral trend "${input.topicTitle}" into original story`,
      (provider) => provider.remixTrendIntoStory(input),
      "TREND_SYNTHESIS",
      "TREND_SYNTHESIS",
    );
  }
}
