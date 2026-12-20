import { Injectable } from "@nestjs/common";
import {
  StoryAdaptationResultSchema,
  StoryScoreResultSchema,
  StoryboardResultSchema,
} from "../../../schemas/index.js";
import {
  computeHeuristicDirectionRecommendations,
  getStoryDirection,
} from "../../comics/directions/index.js";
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
import { STORY_ADAPTATION_PROMPT_VERSION } from "../prompts/story-adaptation.prompt.js";
import {
  STORY_LOCALIZATION_PROMPT_VERSION,
  StoryLocalizationResultSchema,
} from "../prompts/story-localization.prompt.js";
import { STORY_SCORING_PROMPT_VERSION } from "../prompts/story-scoring.prompt.js";
import {
  STORY_SEED_PROMPT_VERSION,
  StorySeedGenerationResultSchema,
} from "../prompts/story-seed.prompt.js";
import { STORYBOARD_PROMPT_VERSION } from "../prompts/storyboard.prompt.js";
import {
  TREND_STORY_REMIX_PROMPT_VERSION,
  TrendStoryRemixResultSchema,
} from "../prompts/trend-story-remix.prompt.js";
import {
  VIRAL_TREND_SYNTHESIS_PROMPT_VERSION,
  ViralTrendSynthesisResultSchema,
} from "../prompts/viral-trend-synthesis.prompt.js";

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
    const directionDef = getStoryDirection(
      input.direction ?? input.visualMode ?? "CHARACTER_COMIC",
    );
    const isSymbolic = directionDef.panelSlotMode === "TEXT_PLACEMENT";
    const slotValues = directionDef.slotOptions.map((o) => o.value);

    const panels = Array.from({ length: input.targetPanelCount }, (_, idx) => {
      const panelNumber = idx + 1;
      const sentenceIdx =
        sentences.length > 0
          ? Math.min(
              sentences.length - 1,
              Math.floor((idx * sentences.length) / input.targetPanelCount),
            )
          : 0;
      const sentence = sentences[sentenceIdx] ?? input.title;
      const isFirst = panelNumber === 1;
      const isLast = panelNumber === input.targetPanelCount;

      const narrationText = isFirst
        ? (input.openingHook ?? sentence)
        : isLast
          ? (input.ending ?? sentence)
          : sentence;

      const slotAngle = isSymbolic
        ? isLast
          ? "TEXT_BOTTOM"
          : panelNumber === 2
            ? "TEXT_CENTER"
            : "TEXT_TOP"
        : slotValues[idx % slotValues.length];

      return {
        panelNumber,
        sceneDescription: isSymbolic
          ? `Biểu tượng tối giản trên nền trắng tinh #FFFFFF minh họa cho: "${sentence.slice(0, 100)}", nét vẽ tối giản kèm 1 màu điểm nhấn duy nhất.`
          : directionDef.id === "POV_FIRST_PERSON"
            ? `First-person POV shot from the narrator's eyes for: "${sentence.slice(0, 100)}"`
            : isFirst
              ? `Khung mở đầu giới thiệu bối cảnh câu chuyện "${input.title}", nét vẽ tay tối giản trên nền trắng.`
              : isLast
                ? `Khung kết thúc thể hiện kết quả câu chuyện: ${input.ending ?? sentence}`
                : `Khung ${panelNumber}: Diễn biến tình huống "${sentence.slice(0, 120)}"`,
        actionDescription: isSymbolic
          ? `Bố cục ${directionDef.shortLabel}`
          : isFirst
            ? `${primaryChar} xuất hiện trong tư thế tự nhiên`
            : isLast
              ? `${primaryChar} thực hiện hành động chốt lại câu chuyện`
              : `${primaryChar} phản ứng trước tình huống`,
        expressionDescription: isSymbolic
          ? ""
          : isLast
            ? "bất ngờ hoặc mỉm cười nhẹ"
            : "tập trung, biểu cảm đời thường",
        cameraAngle: slotAngle,
        background: isSymbolic
          ? "Pure solid white (#FFFFFF) empty background"
          : isFirst
            ? "Bối cảnh đời thường đơn giản, ít chi tiết"
            : "Nền tối giản tập trung vào cảm xúc khung cảnh",
        narration: narrationText.trim().slice(0, 140),
        dialogue: [],
        characters: directionDef.requiresCharacters
          ? input.characters.slice(0, 2).map((c) => ({
              characterId: c.id,
              characterName: c.name,
              action: "Tham gia cảnh quay",
              expression: isLast ? "nhẹ nhõm" : "tự nhiên",
            }))
          : [],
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
      directionRecommendations: computeHeuristicDirectionRecommendations({
        title: input.title,
        originalText: input.originalText,
        sourceName: input.sourceTitle,
      }),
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

  async localizeStory(
    input: StoryLocalizationPromptInput,
  ): Promise<LlmLocalizationOutput> {
    const startedAt = Date.now();
    const result = StoryLocalizationResultSchema.parse({
      title: input.title.slice(0, 280),
      localizedText: input.originalText.slice(0, 7800),
      culturalNotes:
        "Giữ nguyên văn bản gốc (chưa cấu hình GEMINI_API_KEY / OPENAI_API_KEY để tự Việt hóa).",
    });

    return {
      result,
      telemetry: {
        provider: this.name,
        model: "deterministic-localizer-v1",
        promptVersion: STORY_LOCALIZATION_PROMPT_VERSION,
        inputTokens: Math.ceil(input.originalText.length / 4),
        outputTokens: Math.ceil(result.localizedText.length / 4),
        latencyMs: Date.now() - startedAt,
      },
    };
  }

  async generateStoryFromSeed(
    input: StorySeedPromptInput,
  ): Promise<LlmSeedGenerationOutput> {
    const startedAt = Date.now();
    const title = `Kỷ niệm gắn với ${input.visualAnchor.toLowerCase()}`;
    const storyText = [
      `Tôi vẫn còn giữ ${input.visualAnchor.toLowerCase()} từ ngày hai đứa còn bên nhau. Hồi đó, chúng tôi là ${input.characterPair.toLowerCase()}.`,
      `Mọi chuyện tưởng như cứ bình yên trôi qua cho đến khi biến cố ập tới: ${input.adversity.toLowerCase()}.`,
      `Đêm cuối cùng đứng dưới ánh đèn đường, tôi chỉ kịp nắm chặt ${input.visualAnchor.toLowerCase()} trong tay mà không thốt nên lời. "${input.endingToneLabel}" là tất cả những gì còn ở lại sau ngày hôm ấy.`,
      input.customNote?.trim()
        ? `Ghi chú bổ sung: ${input.customNote.trim()}`
        : `Dù thời gian đã đi qua rất lâu, mỗi lần nhìn thấy ${input.visualAnchor.toLowerCase()}, ký ức về người năm ấy vẫn vẹn nguyên như vừa mới hôm qua.`,
    ].join("\n\n");

    const result = StorySeedGenerationResultSchema.parse({
      title: title.slice(0, 280),
      storyText,
      suggestedHook: `Mỗi lần nhìn thấy ${input.visualAnchor.toLowerCase()}, tôi lại nhớ đến ngày hai đứa lạc mất nhau.`,
    });

    return {
      result,
      telemetry: {
        provider: this.name,
        model: "deterministic-seed-v1",
        promptVersion: STORY_SEED_PROMPT_VERSION,
        inputTokens: 120,
        outputTokens: Math.ceil(storyText.length / 4),
        latencyMs: Date.now() - startedAt,
      },
    };
  }

  async synthesizeViralTrends(
    input: ViralTrendSynthesisPromptInput,
  ): Promise<LlmViralTrendSynthesisOutput> {
    const startedAt = Date.now();
    const topPosts = input.posts.slice(0, Math.min(input.maxTrends ?? 3, 3));
    const trends = topPosts.map((post, idx) => {
      const firstLine =
        post.text.split(/[\n.!?]/)[0]?.trim().slice(0, 120) ||
        `Xu hướng tâm sự nổi bật #${idx + 1}`;
      return {
        topicTitle: firstLine,
        emotionalCore: `Chủ đề đang nhận được ${post.views.toLocaleString("vi-VN")} lượt xem và ${post.shares.toLocaleString("vi-VN")} lượt chia sẻ trên ${input.platform}.`,
        hookTemplates: [
          firstLine.slice(0, 88),
          `Có những điều chỉ đến khi mất đi rồi người ta mới dám nói ra...`,
        ],
        visualMotifs: [
          "Ánh đèn đường đêm mưa",
          "Tin nhắn đã soạn nhưng không gửi",
        ],
        recommendedVisualMode: "CHARACTER_COMIC" as const,
        hashtags:
          post.hashtags.length > 0
            ? post.hashtags.slice(0, 5)
            : ["tamsu", "chuyentinhbuon", "pengu"],
      };
    });

    const result = ViralTrendSynthesisResultSchema.parse({
      trends:
        trends.length > 0
          ? trends
          : [
              {
                topicTitle: `Xu hướng nổi bật từ ${input.sourceName}`,
                emotionalCore:
                  "Tổng hợp từ các bài đăng có lượt tương tác cao gần đây.",
                hookTemplates: ["Có những lời hứa tưởng sẽ đi cùng nhau cả đời..."],
                visualMotifs: ["Chiếc khăn quàng cũ", "Cơn mưa chiều"],
                recommendedVisualMode: "CHARACTER_COMIC",
                hashtags: ["tamsu", "chuyentinhbuon"],
              },
            ],
    });

    return {
      result,
      telemetry: {
        provider: this.name,
        model: "deterministic-trend-analyzer-v1",
        promptVersion: VIRAL_TREND_SYNTHESIS_PROMPT_VERSION,
        inputTokens: 200,
        outputTokens: 220,
        latencyMs: Date.now() - startedAt,
      },
    };
  }

  async remixTrendIntoStory(
    input: TrendStoryRemixPromptInput,
  ): Promise<LlmTrendStoryRemixOutput> {
    const startedAt = Date.now();
    const hook =
      input.hookTemplates[0] ??
      `Tôi từng nghĩ chuyện "${input.topicTitle}" sẽ không bao giờ xảy ra với mình.`;
    const motif = input.visualMotifs[0] ?? "món kỷ vật cũ trong ngăn kéo";
    const storyText = [
      `${hook} Hồi đó hai đứa chẳng có gì ngoài vài lời hứa vu vơ dưới ánh đèn vàng cuối con hẻm nhỏ.`,
      `${input.emotionalCore} Những ngày cuối cùng ở cạnh nhau, tôi vẫn giữ lại ${motif.toLowerCase()} như một cách tự nhủ rằng mọi thứ rồi sẽ ổn.`,
      `Nhưng có những người chỉ đi cùng ta một đoạn đường để dạy ta cách trưởng thành. Đêm hôm ấy, khi tin nhắn cuối cùng hiện chữ "Đã xem", tôi mới thật sự hiểu có những cuộc chia tay chẳng cần tiếng cãi vã nào cả.`,
      input.customNote?.trim()
        ? input.customNote.trim()
        : `Giờ đây mỗi lần đi ngang qua góc phố quen, nhìn thấy ${motif.toLowerCase()}, lòng tôi không còn đau nữa — chỉ còn một khoảng lặng rất khẽ.`,
    ].join("\n\n");

    const result = TrendStoryRemixResultSchema.parse({
      title: input.topicTitle.slice(0, 240),
      storyText,
      suggestedHook: hook.slice(0, 240),
    });

    return {
      result,
      telemetry: {
        provider: this.name,
        model: "deterministic-trend-remix-v1",
        promptVersion: TREND_STORY_REMIX_PROMPT_VERSION,
        inputTokens: 180,
        outputTokens: Math.ceil(storyText.length / 4),
        latencyMs: Date.now() - startedAt,
      },
    };
  }
}
