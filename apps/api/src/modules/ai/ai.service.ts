import { Injectable, Logger } from "@nestjs/common";
import type {
  LlmAdaptationOutput,
  LlmProvider,
  StoryAdaptationPromptInput,
} from "./llm-provider.interface.js";
import { buildStoryAdaptationPrompt } from "./prompts/story-adaptation.prompt.js";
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

    // Priority: Gemini first -> OpenAI -> Fallback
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
}
