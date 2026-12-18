import type {
  DialogueBubble,
  ResolvedRenderStyle,
} from "./style-resolver.util.js";
import { escapeXml, wrapVietnameseText } from "./text-layout.util.js";

/**
 * Generate organic hand-drawn sketchy ink rectangle strokes (matching viral B&W TikTok comic style).
 */
export function buildSketchyRectSvg(params: {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  stroke: string;
  seed: number;
  strokeWidth?: number;
  passes?: number;
}): string {
  const {
    x,
    y,
    w,
    h,
    fill,
    stroke,
    seed,
    strokeWidth = 3,
    passes = 2,
  } = params;
  const jitter = (n: number) =>
    Math.round((((Math.sin(seed * 17.3 + n * 31.7) + 1) / 2) * 5 - 2.5) * 10) /
    10;

  const lines: string[] = [];
  if (fill !== "none") {
    lines.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`,
    );
  }

  for (let p = 0; p < passes; p++) {
    const o = p * 1.4;
    const x1 = x + jitter(1 + p);
    const y1 = y + jitter(2 + p);
    const x2 = x + w + jitter(3 + p);
    const y2 = y + jitter(4 + p);
    const x3 = x + w + jitter(5 + p);
    const y3 = y + h + jitter(6 + p);
    const x4 = x + jitter(7 + p);
    const y4 = y + h + jitter(8 + p);

    const mxTop = x + w / 2;
    const myTop = y + jitter(9 + p);
    const mxRight = x + w + jitter(10 + p);
    const myRight = y + h / 2;
    const mxBot = x + w / 2;
    const myBot = y + h + jitter(11 + p);
    const mxLeft = x + jitter(12 + p);
    const myLeft = y + h / 2;

    const d = [
      `M ${x1 - o} ${y1}`,
      `Q ${mxTop} ${myTop}, ${x2 + o} ${y2}`,
      `M ${x2} ${y2 - o}`,
      `Q ${mxRight} ${myRight}, ${x3} ${y3 + o}`,
      `M ${x3 + o} ${y3}`,
      `Q ${mxBot} ${myBot}, ${x4 - o} ${y4}`,
      `M ${x4} ${y4 + o}`,
      `Q ${mxLeft} ${myLeft}, ${x1} ${y1 - o}`,
    ].join(" ");

    const wPass = p === 0 ? strokeWidth : Math.max(1.4, strokeWidth * 0.55);
    const opacity = p === 0 ? "1" : "0.78";
    lines.push(
      `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${wPass}" stroke-linecap="round" opacity="${opacity}"/>`,
    );
  }

  return lines.join("");
}

/**
 * Resolve the single rectangular narration caption for a panel:
 * 1) Prefer panel.narration when present.
 * 2) Fallback to merging dialogue lines into narration (for legacy comics that only had dialogue)
 *    so NO panel ever renders blank without text.
 */
export function resolveEffectiveNarration(
  narration?: string | null,
  dialogue?: DialogueBubble[],
): string {
  const cleanNarration = narration?.trim() ?? "";
  if (cleanNarration.length > 0) return cleanNarration;

  const spoken = (dialogue ?? [])
    .map((d) => d?.text?.trim() ?? "")
    .filter(Boolean);

  return spoken.join(" — ");
}

export type SymbolicTextPlacement = "TEXT_TOP" | "TEXT_CENTER" | "TEXT_BOTTOM";

export function buildPanelOverlaySvg(params: {
  slotWidth: number;
  slotHeight: number;
  panelNumber: number;
  narration?: string | null;
  dialogue: DialogueBubble[];
  style: ResolvedRenderStyle;
  isSingleSlide: boolean;
  placementOverride?: SymbolicTextPlacement;
}): Buffer {
  const {
    slotWidth,
    slotHeight,
    panelNumber,
    narration,
    dialogue,
    style,
    isSingleSlide,
    placementOverride,
  } = params;
  const parts: string[] = [];

  // 1. Outer Frame Border
  if (style.borderStyle === "sketchy-ink") {
    parts.push(
      buildSketchyRectSvg({
        x: 8,
        y: 8,
        w: slotWidth - 16,
        h: slotHeight - 16,
        fill: "none",
        stroke: style.borderColor,
        seed: panelNumber * 13 + 7,
        strokeWidth: 4,
        passes: 2,
      }),
    );
  } else if (style.borderStyle === "clean-solid") {
    parts.push(
      `<rect x="6" y="6" width="${slotWidth - 12}" height="${slotHeight - 12}" fill="none" stroke="${style.borderColor}" stroke-width="4" rx="4"/>`,
    );
  }

  // 2. Single Narration Caption (Boxed for CHARACTER_COMIC or Borderless Handwritten for SYMBOLIC_ABSTRACT)
  const effectiveNarration = resolveEffectiveNarration(narration, dialogue);
  if (effectiveNarration.length > 0) {
    const isBorderlessText = style.boxStyle === "none";
    const fontSize = isSingleSlide
      ? style.fontSize
      : Math.max(18, Math.round(style.fontSize * 0.65));
    const lineHeight = Math.round(fontSize * (isBorderlessText ? 1.45 : 1.42));
    const charWidthApprox = fontSize * (isBorderlessText ? 0.52 : 0.56);

    const isTopLeft =
      !isBorderlessText &&
      style.narrationPosition === "top-left" &&
      isSingleSlide;
    const maxBoxW = isTopLeft
      ? Math.round(slotWidth * 0.44)
      : slotWidth - (isSingleSlide ? (isBorderlessText ? 140 : 120) : 48);
    const maxChars = Math.max(
      18,
      Math.floor((maxBoxW - (isBorderlessText ? 24 : 64)) / charWidthApprox),
    );
    const lines = wrapVietnameseText(effectiveNarration, maxChars).slice(0, 5);
    const longestLine = Math.max(...lines.map((l) => l.length));

    const boxWidth =
      style.boxStyle === "subtitle-bar" || isBorderlessText
        ? maxBoxW
        : Math.min(
            maxBoxW,
            Math.max(
              isTopLeft ? 340 : 480,
              Math.round(longestLine * charWidthApprox + 72),
            ),
          );
    const boxHeight = (isBorderlessText ? 16 : 38) + lines.length * lineHeight;

    let boxX = Math.round((slotWidth - boxWidth) / 2);
    let boxY = isSingleSlide ? (isBorderlessText ? Math.round(slotHeight * 0.08) : 56) : 18;

    if (placementOverride === "TEXT_CENTER" && isSingleSlide) {
      boxY = Math.round(slotHeight * 0.34);
    } else if (
      (placementOverride === "TEXT_BOTTOM" ||
        style.narrationPosition === "bottom-center") &&
      placementOverride !== "TEXT_TOP"
    ) {
      boxY =
        slotHeight -
        boxHeight -
        (isSingleSlide ? (isBorderlessText ? Math.round(slotHeight * 0.08) : 56) : 24);
    } else if (isTopLeft) {
      boxX = 44;
      boxY = Math.round(slotHeight * 0.16);
    }

    if (style.boxStyle === "none") {
      // Borderless handwritten typography directly on pure white background
    } else if (style.boxStyle === "sketchy-rect") {
      parts.push(
        buildSketchyRectSvg({
          x: boxX,
          y: boxY,
          w: boxWidth,
          h: boxHeight,
          fill: style.boxFill,
          stroke: style.boxStroke,
          seed: panelNumber * 29 + 3,
          strokeWidth: 3.2,
          passes: 2,
        }),
      );
    } else if (style.boxStyle === "rounded-card") {
      parts.push(
        `<rect x="${boxX}" y="${boxY}" width="${boxWidth}" height="${boxHeight}" fill="${style.boxFill}" stroke="${style.boxStroke}" stroke-width="2.5" rx="18"/>`,
      );
    } else if (style.boxStyle === "subtitle-bar") {
      parts.push(
        `<rect x="${boxX}" y="${boxY}" width="${boxWidth}" height="${boxHeight}" fill="${style.boxFill}" stroke="${style.boxStroke}" stroke-width="1.5" rx="14"/>`,
      );
    } else {
      parts.push(
        `<rect x="${boxX}" y="${boxY}" width="${boxWidth}" height="${boxHeight}" fill="${style.boxFill}" stroke="${style.boxStroke}" stroke-width="2.8" rx="3"/>`,
        `<rect x="${boxX + 4}" y="${boxY + 4}" width="${boxWidth - 8}" height="${boxHeight - 8}" fill="none" stroke="${style.boxStroke}" stroke-width="1.2" opacity="0.65"/>`,
      );
    }

    const textCenterX = boxX + Math.round(boxWidth / 2);
    const firstLineY =
      boxY + (isBorderlessText ? 8 : 26) + Math.round(fontSize * 0.85);
    const fontWeight = isBorderlessText ? "400" : "600";
    lines.forEach((line, idx) => {
      parts.push(
        `<text x="${textCenterX}" y="${firstLineY + idx * lineHeight}" text-anchor="middle" font-family="${escapeXml(style.fontFamily)}" font-size="${fontSize}" font-weight="${fontWeight}" fill="${style.textColor}">${escapeXml(line)}</text>`,
      );
    });
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${slotWidth}" height="${slotHeight}" viewBox="0 0 ${slotWidth} ${slotHeight}">${parts.join("")}</svg>`;
  return Buffer.from(svg);
}
