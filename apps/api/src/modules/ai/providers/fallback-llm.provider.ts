import { Injectable } from "@nestjs/common";
import {
  StoryAdaptationResultSchema,
  StoryScoreResultSchema,
  StoryboardResultSchema,
} from "../../../schemas/index.js";
import type {
  LlmAdaptationOutput,
  LlmProvider,
  LlmScoringOutput,
  LlmStoryboardOutput,
  StoryAdaptationPromptInput,
  StoryScoringPromptInput,
  StoryboardPromptInput,
} from "../llm-provider.interface.js";
import { STORY_ADAPTATION_PROMPT_VERSION } from "../prompts/story-adaptation.prompt.js";
import { STORY_SCORING_PROMPT_VERSION } from "../prompts/story-scoring.prompt.js";
import { STORYBOARD_PROMPT_VERSION } from "../prompts/storyboard.prompt.js";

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

  async generateStoryboard(
    input: StoryboardPromptInput,
  ): Promise<LlmStoryboardOutput> {
    const startedAt = Date.now();
    const sentences = input.originalText
      .split(/(?<=[.!?。\n])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const primaryChar = input.characters[0]?.name ?? "Nhân vật chính";
    const angles = [
      "WIDE_SHOT",
      "MEDIUM_SHOT",
      "CLOSE_UP",
      "OVER_SHOULDER",
      "MEDIUM_SHOT",
    ];

    const panels = Array.from({ length: input.targetPanelCount }, (_, idx) => {
      const panelNumber = idx + 1;
      const sentence =
        sentences[idx % Math.max(sentences.length, 1)] ?? input.title;
      const isFirst = panelNumber === 1;
      const isLast = panelNumber === input.targetPanelCount;

      return {
        panelNumber,
        sceneDescription: isFirst
          ? `Khung mở đầu giới thiệu bối cảnh câu chuyện "${input.title}", nét vẽ tay tối giản trên nền trắng.`
          : isLast
            ? `Khung kết thúc thể hiện kết quả câu chuyện: ${input.ending ?? sentence}`
            : `Khung ${panelNumber}: Diễn biến tình huống "${sentence.slice(0, 120)}"`,
        actionDescription: isFirst
          ? `${primaryChar} xuất hiện trong tư thế tự nhiên`
          : isLast
            ? `${primaryChar} thực hiện hành động chốt lại câu chuyện`
            : `${primaryChar} phản ứng trước tình huống`,
        expressionDescription: isLast ? "bất ngờ hoặc mỉm cười nhẹ" : "tập trung, biểu cảm đời thường",
        cameraAngle: angles[idx % angles.length],
        background: isFirst
          ? "Bối cảnh đời thường đơn giản, ít chi tiết"
          : "Nền tối giản tập trung vào biểu cảm nhân vật",
        narration: isFirst
          ? (input.openingHook ?? sentence).slice(0, 180)
          : isLast
            ? (input.ending ?? sentence).slice(0, 180)
            : null,
        dialogue:
          panelNumber % 2 === 0 || isLast
            ? [
                {
                  speaker: primaryChar,
                  text: sentence.slice(0, 110),
                  position: "top-right" as const,
                },
              ]
            : [],
        characters: input.characters.slice(0, 2).map((c) => ({
          characterId: c.id,
          characterName: c.name,
          action: "Tham gia cảnh quay",
          expression: isLast ? "nhẹ nhõm" : "tự nhiên",
        })),
      };
    });

    const result = StoryboardResultSchema.parse({
      layoutType: "VERTICAL",
      panels,
    });

    return {
      result,
      telemetry: {
        provider: this.name,
        model: "deterministic-storyboard-v1",
        promptVersion: STORYBOARD_PROMPT_VERSION,
        inputTokens: Math.ceil(input.originalText.length / 4),
        outputTokens: panels.length * 80,
        latencyMs: Date.now() - startedAt,
      },
    };
  }

  async scoreStory(input: StoryScoringPromptInput): Promise<LlmScoringOutput> {
    const startedAt = Date.now();
    const text = `${input.title} ${input.originalText}`.toLowerCase();
    const hasDialogueOrAction =
      text.includes('"') ||
      text.includes("nói") ||
      text.includes("hỏi") ||
      text.includes("cười") ||
      text.includes("khóc") ||
      text.length > 120;

    const hookScore = input.title.length >= 12 ? 78 : 65;
    const visualScore = hasDialogueOrAction ? 82 : 68;
    const emotionScore =
      text.includes("mẹ") ||
      text.includes("bố") ||
      text.includes("cười") ||
      text.includes("bất ngờ") ||
      text.includes("thương")
        ? 85
        : 72;
    const overallScore = Math.round(
      (hookScore + visualScore + emotionScore) / 3,
    );

    const result = StoryScoreResultSchema.parse({
      overallScore,
      hookScore,
      visualScore,
      emotionScore,
      safetyPassed: true,
      tags: ["đời thường", "social-comic"],
      reasoning: hasDialogueOrAction
        ? "Câu chuyện có tình huống và hành động rõ ràng, phù hợp chuyển thể thành comic nhiều khung."
        : "Nội dung ngắn gọn, có thể mở rộng thêm lời thoại khi chuyển thể.",
      recommendedTone: "slice-of-life",
    });

    return {
      result,
      telemetry: {
        provider: this.name,
        model: "deterministic-scorer-v1",
        promptVersion: STORY_SCORING_PROMPT_VERSION,
        inputTokens: Math.ceil(input.originalText.length / 4),
        outputTokens: 120,
        latencyMs: Date.now() - startedAt,
      },
    };
  }
}
