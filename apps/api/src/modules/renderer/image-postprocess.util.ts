import sharp from "sharp";
import type { ResolvedRenderStyle } from "./style-resolver.util.js";

/**
 * Normalize off-white/grayish paper backgrounds in B&W sketchy ink drawings
 * so AI-generated artwork blends seamlessly into the pure #FFFFFF slide canvas
 * with crisp black ink lines and zero visible rectangular seam.
 */
export async function postProcessArtworkForStyle(
  rawBuffer: Buffer,
  style: ResolvedRenderStyle,
): Promise<Buffer> {
  // Symbolic Abstract mode uses black ink + 1 bold accent color (e.g. crimson red).
  // NEVER convert it to grayscale or crush light strokes.
  if (style.visualMode === "SYMBOLIC_ABSTRACT") {
    return rawBuffer;
  }

  const isBwSketchy =
    style.borderStyle === "sketchy-ink" &&
    style.canvasBg.toUpperCase() === "#FFFFFF";

  if (!isBwSketchy) {
    return rawBuffer;
  }

  // Linear levels stretch: maps near-white (>= ~232) to 255 (#FFFFFF)
  // and darkens sketchy ink strokes slightly while preserving soft shading.
  return sharp(rawBuffer)
    .grayscale()
    .linear(1.16, -24)
    .toColourspace("srgb")
    .png()
    .toBuffer();
}

/**
 * Trim excess uniform outer margins (e.g., when Gemini/Web AI pre-draws ~22-25%
 * blank white space at the top of the image while the renderer also reserves
 * top space for the narration box, causing double whitespace).
 */
export async function trimOuterCanvasMargin(
  buffer: Buffer,
  backgroundHex = "#FFFFFF",
): Promise<Buffer> {
  try {
    const origMeta = await sharp(buffer).metadata();
    const origW = origMeta.width ?? 0;
    const origH = origMeta.height ?? 0;
    if (origW < 64 || origH < 64) {
      return buffer;
    }

    const { data, info } = await sharp(buffer)
      .trim({
        background: backgroundHex,
        threshold: 22,
      })
      .png()
      .toBuffer({ resolveWithObject: true });

    const trimmedW = info.width;
    const trimmedH = info.height;

    // Guardrail: reject degenerate trims (e.g. nearly blank images)
    if (trimmedW < origW * 0.35 || trimmedH < origH * 0.35) {
      return buffer;
    }

    const removedMeaningfulMargin =
      origH - trimmedH >= Math.max(12, origH * 0.02) ||
      origW - trimmedW >= Math.max(12, origW * 0.02);

    return removedMeaningfulMargin ? data : buffer;
  } catch {
    return buffer;
  }
}
