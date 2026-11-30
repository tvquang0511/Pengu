import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp, { type OverlayOptions } from "sharp";
import { PrismaService } from "../../database/prisma.service.js";
import { StorageService } from "./storage.service.js";
import { buildZipBuffer } from "./zip-builder.util.js";

export type RenderLayoutMode = "CAROUSEL" | "GRID" | "VERTICAL";

interface DialogueBubble {
  speaker?: string;
  text: string;
  position?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
}

interface ResolvedRenderStyle {
  canvasBg: string;
  borderColor: string;
  boxFill: string;
  boxStroke: string;
  textColor: string;
  borderStyle: "sketchy-ink" | "clean-solid" | "none";
  boxStyle: "sketchy-rect" | "clean-double" | "rounded-card" | "subtitle-bar";
  narrationPosition: "top-center" | "top-left" | "bottom-center";
  showFooter: boolean;
  fontSize: number;
  artworkFit: "contain" | "cover";
  topReserveRatio: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapVietnameseText(text: string, maxCharsPerLine: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

function hexToRgba(hex: string): { r: number; g: number; b: number; alpha: number } {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b, alpha: 1 };
    }
  }
  return { r: 255, g: 255, b: 255, alpha: 1 };
}

/**
 * Generate organic hand-drawn sketchy ink rectangle strokes (matching viral B&W TikTok comic style).
 */
function buildSketchyRectSvg(params: {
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
  const { x, y, w, h, fill, stroke, seed, strokeWidth = 3, passes = 2 } = params;
  const jitter = (n: number) =>
    Math.round((((Math.sin(seed * 17.3 + n * 31.7) + 1) / 2) * 5 - 2.5) * 10) /
    10;

  const lines: string[] = [];
  if (fill !== "none") {
    lines.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`);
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

function resolveStyleFromArtStyle(artStyle?: {
  colorPalette?: unknown;
  visualRules?: unknown;
} | null): ResolvedRenderStyle {
  const palette = (artStyle?.colorPalette as Record<string, any> | null) ?? {};
  const rules = (artStyle?.visualRules as Record<string, any> | null) ?? {};

  return {
    canvasBg: palette.canvasBg ?? palette.background ?? "#FFFFFF",
    borderColor: palette.borderColor ?? palette.outline ?? "#111111",
    boxFill: palette.boxFill ?? "#FFFFFF",
    boxStroke: palette.boxStroke ?? palette.outline ?? "#111111",
    textColor: palette.textColor ?? "#111111",
    borderStyle: rules.borderStyle ?? "sketchy-ink",
    boxStyle: rules.boxStyle ?? "sketchy-rect",
    narrationPosition: rules.narrationPosition ?? "top-center",
    showFooter: rules.showFooter === true,
    fontSize: typeof rules.fontSize === "number" ? rules.fontSize : 32,
    artworkFit: rules.artworkFit === "cover" ? "cover" : "contain",
    topReserveRatio:
      typeof rules.topReserveRatio === "number" ? rules.topReserveRatio : 0.22,
  };
}

@Injectable()
export class ComicRendererService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private buildPanelOverlaySvg(params: {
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

    // 1. Outer Frame Border (driven by ArtStyle.visualRules.borderStyle)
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

    // 2. Narration Box (driven by ArtStyle.visualRules.boxStyle & narrationPosition)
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
        // clean-double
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

    // 3. Speech Bubbles (only rendered if panel has explicit dialogue lines)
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
        cy - ((lines.length - 1) * bubbleLineH) / 2 + Math.round(bubbleFontSize * 0.32);
      lines.forEach((line, lIdx) => {
        parts.push(
          `<text x="${cx}" y="${Math.round(startTextY + lIdx * bubbleLineH)}" text-anchor="middle" font-family="Segoe UI, Noto Sans, DejaVu Sans, Arial, sans-serif" font-size="${bubbleFontSize}" font-weight="500" fill="${style.textColor}">${escapeXml(line)}</text>`,
        );
      });
    });

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${slotWidth}" height="${slotHeight}" viewBox="0 0 ${slotWidth} ${slotHeight}">${parts.join("")}</svg>`;
    return Buffer.from(svg);
  }

  private async renderSinglePanelSlot(params: {
    slotWidth: number;
    slotHeight: number;
    style: ResolvedRenderStyle;
    isSingleSlide: boolean;
    panel: {
      panelNumber: number;
      narration?: string | null;
      dialogue: unknown;
      assets: Array<{ storageKey: string; isSelected: boolean }>;
    };
  }): Promise<Buffer> {
    const { slotWidth, slotHeight, style, isSingleSlide, panel } = params;
    const bgRgba = hexToRgba(style.canvasBg);
    const selectedAsset =
      panel.assets.find((a) => a.isSelected) ?? panel.assets[0];

    const reserveTopPx =
      isSingleSlide &&
      panel.narration?.trim() &&
      style.narrationPosition === "top-center" &&
      style.artworkFit === "contain"
        ? Math.round(slotHeight * style.topReserveRatio)
        : 0;

    const artTargetW = slotWidth - (style.artworkFit === "contain" ? 28 : 0);
    const artTargetH = Math.max(
      200,
      slotHeight - reserveTopPx - (style.artworkFit === "contain" ? 28 : 0),
    );

    let baseCanvas: Buffer;
    if (selectedAsset) {
      try {
        const raw = await this.storage.readFileBuffer(selectedAsset.storageKey);
        const resizedArt = await sharp(raw)
          .resize(artTargetW, artTargetH, {
            fit: style.artworkFit,
            background: bgRgba,
          })
          .png()
          .toBuffer();

        const leftOffset = Math.round((slotWidth - artTargetW) / 2);
        const topOffset =
          reserveTopPx + (style.artworkFit === "contain" ? 10 : 0);

        baseCanvas = await sharp({
          create: {
            width: slotWidth,
            height: slotHeight,
            channels: 4,
            background: bgRgba,
          },
        })
          .composite([{ input: resizedArt, left: leftOffset, top: topOffset }])
          .png()
          .toBuffer();
      } catch {
        baseCanvas = await sharp({
          create: {
            width: slotWidth,
            height: slotHeight,
            channels: 4,
            background: bgRgba,
          },
        })
          .png()
          .toBuffer();
      }
    } else {
      baseCanvas = await sharp({
        create: {
          width: slotWidth,
          height: slotHeight,
          channels: 4,
          background: bgRgba,
        },
      })
        .png()
        .toBuffer();
    }

    const dialogue = Array.isArray(panel.dialogue)
      ? (panel.dialogue as DialogueBubble[])
      : [];

    const overlaySvg = this.buildPanelOverlaySvg({
      slotWidth,
      slotHeight,
      panelNumber: panel.panelNumber,
      narration: panel.narration,
      dialogue,
      style,
      isSingleSlide,
    });

    return sharp(baseCanvas)
      .composite([{ input: overlaySvg, top: 0, left: 0 }])
      .png()
      .toBuffer();
  }

  async renderComicVersion(params: {
    comicId: string;
    versionId: string;
    layoutMode?: RenderLayoutMode;
  }) {
    const version = await this.prisma.comicVersion.findUnique({
      where: { id: params.versionId },
      include: {
        comic: {
          include: {
            artStyle: true,
          },
        },
        panels: {
          orderBy: { panelNumber: "asc" },
          include: {
            assets: {
              where: { type: "PANEL_IMAGE" },
              orderBy: { createdAt: "desc" },
            },
          },
        },
      },
    });

    if (!version || version.comicId !== params.comicId) {
      throw new NotFoundException(
        `ComicVersion "${params.versionId}" not found for Comic "${params.comicId}"`,
      );
    }

    const style = resolveStyleFromArtStyle((version.comic as any).artStyle);
    const bgRgba = hexToRgba(style.canvasBg);
    const layoutMode: RenderLayoutMode =
      params.layoutMode ?? (version.panels.length <= 4 ? "GRID" : "CAROUSEL");

    const canvasW = 1080;
    const canvasH = 1350;
    const footerH = style.showFooter ? 44 : 0;
    const padding = layoutMode === "CAROUSEL" ? 16 : 32;
    const gutter = 24;

    const panelsPerPage =
      layoutMode === "GRID" ? 4 : layoutMode === "VERTICAL" ? 2 : 1;

    const pages: Array<typeof version.panels> = [];
    for (let i = 0; i < version.panels.length; i += panelsPerPage) {
      pages.push(version.panels.slice(i, i + panelsPerPage));
    }

    const renderedAssets: any[] = [];

    for (let pageIdx = 0; pageIdx < pages.length; pageIdx++) {
      const pagePanels = pages[pageIdx];
      const composites: OverlayOptions[] = [];

      if (layoutMode === "CAROUSEL") {
        const slotW = canvasW - padding * 2;
        const slotH = canvasH - padding * 2 - footerH;
        const panelBuf = await this.renderSinglePanelSlot({
          slotWidth: slotW,
          slotHeight: slotH,
          style,
          isSingleSlide: true,
          panel: pagePanels[0],
        });
        composites.push({ input: panelBuf, left: padding, top: padding });
      } else if (layoutMode === "VERTICAL") {
        const slotW = canvasW - padding * 2;
        const slotH = Math.floor((canvasH - padding * 2 - gutter - footerH) / 2);
        for (let idx = 0; idx < pagePanels.length; idx++) {
          const panelBuf = await this.renderSinglePanelSlot({
            slotWidth: slotW,
            slotHeight: slotH,
            style,
            isSingleSlide: false,
            panel: pagePanels[idx],
          });
          composites.push({
            input: panelBuf,
            left: padding,
            top: padding + idx * (slotH + gutter),
          });
        }
      } else {
        // GRID 2x2
        const slotW = Math.floor((canvasW - padding * 2 - gutter) / 2);
        const slotH = Math.floor((canvasH - padding * 2 - gutter - footerH) / 2);
        for (let idx = 0; idx < pagePanels.length; idx++) {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const panelBuf = await this.renderSinglePanelSlot({
            slotWidth: slotW,
            slotHeight: slotH,
            style,
            isSingleSlide: false,
            panel: pagePanels[idx],
          });
          composites.push({
            input: panelBuf,
            left: padding + col * (slotW + gutter),
            top: padding + row * (slotH + gutter),
          });
        }
      }

      if (style.showFooter) {
        const footerSvg = Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="44">
            <text x="${padding}" y="26" font-family="Segoe UI, Noto Sans, Arial, sans-serif" font-size="16" fill="#64748B">${escapeXml(version.comic.title.slice(0, 60))}</text>
            <text x="${canvasW - padding}" y="26" text-anchor="end" font-family="Segoe UI, Noto Sans, Arial, sans-serif" font-size="16" font-weight="600" fill="#475569">${pageIdx + 1} / ${pages.length}</text>
          </svg>`,
        );
        composites.push({ input: footerSvg, left: 0, top: canvasH - 44 });
      }

      const finalPng = await sharp({
        create: {
          width: canvasW,
          height: canvasH,
          channels: 4,
          background: bgRgba,
        },
      })
        .composite(composites)
        .png()
        .toBuffer();

      const storageKey = `exports/${params.comicId}/v${version.versionNumber}/page-${pageIdx + 1}-${randomUUID()}.png`;
      const stored = await this.storage.saveImageBuffer(
        storageKey,
        finalPng,
        "image/png",
      );

      const asset = await this.prisma.asset.create({
        data: {
          panelId: pagePanels[0]?.id ?? null,
          type: "COMIC_PAGE",
          storageKey: stored.storageKey,
          mimeType: stored.mimeType,
          width: stored.width,
          height: stored.height,
          fileSize: stored.fileSize,
          checksum: stored.checksum,
          isSelected: true,
          metadata: {
            comicId: params.comicId,
            comicVersionId: params.versionId,
            versionNumber: version.versionNumber,
            pageNumber: pageIdx + 1,
            totalPages: pages.length,
            layoutMode,
          },
        },
        select: {
          id: true,
          type: true,
          storageKey: true,
          mimeType: true,
          width: true,
          height: true,
          isSelected: true,
          metadata: true,
          createdAt: true,
        },
      });

      renderedAssets.push(asset);
    }

    return {
      comicId: params.comicId,
      comicVersionId: params.versionId,
      layoutMode,
      totalPages: renderedAssets.length,
      pages: renderedAssets,
    };
  }

  async getPublishPackage(comicId: string, versionId?: string) {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
      include: {
        story: true,
        versions: {
          orderBy: { versionNumber: "desc" },
          include: {
            panels: {
              orderBy: { panelNumber: "asc" },
              include: {
                assets: {
                  where: { type: "COMIC_PAGE" },
                  orderBy: { createdAt: "desc" },
                },
              },
            },
          },
        },
      },
    });

    if (!comic) {
      throw new NotFoundException(`Comic "${comicId}" not found`);
    }

    const targetVersion = versionId
      ? comic.versions.find((v) => v.id === versionId)
      : comic.versions[0];

    if (!targetVersion) {
      throw new NotFoundException(`No ComicVersion found for Comic "${comicId}"`);
    }

    // Collect latest rendered COMIC_PAGE per pageNumber for this version
    const pageMap = new Map<number, any>();
    for (const panel of targetVersion.panels) {
      for (const asset of panel.assets) {
        const meta = (asset.metadata as Record<string, any> | null) ?? {};
        if (meta.comicVersionId && meta.comicVersionId !== targetVersion.id) {
          continue;
        }
        const pageNum = Number(meta.pageNumber ?? panel.panelNumber);
        if (!pageMap.has(pageNum)) {
          pageMap.set(pageNum, {
            id: asset.id,
            pageNumber: pageNum,
            storageKey: asset.storageKey,
            width: asset.width,
            height: asset.height,
            mimeType: asset.mimeType,
          });
        }
      }
    }

    const pages = Array.from(pageMap.values()).sort(
      (a, b) => a.pageNumber - b.pageNumber,
    );

    const storyMeta =
      (comic.story?.metadata as Record<string, any> | null) ?? {};
    const openingHook: string =
      storyMeta?.adaptation?.openingHook ?? comic.story?.summary ?? "";
    const aiTags: string[] = Array.isArray(storyMeta?.discovery?.score?.tags)
      ? storyMeta.discovery.score.tags
      : [];

    const hashtags = Array.from(
      new Set([
        "#truyentranh",
        "#chuyentinhbuon",
        "#tamsu",
        "#truyenngan",
        "#tiktokcomic",
        ...aiTags.map(
          (t) =>
            `#${t
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-z0-9]/g, "")}`,
        ),
      ]),
    ).filter((h) => h.length > 1);

    const captionParts = [
      openingHook || comic.title,
      "",
      "Bạn nghĩ sao về câu chuyện này? Để lại bình luận nhé...",
      "",
      hashtags.join(" "),
    ];

    return {
      comicId: comic.id,
      comicVersionId: targetVersion.id,
      versionNumber: targetVersion.versionNumber,
      title: comic.title,
      caption: captionParts.join("\n").trim(),
      hashtags,
      totalPages: pages.length,
      publishable: pages.length > 0,
      pages,
    };
  }

  async exportVersionZip(comicId: string, versionId: string) {
    const pkg = await this.getPublishPackage(comicId, versionId);
    if (pkg.pages.length === 0) {
      throw new NotFoundException(
        "Chưa có trang PNG nào được render. Hãy bấm 'Render Comic PNG' trước.",
      );
    }

    const zipEntries: Array<{ name: string; data: Buffer }> = [];

    for (const page of pkg.pages) {
      const buf = await this.storage.readFileBuffer(page.storageKey);
      const padded = String(page.pageNumber).padStart(2, "0");
      zipEntries.push({
        name: `slide-${padded}.png`,
        data: buf,
      });
    }

    zipEntries.push({
      name: "caption-tiktok.txt",
      data: Buffer.from(`${pkg.title}\n\n${pkg.caption}\n`, "utf8"),
    });

    return {
      fileName: `storycanvas-v${pkg.versionNumber}-tiktok-slides.zip`,
      buffer: buildZipBuffer(zipEntries),
    };
  }
}
