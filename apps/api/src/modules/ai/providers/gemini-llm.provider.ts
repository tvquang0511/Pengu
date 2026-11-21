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
export class GeminiLlmProvider implements LlmProvider {
  readonly name = "gemini" as const;

  private getApiKey(): string {
    return (process.env.GEMINI_API_KEY ?? "").trim();
  }

  private getModel(): string {
    return (process.env.GEMINI_MODEL ?? "gemini-2.5-flash").trim();
  }

  isConfigured(): boolean {
    return this.getApiKey().length > 0;
  }

  async adaptStory(
    input: StoryAdaptationPromptInput,
  ): Promise<LlmAdaptationOutput> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not configured");
    }

    const model = this.getModel();
    const { systemInstruction, userPrompt } = buildStoryAdaptationPrompt(input);
    const startedAt = Date.now();

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "");
      throw new Error(
        `Gemini API error (${response.status}): ${errorBody || response.statusText}`,
      );
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
      };
    };

    const rawText =
      payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    if (!rawText) {
      throw new Error("Gemini API returned empty content");
    }

    const parsedJson = extractJsonObject(rawText);
    const validated = StoryAdaptationResultSchema.parse(parsedJson);

    return {
      result: validated,
      telemetry: {
        provider: this.name,
        model,
        promptVersion: STORY_ADAPTATION_PROMPT_VERSION,
        inputTokens: payload.usageMetadata?.promptTokenCount,
        outputTokens: payload.usageMetadata?.candidatesTokenCount,
        latencyMs: Date.now() - startedAt,
      },
    };
  }
}
