import { Injectable, Logger } from "@nestjs/common";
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
  ) {}

  getProviderStatus() {
    const active = this.resolveProvider("auto");
    const envPreferred = (process.env.LLM_PROVIDER ?? "").trim().toLowerCase();
    const defaultPriority =
      envPreferred === "openai"
        ? ["openai", "gemini", "fallback"]
        : ["gemini", "openai", "fallback"];

    return {
      activeProvider: active.name,
      defaultPriority,
      models: {
        openai: this.openAiProvider.getModel(),
        gemini: (process.env.GEMINI_MODEL ?? "gemini-2.5-flash").trim(),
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
    const envPreferred = (process.env.LLM_PROVIDER ?? "").trim().toLowerCase();
    const target =
      requested !== "auto"
        ? requested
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
  ): Promise<T> {
    const chain = this.buildProviderChain(requestedProvider);
    let lastError: unknown;

    for (let i = 0; i < chain.length; i++) {
      const provider = chain[i];
      try {
        if (i === 0) {
          this.logger.log(`${taskDescription} using provider "${provider.name}"`);
        } else {
          this.logger.warn(
            `${taskDescription}: retrying with fallback provider "${provider.name}"`,
          );
        }
        return await executor(provider);
      } catch (error) {
        lastError = error;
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
    );
  }

  async localizeStory(
    input: StoryLocalizationPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmLocalizationOutput> {
    return this.runWithFallback(
      requestedProvider,
      `Localizing story "${input.title}"`,
      (provider) => provider.localizeStory(input),
    );
  }

  async generateStoryFromSeed(
    input: StorySeedPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmSeedGenerationOutput> {
    return this.runWithFallback(
      requestedProvider,
      `Generating story from seed (${input.visualAnchor})`,
      (provider) => provider.generateStoryFromSeed(input),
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
    );
  }
}
