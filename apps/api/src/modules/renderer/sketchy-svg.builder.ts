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

export function buildPanelOverlaySvg(params: {
  slotWidth: number;
  slotHeight: number;
  panelNumber: number;
  narration?: string | null;
  dialogue: DialogueBubble[];
  style: ResolvedRenderStyle;
  isSingleSlide: boolean;
}): Buffer {
  const {
    slotWidth,
    slotHeight,
    panelNumber,
    narration,
    dialogue,
    style,
    isSingleSlide,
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

  // 2. Narration Box
  if (narration && narration.trim().length > 0) {
    const fontSize = isSingleSlide
      ? style.fontSize
      : Math.max(18, Math.round(style.fontSize * 0.65));
    const lineHeight = Math.round(fontSize * 1.42);
    const charWidthApprox = fontSize * 0.56;

    const isTopLeft = style.narrationPosition === "top-left" && isSingleSlide;
    const maxBoxW = isTopLeft
      ? Math.round(slotWidth * 0.44)
      : slotWidth - (isSingleSlide ? 120 : 48);
    const maxChars = Math.max(
      18,
      Math.floor((maxBoxW - 64) / charWidthApprox),
    );
    const lines = wrapVietnameseText(narration, maxChars).slice(0, 5);
    const longestLine = Math.max(...lines.map((l) => l.length));

    const boxWidth =
      style.boxStyle === "subtitle-bar"
        ? slotWidth - 64
        : Math.min(
            maxBoxW,
            Math.max(
              isTopLeft ? 340 : 480,
              Math.round(longestLine * charWidthApprox + 72),
            ),
          );
    const boxHeight = 38 + lines.length * lineHeight;

    let boxX = Math.round((slotWidth - boxWidth) / 2);
    let boxY = isSingleSlide ? 56 : 18;

    if (isTopLeft) {
      boxX = 44;
      boxY = Math.round(slotHeight * 0.16);
    } else if (style.narrationPosition === "bottom-center") {
      boxY = slotHeight - boxHeight - (isSingleSlide ? 56 : 24);
    }

    if (style.boxStyle === "sketchy-rect") {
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
    const firstLineY = boxY + 26 + Math.round(fontSize * 0.85);
    lines.forEach((line, idx) => {
      parts.push(
        `<text x="${textCenterX}" y="${firstLineY + idx * lineHeight}" text-anchor="middle" font-family="Segoe UI, Noto Sans, DejaVu Sans, Arial, sans-serif" font-size="${fontSize}" font-weight="600" fill="${style.textColor}">${escapeXml(line)}</text>`,
      );
    });
  }

  // 3. Speech Bubbles
  const bubbles = dialogue.filter((d) => d.text?.trim()).slice(0, 3);
  const bubbleFontSize = isSingleSlide ? 24 : 18;
  const bubbleLineH = Math.round(bubbleFontSize * 1.32);

  bubbles.forEach((bubble, idx) => {
    const pos =
      bubble.position ??
      (idx === 0 ? "top-right" : idx === 1 ? "bottom-left" : "bottom-right");
    const maxChars = Math.max(
      14,
      Math.floor((slotWidth * 0.44) / (bubbleFontSize * 0.56)),
    );
    const lines = wrapVietnameseText(bubble.text, maxChars).slice(0, 4);
    const bubbleW = Math.min(
      Math.round(slotWidth * 0.54),
      Math.max(
        180,
        Math.round(
          Math.max(...lines.map((l) => l.length)) * (bubbleFontSize * 0.58) +
            52,
        ),
      ),
    );
    const bubbleH = 30 + lines.length * bubbleLineH;

    const isLeft = pos.includes("left");
    const isBottom = pos.includes("bottom");
    const bx = isLeft ? 32 : slotWidth - bubbleW - 32;
    const baseTopOffset = narration ? (isSingleSlide ? 250 : 120) : 36;
    const by = isBottom
      ? slotHeight -
        bubbleH -
        36 -
        (idx > 0 && pos === bubbles[0]?.position ? 95 : 0)
      : baseTopOffset + idx * 18;

    const rx = Math.round(bubbleW / 2);
    const ry = Math.round(bubbleH / 2);
    const cx = bx + rx;
    const cy = by + ry;

    const tailTipX = isLeft ? cx + 18 : cx - 18;
    const tailTipY = isBottom ? by - 16 : by + bubbleH + 18;
    const tailBase1X = cx - 10;
    const tailBase2X = cx + 10;
    const tailBaseY = isBottom ? by + 4 : by + bubbleH - 4;

    parts.push(
      `<polygon points="${tailBase1X},${tailBaseY} ${tailBase2X},${tailBaseY} ${tailTipX},${tailTipY}" fill="${style.boxFill}" stroke="${style.boxStroke}" stroke-width="2.5"/>`,
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${style.boxFill}" stroke="${style.boxStroke}" stroke-width="2.6"/>`,
    );

    const startTextY =
      cy -
      ((lines.length - 1) * bubbleLineH) / 2 +
      Math.round(bubbleFontSize * 0.32);
    lines.forEach((line, lIdx) => {
      parts.push(
        `<text x="${cx}" y="${Math.round(startTextY + lIdx * bubbleLineH)}" text-anchor="middle" font-family="Segoe UI, Noto Sans, DejaVu Sans, Arial, sans-serif" font-size="${bubbleFontSize}" font-weight="500" fill="${style.textColor}">${escapeXml(line)}</text>`,
      );
    });
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${slotWidth}" height="${slotHeight}" viewBox="0 0 ${slotWidth} ${slotHeight}">${parts.join("")}</svg>`;
  return Buffer.from(svg);
}
