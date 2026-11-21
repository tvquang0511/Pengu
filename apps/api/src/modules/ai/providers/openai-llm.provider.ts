import { Injectable } from "@nestjs/common";
import { StoryAdaptationResultSchema } from "@storycanvas/contracts";
import type {
  LlmAdaptationOutput,
  LlmProvider,
  StoryAdaptationPromptInput,
} from "../llm-provider.interface.js";
import {
  STORY_ADAPTATION_PROMPT_VERSION,
  buildStoryAdaptationPrompt,
} from "../prompts/story-adaptation.prompt.js";

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(withoutFence);
}

@Injectable()
export class OpenAiLlmProvider implements LlmProvider {
  readonly name = "openai" as const;

  private getApiKey(): string {
    return (process.env.OPENAI_API_KEY ?? "").trim();
  }

  private getModel(): string {
    return (process.env.OPENAI_MODEL ?? "gpt-4o-mini").trim();
  }

  isConfigured(): boolean {
    return this.getApiKey().length > 0;
  }

  async adaptStory(
    input: StoryAdaptationPromptInput,
  ): Promise<LlmAdaptationOutput> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not configured");
    }

    const model = this.getModel();
    const { systemInstruction, userPrompt } = buildStoryAdaptationPrompt(input);
    const startedAt = Date.now();

    const baseUrl = (
      process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"
    ).replace(/\/$/, "");

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemInstruction },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "");
      throw new Error(
        `OpenAI API error (${response.status}): ${errorBody || response.statusText}`,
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

    const parsedJson = extractJsonObject(rawText);
    const validated = StoryAdaptationResultSchema.parse(parsedJson);

    return {
      result: validated,
      telemetry: {
        provider: this.name,
        model,
        promptVersion: STORY_ADAPTATION_PROMPT_VERSION,
        inputTokens: payload.usage?.prompt_tokens,
        outputTokens: payload.usage?.completion_tokens,
        latencyMs: Date.now() - startedAt,
      },
    };
  }
}
