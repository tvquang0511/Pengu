import { Injectable, Optional } from "@nestjs/common";
import { AiCredentialsService } from "../ai-credentials.service.js";
import { getAiExecutionContext } from "../ai-execution-context.js";
import {
  StoryAdaptationResultSchema,
  StoryScoreResultSchema,
  StoryboardResultSchema,
} from "../../../schemas/index.js";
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
} from "../llm-provider.interface.js";
import {
  STORY_ADAPTATION_PROMPT_VERSION,
  buildStoryAdaptationPrompt,
} from "../prompts/story-adaptation.prompt.js";
import {
  STORY_LOCALIZATION_PROMPT_VERSION,
  StoryLocalizationResultSchema,
  buildStoryLocalizationPrompt,
} from "../prompts/story-localization.prompt.js";
import {
  STORY_SCORING_PROMPT_VERSION,
  buildStoryScoringPrompt,
} from "../prompts/story-scoring.prompt.js";
import {
  STORY_SEED_PROMPT_VERSION,
  StorySeedGenerationResultSchema,
  buildStorySeedPrompt,
} from "../prompts/story-seed.prompt.js";
import {
  STORYBOARD_PROMPT_VERSION,
  buildStoryboardPrompt,
} from "../prompts/storyboard.prompt.js";
import {
  TREND_STORY_REMIX_PROMPT_VERSION,
  TrendStoryRemixResultSchema,
  buildTrendStoryRemixPrompt,
} from "../prompts/trend-story-remix.prompt.js";
import {
  VIRAL_TREND_SYNTHESIS_PROMPT_VERSION,
  ViralTrendSynthesisResultSchema,
  buildViralTrendSynthesisPrompt,
} from "../prompts/viral-trend-synthesis.prompt.js";

function extractJsonObject(rawText: string): unknown {
  const withoutThink = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim();
  const withoutFence = withoutThink
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(withoutFence);
  } catch {
    const firstBrace = withoutFence.indexOf("{");
    const lastBrace = withoutFence.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(withoutFence.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Model response did not contain a valid JSON object");
  }
}

@Injectable()
export class OpenAiLlmProvider implements LlmProvider {
  readonly name = "openai" as const;

  constructor(
    @Optional() private readonly credentials?: AiCredentialsService,
  ) {}

  private getApiKey(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    if (routed?.provider === "openai" && routed.apiKey) return routed.apiKey;
    const byok = this.credentials?.getCachedCredential("LLM", "openai");
    if (byok?.apiKey) return byok.apiKey;
    return (
      process.env.OPENAI_API_KEY ??
      process.env.FITAI_API_KEY ??
      ""
    ).trim();
  }

  getModel(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    if (routed?.provider === "openai" && routed.modelOverride) {
      return routed.modelOverride;
    }
    const byok = this.credentials?.getCachedCredential("LLM", "openai");
    if (byok?.model) return byok.model;
    return (process.env.OPENAI_MODEL ?? "gpt-4o-mini").trim();
  }

  getBaseUrl(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    if (routed?.provider === "openai" && routed.baseUrl) {
      return routed.baseUrl.replace(/\/$/, "");
    }
    const byok = this.credentials?.getCachedCredential("LLM", "openai");
    if (byok?.baseUrl) return byok.baseUrl.replace(/\/$/, "");
    return (
      process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"
    )
      .trim()
      .replace(/\/$/, "");
  }

  isConfigured(): boolean {
    return this.getApiKey().length > 0;
  }

  private async sendChatCompletion(
    baseUrl: string,
    apiKey: string,
    body: Record<string, unknown>,
  ): Promise<Response> {
    return fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000),
    });
  }

  private async callOpenAi(
    systemInstruction: string,
    userPrompt: string,
    temperature = 0.4,
  ): Promise<{
    rawText: string;
    model: string;
    inputTokens?: number;
    outputTokens?: number;
    latencyMs: number;
  }> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY / FITAI_API_KEY is not configured");
    }

    const model = this.getModel();
    const startedAt = Date.now();
    const baseUrl = this.getBaseUrl();

    const baseBody: Record<string, unknown> = {
      model,
      temperature,
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: userPrompt },
      ],
    };

    let response = await this.sendChatCompletion(baseUrl, apiKey, {
      ...baseBody,
      response_format: { type: "json_object" },
    });

    if (response.status === 400) {
      const errText = await response.text().catch(() => "");
      if (/response_format|json_object/i.test(errText)) {
        response = await this.sendChatCompletion(baseUrl, apiKey, baseBody);
      } else {
        throw new Error(
          `OpenAI-compatible API error (400): ${errText || response.statusText}`,
        );
      }
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "");
      throw new Error(
        `OpenAI-compatible API error (${response.status}): ${errorBody || response.statusText}`,
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{
        message?: { content?: string };
      }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
      };
    };

    const rawText = payload.choices?.[0]?.message?.content ?? "";
    if (!rawText) {
      throw new Error("OpenAI API returned empty content");
    }

    return {
      rawText,
      model,
      inputTokens: payload.usage?.prompt_tokens,
      outputTokens: payload.usage?.completion_tokens,
      latencyMs: Date.now() - startedAt,
    };
  }

  async adaptStory(
    input: StoryAdaptationPromptInput,
  ): Promise<LlmAdaptationOutput> {
    const { systemInstruction, userPrompt } = buildStoryAdaptationPrompt(input);
    const res = await this.callOpenAi(systemInstruction, userPrompt, 0.4);
    const parsedJson = extractJsonObject(res.rawText);
    const validated = StoryAdaptationResultSchema.parse(parsedJson);

    return {
      result: validated,
      telemetry: {
        provider: this.name,
        model: res.model,
        promptVersion: STORY_ADAPTATION_PROMPT_VERSION,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs: res.latencyMs,
      },
    };
  }

  async generateStoryboard(
    input: StoryboardPromptInput,
  ): Promise<LlmStoryboardOutput> {
    const { systemInstruction, userPrompt } = buildStoryboardPrompt(input);
    const res = await this.callOpenAi(systemInstruction, userPrompt, 0.5);
    const parsedJson = extractJsonObject(res.rawText);
    const validated = StoryboardResultSchema.parse(parsedJson);

    return {
      result: validated,
      telemetry: {
        provider: this.name,
        model: res.model,
        promptVersion: STORYBOARD_PROMPT_VERSION,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs: res.latencyMs,
      },
    };
  }

  async scoreStory(input: StoryScoringPromptInput): Promise<LlmScoringOutput> {
    const { systemInstruction, userPrompt } = buildStoryScoringPrompt(input);
    const res = await this.callOpenAi(systemInstruction, userPrompt, 0.2);
    const parsedJson = extractJsonObject(res.rawText);
    const validated = StoryScoreResultSchema.parse(parsedJson);

    return {
      result: validated,
      telemetry: {
        provider: this.name,
        model: res.model,
        promptVersion: STORY_SCORING_PROMPT_VERSION,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs: res.latencyMs,
      },
    };
  }

  async localizeStory(
    input: StoryLocalizationPromptInput,
  ): Promise<LlmLocalizationOutput> {
    const { systemInstruction, userPrompt } =
      buildStoryLocalizationPrompt(input);
    const res = await this.callOpenAi(systemInstruction, userPrompt, 0.45);
    const parsedJson = extractJsonObject(res.rawText);
    const validated = StoryLocalizationResultSchema.parse(parsedJson);

    return {
      result: validated,
      telemetry: {
        provider: this.name,
        model: res.model,
        promptVersion: STORY_LOCALIZATION_PROMPT_VERSION,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs: res.latencyMs,
      },
    };
  }

  async generateStoryFromSeed(
    input: StorySeedPromptInput,
  ): Promise<LlmSeedGenerationOutput> {
    const { systemInstruction, userPrompt } = buildStorySeedPrompt(input);
    const res = await this.callOpenAi(systemInstruction, userPrompt, 0.75);
    const parsedJson = extractJsonObject(res.rawText);
    const validated = StorySeedGenerationResultSchema.parse(parsedJson);

    return {
      result: validated,
      telemetry: {
        provider: this.name,
        model: res.model,
        promptVersion: STORY_SEED_PROMPT_VERSION,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs: res.latencyMs,
      },
    };
  }

  async synthesizeViralTrends(
    input: ViralTrendSynthesisPromptInput,
  ): Promise<LlmViralTrendSynthesisOutput> {
    const { systemInstruction, userPrompt } =
      buildViralTrendSynthesisPrompt(input);
    const res = await this.callOpenAi(systemInstruction, userPrompt, 0.5);
    const parsedJson = extractJsonObject(res.rawText);
    const validated = ViralTrendSynthesisResultSchema.parse(parsedJson);

    return {
      result: validated,
      telemetry: {
        provider: this.name,
        model: res.model,
        promptVersion: VIRAL_TREND_SYNTHESIS_PROMPT_VERSION,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs: res.latencyMs,
      },
    };
  }

  async remixTrendIntoStory(
    input: TrendStoryRemixPromptInput,
  ): Promise<LlmTrendStoryRemixOutput> {
    const { systemInstruction, userPrompt } = buildTrendStoryRemixPrompt(input);
    const res = await this.callOpenAi(systemInstruction, userPrompt, 0.75);
    const parsedJson = extractJsonObject(res.rawText);
    const validated = TrendStoryRemixResultSchema.parse(parsedJson);

    return {
      result: validated,
      telemetry: {
        provider: this.name,
        model: res.model,
        promptVersion: TREND_STORY_REMIX_PROMPT_VERSION,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs: res.latencyMs,
      },
    };
  }
}
