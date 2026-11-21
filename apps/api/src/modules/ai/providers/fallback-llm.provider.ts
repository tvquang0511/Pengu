import { Injectable } from "@nestjs/common";
import { StoryAdaptationResultSchema } from "@storycanvas/contracts";
import type {
  LlmAdaptationOutput,
  LlmProvider,
  StoryAdaptationPromptInput,
} from "../llm-provider.interface.js";
import { STORY_ADAPTATION_PROMPT_VERSION } from "../prompts/story-adaptation.prompt.js";

@Injectable()
export class FallbackLlmProvider implements LlmProvider {
  readonly name = "fallback" as const;

  isConfigured(): boolean {
    return true;
  }

  async adaptStory(
    input: StoryAdaptationPromptInput,
  ): Promise<LlmAdaptationOutput> {
    const startedAt = Date.now();
    const sentences = input.originalText
      .split(/(?<=[.!?。\n])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const firstSentence = sentences[0] ?? input.title;
    const middleSentence =
      sentences.length > 2
        ? sentences[Math.floor(sentences.length / 2)]
        : sentences[1] ?? firstSentence;
    const lastSentence =
      sentences[sentences.length - 1] ?? "Kết thúc bất ngờ từ câu chuyện đời thường.";

    const targetPanelCount = input.targetPanelCount ?? 12;

    const result = StoryAdaptationResultSchema.parse({
      summary:
        sentences.slice(0, 3).join(" ") ||
        `Câu chuyện "${input.title}" xoay quanh tình huống đời thường gần gũi.`,
      openingHook: `Bạn đã từng gặp tình huống này chưa? ${firstSentence}`,
      coreConflict: middleSentence,
      ending: lastSentence,
      tone: input.tone ?? "slice-of-life",
      recommendedPanelCount: targetPanelCount,
      emotionalBeats: [
        {
          beatOrder: 1,
          stage: "HOOK",
          summary: `Mở đầu câu chuyện: ${firstSentence}`,
        },
        {
          beatOrder: 2,
          stage: "SETUP",
          summary: "Thiết lập bối cảnh và tâm trạng nhân vật chính",
        },
        {
          beatOrder: 3,
          stage: "ESCALATION",
          summary: `Tình huống cao trào / nút thắt: ${middleSentence}`,
        },
        {
          beatOrder: 4,
          stage: "PUNCHLINE",
          summary: `Cái kết: ${lastSentence}`,
        },
      ],
      characters: [
        {
          name: "Nhân vật chính",
          description: "Người kể chuyện hoặc nhân vật trung tâm trong tình huống",
          appearance: {
            gender: "unspecified",
            ageGroup: "young adult",
            hairStyle: "simple messy black hair",
            distinctiveFeatures: "minimalist dot eyes, expressive stick-figure proportions",
          },
          clothing: {
            top: "simple pastel blue shirt",
            bottom: "simple dark trousers",
            accessories: "none",
            colors: "pastel blue & charcoal",
          },
          personality: {
            traits: ["đời thường", "dễ đồng cảm"],
            defaultExpression: "curious",
          },
        },
      ],
    });

    return {
      result,
      telemetry: {
        provider: this.name,
        model: "deterministic-vi-analyzer-v1",
        promptVersion: STORY_ADAPTATION_PROMPT_VERSION,
        inputTokens: Math.ceil(input.originalText.length / 4),
        outputTokens: 280,
        latencyMs: Date.now() - startedAt,
      },
    };
  }
}
