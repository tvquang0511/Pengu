import { describe, expect, it } from "vitest";
import { buildStoryAdaptationPrompt } from "../../src/modules/ai/prompts/story-adaptation.prompt.js";
import { buildStoryboardPrompt } from "../../src/modules/ai/prompts/storyboard.prompt.js";
import { buildStoryScoringPrompt } from "../../src/modules/ai/prompts/story-scoring.prompt.js";
import {
  ALL_STORY_DIRECTION_IDS,
  computeHeuristicDirectionRecommendations,
  getStoryDirection,
  listStoryDirections,
} from "../../src/modules/comics/directions/index.js";
import { PromptBuilderService } from "../../src/modules/images/prompt-builder.service.js";
import { resolveStyleFromArtStyle } from "../../src/modules/renderer/style-resolver.util.js";

describe("Multi-Direction Storytelling Architecture & Advisory Recommendations", () => {
  it("registers all 6 Story Directions with valid metadata, slot options, and prompt builders", () => {
    const all = listStoryDirections();
    expect(all.map((d) => d.id)).toEqual(ALL_STORY_DIRECTION_IDS);
    expect(all).toHaveLength(6);

    for (const id of ALL_STORY_DIRECTION_IDS) {
      const def = getStoryDirection(id);
      expect(def.slotOptions.length).toBeGreaterThanOrEqual(3);
      expect(
        def.slotOptions.some((o) => o.value === def.defaultSlotValue),
      ).toBe(true);
      expect(def.buildAdaptationInstruction().length).toBeGreaterThan(20);
      expect(
        def.buildStoryboardSystemPrompt({
          targetPanelCount: 8,
          language: "vi",
          accentColorName: "crimson red marker",
        }).length,
      ).toBeGreaterThan(50);
    }
  });

  it("produces advisory direction recommendations with fitScore (0-100) for different story types", () => {
    const unsentLetterRecs = computeHeuristicDirectionRecommendations({
      title: "Tin nhắn lúc 2 giờ sáng tôi chưa từng gửi em",
      originalText:
        "Tôi viết dòng tin nhắn này lúc 3 giờ sáng rồi lại xóa đi. Chiếc điện thoại vẫn hiện cuộc gọi nhỡ từ đêm chia tay.",
      sourceName: "Reddit - r/unsentletters",
    });
    expect(unsentLetterRecs).toHaveLength(2);
    expect(unsentLetterRecs[0].direction).toBe("TEXT_MESSAGE_DIARY");
    expect(unsentLetterRecs[0].fitScore).toBeGreaterThanOrEqual(70);
    expect(unsentLetterRecs[0].fitScore).toBeLessThanOrEqual(100);

    const healingListRecs = computeHeuristicDirectionRecommendations({
      title: "5 điều tôi học được sau khi buông bỏ một mối tình",
      originalText:
        "Sau biến cố, có những dấu hiệu cho thấy bạn đang trưởng thành và học cách chữa lành trong im lặng.",
    });
    expect(healingListRecs[0].direction).toBe("LISTICLE_HEALING");

    const dialogueComicRecs = computeHeuristicDirectionRecommendations({
      title: "Cuộc cãi vã trong bữa cơm tối",
      originalText:
        'Anh ấy nhìn tôi hỏi: "Em có hối hận không?" Tôi đáp: "Em chỉ tiếc cho những năm tháng qua." Mẹ tôi ngồi im lặng rồi khẽ đặt đôi đũa xuống bàn. Bạn gái cũ của anh ấy cũng từng đứng ở chính căn phòng này, và gia đình hai bên đã tranh cãi gay gắt suốt cả buổi tối hôm đó mà không ai chịu nhường ai một lời nào. '.repeat(
          3,
        ),
    });
    expect(dialogueComicRecs[0].direction).toBe("CHARACTER_COMIC");
  });

  it("includes directionRecommendations schema in Story Scoring prompt and adapts prompt per chosen Direction", () => {
    const scoring = buildStoryScoringPrompt({
      title: "Chiếc ghế đá mùa đông",
      originalText: "Mỗi năm qua đi chiếc ghế đá vẫn nằm đó dưới cơn mưa.",
    });
    expect(scoring.systemInstruction).toContain("directionRecommendations");
    expect(scoring.systemInstruction).toContain("POV_FIRST_PERSON");
    expect(scoring.systemInstruction).toContain("SINGLE_OBJECT_TIMELINE");

    const povAdapt = buildStoryAdaptationPrompt({
      title: "Chiều mưa trên xe buýt",
      originalText: "Tôi ngồi nhìn qua cửa kính xe buýt mờ hơi nước.",
      direction: "POV_FIRST_PERSON",
    });
    expect(povAdapt.systemInstruction).toContain("POV_FIRST_PERSON");
    expect(povAdapt.userPrompt).toContain("POV_FIRST_PERSON");

    const timelineStoryboard = buildStoryboardPrompt({
      title: "Hai đôi giày trước hiên",
      originalText: "Ngày xưa trước cửa luôn có hai đôi giày, nay chỉ còn một.",
      targetPanelCount: 6,
      direction: "SINGLE_OBJECT_TIMELINE",
      characters: [],
    });
    expect(timelineStoryboard.systemInstruction).toContain(
      "SINGLE_OBJECT_TIMELINE",
    );
  });

  it("decouples Story Direction from ArtStyle in PromptBuilderService and resolveStyleFromArtStyle", () => {
    const promptBuilder = new PromptBuilderService();

    // Same ArtStyle (warm watercolor) paired with POV_FIRST_PERSON -> never shows narrator face, omits character outfit locking
    const povOut = promptBuilder.buildPanelPrompt({
      direction: "POV_FIRST_PERSON",
      artStyle: {
        basePrompt: "Soft warm pastel watercolor illustration",
        visualRules: {
          supportedDirections: ["CHARACTER_COMIC", "POV_FIRST_PERSON"],
          borderStyle: "clean-solid",
        },
      },
      panel: {
        panelNumber: 3,
        sceneDescription: "Hands holding a crumpled train ticket in the rain",
        cameraAngle: "POV_HANDS",
      },
      characters: [
        {
          name: "Nam",
          appearance: { hairStyle: "curly brown hair" },
          clothing: { top: "yellow raincoat" },
        },
      ],
    });
    expect(povOut.prompt).toContain("Soft warm pastel watercolor illustration");
    expect(povOut.prompt).toContain("First-person POV");
    expect(povOut.prompt).toContain("NEVER show the narrator's own face");
    expect(povOut.prompt).not.toContain("yellow raincoat");

    // Style resolver merges direction defaults cleanly for SINGLE_OBJECT_TIMELINE
    const resolved = resolveStyleFromArtStyle(
      {
        colorPalette: { canvasBg: "#FAF7F2" },
        visualRules: {
          supportedDirections: ["SINGLE_OBJECT_TIMELINE", "SYMBOLIC_ABSTRACT"],
        },
      },
      "SINGLE_OBJECT_TIMELINE",
    );
    expect(resolved.direction).toBe("SINGLE_OBJECT_TIMELINE");
    expect(resolved.preserveWhitespace).toBe(true);
    expect(resolved.boxStyle).toBe("none");
    expect(resolved.borderStyle).toBe("none");
  });
});
