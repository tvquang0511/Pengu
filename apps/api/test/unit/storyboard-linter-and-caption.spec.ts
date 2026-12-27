import { describe, expect, it } from "vitest";
import { buildFallbackSmartCaption } from "../../src/modules/ai/prompts/social-caption.prompt.js";
import { runDeterministicStoryboardRules } from "../../src/modules/comics/linter/storyboard-rules.util.js";

describe("Storyboard Linter & Smart Caption Generator", () => {
  it("flags long narration, invalid direction slots, monotonous shots, and missing visuals", () => {
    const report = runDeterministicStoryboardRules({
      direction: "SYMBOLIC_ABSTRACT",
      panels: [
        {
          panelNumber: 1,
          narration: "A".repeat(145),
          cameraAngle: "TEXT_TOP",
          sceneDescription: "Minimalist black ink figure standing in snow",
        },
        {
          panelNumber: 2,
          narration: "Dòng thứ hai ngắn gọn.",
          cameraAngle: "TEXT_TOP",
          sceneDescription: "",
          imagePrompt: "",
        },
        {
          panelNumber: 3,
          narration: "Dòng thứ ba ngắn gọn.",
          cameraAngle: "TEXT_TOP",
          sceneDescription: "Red scarf fluttering in wind on white background",
        },
        {
          panelNumber: 4,
          narration: "",
          cameraAngle: "WIDE_SHOT", // invalid for SYMBOLIC_ABSTRACT
          sceneDescription: "Empty paper box on snow with faint footsteps",
        },
      ],
    });

    expect(report.passed).toBe(false);
    const codes = report.issues.map((i) => i.code);
    expect(codes).toContain("NARRATION_TOO_LONG");
    expect(codes).toContain("MISSING_VISUAL_DESCRIPTION");
    expect(codes).toContain("MONOTONOUS_SHOT_SEQUENCE");
    expect(codes).toContain("INVALID_SLOT_VALUE");
    expect(codes).toContain("WEAK_CLOSING_PUNCH");
  });

  it("passes a clean, well-paced SYMBOLIC_ABSTRACT storyboard", () => {
    const report = runDeterministicStoryboardRules({
      direction: "SYMBOLIC_ABSTRACT",
      panels: [
        {
          panelNumber: 1,
          narration: "Mùa đông năm đó, tôi học được cách im lặng.",
          cameraAngle: "TEXT_TOP",
          sceneDescription: "Minimalist black ink figure wearing a red scarf",
        },
        {
          panelNumber: 2,
          narration: "Chiếc hộp nhỏ đặt giữa tuyết trắng.",
          cameraAngle: "TEXT_CENTER",
          sceneDescription: "Simple hand-drawn cardboard box in falling snow",
        },
        {
          panelNumber: 3,
          narration: "Tôi đã đi qua mà không ngoái lại.",
          cameraAngle: "TEXT_BOTTOM",
          sceneDescription: "Small dark footsteps leading away into white space",
        },
        {
          panelNumber: 4,
          narration: "Nhưng chiếc khăn đỏ vẫn ấm đến tận hôm nay.",
          cameraAngle: "TEXT_TOP",
          sceneDescription: "Single red scarf resting gently on a chair",
        },
      ],
    });

    expect(report.passed).toBe(true);
    expect(report.errorCount).toBe(0);
    expect(report.overallScore).toBeGreaterThanOrEqual(90);
  });

  it("generates platform-tailored fallback captions respecting BrandKit hashtags & watermark", () => {
    const fb = buildFallbackSmartCaption({
      platform: "FACEBOOK",
      comicTitle: "Chiếc khăn đỏ mùa đông",
      direction: "SYMBOLIC_ABSTRACT",
      panelLines: ["Khung 1: Mùa đông năm đó..."],
      hashtagBank: ["#pengu", "#chualanh"],
      watermarkText: "@pengu.truyentranh",
    });
    const ig = buildFallbackSmartCaption({
      platform: "INSTAGRAM",
      comicTitle: "Chiếc khăn đỏ mùa đông",
      direction: "SYMBOLIC_ABSTRACT",
      panelLines: ["Khung 1: Mùa đông năm đó..."],
      hashtagBank: ["#pengu", "#chualanh"],
    });

    expect(fb.hashtags.length).toBeLessThanOrEqual(5);
    expect(fb.fullCaption).toContain("@pengu.truyentranh");
    expect(fb.fullCaption).toContain("#pengu");
    expect(ig.hashtags.length).toBeGreaterThan(fb.hashtags.length);
  });
});
