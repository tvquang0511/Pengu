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
