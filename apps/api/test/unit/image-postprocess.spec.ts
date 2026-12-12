import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { trimOuterCanvasMargin } from "../../src/modules/renderer/image-postprocess.util.js";

describe("trimOuterCanvasMargin", () => {
  it("strips excess top white margin pre-drawn by AI while keeping the framed artwork intact", async () => {
    const artwork = await sharp({
      create: {
        width: 720,
        height: 700,
        channels: 4,
        background: { r: 60, g: 120, b: 180, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    // Simulate a 800x1000 Gemini image with 260px empty white space at the top and 40px side margins
    const rawWithTopMargin = await sharp({
      create: {
        width: 800,
        height: 1000,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .composite([{ input: artwork, left: 40, top: 260 }])
      .png()
      .toBuffer();

    const trimmed = await trimOuterCanvasMargin(rawWithTopMargin, "#FFFFFF");
    const meta = await sharp(trimmed).metadata();

    expect(meta.width).toBe(720);
    expect(meta.height).toBe(700);
  });

  it("leaves already full-bleed artwork unchanged", async () => {
    const fullBleed = await sharp({
      create: {
        width: 800,
        height: 1000,
        channels: 4,
        background: { r: 90, g: 140, b: 200, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const result = await trimOuterCanvasMargin(fullBleed, "#FFFFFF");
    const meta = await sharp(result).metadata();

    expect(meta.width).toBe(800);
    expect(meta.height).toBe(1000);
  });
});
