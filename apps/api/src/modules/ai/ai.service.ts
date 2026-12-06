import { Injectable, Logger } from "@nestjs/common";
import type {
  LlmAdaptationOutput,
  LlmLocalizationOutput,
  LlmProvider,
  LlmScoringOutput,
  LlmSeedGenerationOutput,
  LlmStoryboardOutput,
  StoryAdaptationPromptInput,
  StoryLocalizationPromptInput,
  StoryScoringPromptInput,
  StorySeedPromptInput,
  StoryboardPromptInput,
} from "./llm-provider.interface.js";
import { buildStoryAdaptationPrompt } from "./prompts/story-adaptation.prompt.js";
import { buildStorySeedPrompt } from "./prompts/story-seed.prompt.js";
import { buildStoryboardPrompt } from "./prompts/storyboard.prompt.js";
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
    return {
      defaultPriority: ["gemini", "openai", "fallback"],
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

  async adaptStory(
    input: StoryAdaptationPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmAdaptationOutput> {
    const provider = this.resolveProvider(requestedProvider);
    this.logger.log(
      `Adapting story "${input.title}" using provider "${provider.name}"`,
    );

    try {
      return await provider.adaptStory(input);
    } catch (error) {
      if (provider.name !== "fallback") {
        this.logger.warn(
          `Provider "${provider.name}" failed (${(error as Error).message}). Falling back to deterministic analyzer.`,
        );
        return this.fallbackProvider.adaptStory(input);
      }
      throw error;
    }
  }

  async generateStoryboard(
    input: StoryboardPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmStoryboardOutput> {
    const provider = this.resolveProvider(requestedProvider);
    this.logger.log(
      `Generating ${input.targetPanelCount}-panel storyboard for "${input.title}" using provider "${provider.name}"`,
    );

    try {
      return await provider.generateStoryboard(input);
    } catch (error) {
      if (provider.name !== "fallback") {
        this.logger.warn(
          `Provider "${provider.name}" failed (${(error as Error).message}). Falling back to deterministic storyboard.`,
        );
        return this.fallbackProvider.generateStoryboard(input);
      }
      throw error;
    }
  }

  async scoreStory(
    input: StoryScoringPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmScoringOutput> {
    const provider = this.resolveProvider(requestedProvider);
    this.logger.log(
      `Scoring story "${input.title}" using provider "${provider.name}"`,
    );

    try {
      return await provider.scoreStory(input);
    } catch (error) {
      if (provider.name !== "fallback") {
        this.logger.warn(
          `Provider "${provider.name}" failed (${(error as Error).message}). Falling back to deterministic scorer.`,
        );
        return this.fallbackProvider.scoreStory(input);
      }
      throw error;
    }
  }

  async localizeStory(
    input: StoryLocalizationPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmLocalizationOutput> {
    const provider = this.resolveProvider(requestedProvider);
    this.logger.log(
      `Localizing story "${input.title}" using provider "${provider.name}"`,
    );

    try {
      return await provider.localizeStory(input);
    } catch (error) {
      if (provider.name !== "fallback") {
        this.logger.warn(
          `Provider "${provider.name}" failed localization (${(error as Error).message}). Falling back to original text.`,
        );
        return this.fallbackProvider.localizeStory(input);
      }
      throw error;
    }
  }

  async generateStoryFromSeed(
    input: StorySeedPromptInput,
    requestedProvider: RequestedLlmProvider = "auto",
  ): Promise<LlmSeedGenerationOutput> {
    const provider = this.resolveProvider(requestedProvider);
    this.logger.log(
      `Generating story from seed (${input.visualAnchor}) using provider "${provider.name}"`,
    );

    try {
      return await provider.generateStoryFromSeed(input);
    } catch (error) {
      if (provider.name !== "fallback") {
        this.logger.warn(
          `Provider "${provider.name}" failed seed generation (${(error as Error).message}). Falling back to deterministic template.`,
        );
        return this.fallbackProvider.generateStoryFromSeed(input);
      }
      throw error;
    }
  }
}
