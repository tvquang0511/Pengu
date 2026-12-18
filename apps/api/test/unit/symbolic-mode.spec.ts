import { describe, expect, it } from "vitest";
import { buildStoryboardPrompt } from "../../src/modules/ai/prompts/storyboard.prompt.js";
import { PromptBuilderService } from "../../src/modules/images/prompt-builder.service.js";
import { buildPanelOverlaySvg } from "../../src/modules/renderer/sketchy-svg.builder.js";
import { resolveStyleFromArtStyle } from "../../src/modules/renderer/style-resolver.util.js";

describe("SYMBOLIC_ABSTRACT (Minimalist Symbolic Doodle) mode", () => {
  it("builds a SYMBOLIC_ABSTRACT storyboard prompt with layout options, single-accent rule, and empty characters", () => {
    const { systemInstruction, userPrompt } = buildStoryboardPrompt({
      title: "Mùa đông năm đó",
      originalText:
        "Mùa đông năm đó, ông nội giao cho tôi một nhiệm vụ tàn nhẫn. Tôi không nỡ, nên giữ lại một tia ấm nhỏ trong lòng.",
      targetPanelCount: 6,
      characters: [],
      visualMode: "SYMBOLIC_ABSTRACT",
      accentColorName: "crimson red marker",
      artStyleName: "Doodle Tối Giản · 1 Màu Điểm Nhấn",
    });

    expect(systemInstruction).toContain("SYMBOLIC_ABSTRACT");
    expect(systemInstruction).toContain("TEXT_TOP");
    expect(systemInstruction).toContain("TEXT_CENTER");
    expect(systemInstruction).toContain("TEXT_BOTTOM");
    expect(systemInstruction).toContain("crimson red marker");
    expect(systemInstruction).toContain('"characters": []');
    expect(userPrompt).toContain("SYMBOLIC_ABSTRACT");
  });

  it("builds a SYMBOLIC_ABSTRACT panel image prompt without locked character clothing and with pure white negative space", () => {
    const promptBuilder = new PromptBuilderService();
    const { prompt } = promptBuilder.buildPanelPrompt({
      artStyle: {
        basePrompt:
          "Minimalist hand-drawn black ink doodle illustration on pure solid white background, single crimson red accent",
        visualRules: {
          visualMode: "SYMBOLIC_ABSTRACT",
          borderStyle: "none",
          boxStyle: "none",
          preserveWhitespace: true,
        },
      },
      panel: {
        panelNumber: 2,
        sceneDescription:
          "A tiny cardboard box sitting alone in falling snow dashes",
        actionDescription: "Minimalist black ink strokes only",
        cameraAngle: "TEXT_CENTER",
      },
      characters: [
        {
          name: "Minh",
          appearance: { hairStyle: "short black hair" },
          clothing: { top: "blue denim jacket" },
        },
      ],
    });

    expect(prompt).toContain("pure white canvas");
    expect(prompt).toContain("NO panel borders, NO frames");
    expect(prompt).not.toContain("blue denim jacket");
    expect(prompt).not.toContain("short black hair");
  });

  it("resolves SYMBOLIC_ABSTRACT style rules and renders borderless handwritten SVG at distinct TEXT_TOP < TEXT_CENTER < TEXT_BOTTOM Y positions", () => {
    const style = resolveStyleFromArtStyle({
      visualRules: {
        visualMode: "SYMBOLIC_ABSTRACT",
        borderStyle: "none",
        boxStyle: "none",
        fontFamily: "'Patrick Hand', sans-serif",
        fontSize: 44,
        preserveWhitespace: true,
        accentColorName: "crimson red marker",
      },
    });

    expect(style.visualMode).toBe("SYMBOLIC_ABSTRACT");
    expect(style.borderStyle).toBe("none");
    expect(style.boxStyle).toBe("none");
    expect(style.preserveWhitespace).toBe(true);
    expect(style.accentColorName).toBe("crimson red marker");

    const narration =
      "Mùa đông năm đó, ông nội giao cho tôi một nhiệm vụ tàn nhẫn.";

    const svgTop = buildPanelOverlaySvg({
      slotWidth: 1080,
      slotHeight: 1350,
      panelNumber: 1,
      narration,
      dialogue: [],
      style,
      isSingleSlide: true,
      placementOverride: "TEXT_TOP",
    }).toString("utf8");

    const svgCenter = buildPanelOverlaySvg({
      slotWidth: 1080,
      slotHeight: 1350,
      panelNumber: 2,
      narration,
      dialogue: [],
      style,
      isSingleSlide: true,
      placementOverride: "TEXT_CENTER",
    }).toString("utf8");

    const svgBottom = buildPanelOverlaySvg({
      slotWidth: 1080,
      slotHeight: 1350,
      panelNumber: 3,
      narration,
      dialogue: [],
      style,
      isSingleSlide: true,
      placementOverride: "TEXT_BOTTOM",
    }).toString("utf8");

    for (const svg of [svgTop, svgCenter, svgBottom]) {
      expect(svg).not.toContain("<rect");
      expect(svg).not.toContain("<path");
      expect(svg).toContain("<text");
      expect(svg).toContain("Patrick Hand");
    }

    const extractFirstY = (svg: string): number => {
      const match = svg.match(/<text[^>]*\sy="([\d.]+)"/);
      expect(match).not.toBeNull();
      return Number(match![1]);
    };

    const yTop = extractFirstY(svgTop);
    const yCenter = extractFirstY(svgCenter);
    const yBottom = extractFirstY(svgBottom);

    expect(yTop).toBeLessThan(yCenter);
    expect(yCenter).toBeLessThan(yBottom);
  });
});
