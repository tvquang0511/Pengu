import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp, { type OverlayOptions } from "sharp";
import { PrismaService } from "../../database/prisma.service.js";
import { StorageService } from "./storage.service.js";

export type RenderLayoutMode = "CAROUSEL" | "GRID" | "VERTICAL";

interface DialogueBubble {
  speaker?: string;
  text: string;
  position?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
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

@Injectable()
export class ComicRendererService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private buildPanelOverlaySvg(params: {
    slotWidth: number;
    slotHeight: number;
    narration?: string | null;
    dialogue: DialogueBubble[];
  }): Buffer {
    const { slotWidth, slotHeight, narration, dialogue } = params;
    const parts: string[] = [];

    // Hand-drawn style outer frame
    parts.push(
      `<rect x="6" y="6" width="${slotWidth - 12}" height="${slotHeight - 12}" fill="none" stroke="#1E1E1E" stroke-width="4" rx="4"/>`,
    );

    // Narration Box (top center, sketchy double border like reference style)
    if (narration && narration.trim().length > 0) {
      const maxChars = Math.max(24, Math.floor((slotWidth - 80) / 11));
      const lines = wrapVietnameseText(narration, maxChars).slice(0, 3);
      const boxHeight = 24 + lines.length * 26;
      const boxWidth = Math.min(slotWidth - 48, Math.max(260, Math.max(...lines.map((l) => l.length)) * 12 + 44));
      const boxX = Math.round((slotWidth - boxWidth) / 2);
      const boxY = 18;

      parts.push(
        `<rect x="${boxX}" y="${boxY}" width="${boxWidth}" height="${boxHeight}" fill="#FFFFFF" stroke="#1E1E1E" stroke-width="2.8" rx="3"/>`,
        `<rect x="${boxX + 3}" y="${boxY + 3}" width="${boxWidth - 6}" height="${boxHeight - 6}" fill="none" stroke="#1E1E1E" stroke-width="1.2" opacity="0.65"/>`,
      );

      lines.forEach((line, idx) => {
        parts.push(
          `<text x="${slotWidth / 2}" y="${boxY + 26 + idx * 25}" text-anchor="middle" font-family="Segoe UI, Noto Sans, DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="600" fill="#111827">${escapeXml(line)}</text>`,
        );
      });
    }

    // Speech Bubbles (up to 2-3 clean bubbles per panel)
    const bubbles = dialogue.filter((d) => d.text?.trim()).slice(0, 3);
    bubbles.forEach((bubble, idx) => {
      const pos =
        bubble.position ??
        (idx === 0 ? "top-right" : idx === 1 ? "bottom-left" : "bottom-right");
      const maxChars = Math.max(16, Math.floor((slotWidth * 0.48) / 10));
      const lines = wrapVietnameseText(bubble.text, maxChars).slice(0, 4);
      const bubbleW = Math.min(
        Math.round(slotWidth * 0.56),
        Math.max(170, Math.max(...lines.map((l) => l.length)) * 11 + 42),
      );
      const bubbleH = 26 + lines.length * 23;

      const isLeft = pos.includes("left");
      const isBottom = pos.includes("bottom");
      const bx = isLeft ? 24 : slotWidth - bubbleW - 24;
      const baseTopOffset = narration ? 120 : 28;
      const by = isBottom
        ? slotHeight - bubbleH - 28 - (idx > 0 && pos === bubbles[0]?.position ? 85 : 0)
        : baseTopOffset + idx * 14;

      const rx = Math.round(bubbleW / 2);
      const ry = Math.round(bubbleH / 2);
      const cx = bx + rx;
      const cy = by + ry;

      // Tail pointing toward center of panel
      const tailTipX = isLeft ? cx + 18 : cx - 18;
      const tailTipY = isBottom ? by - 16 : by + bubbleH + 18;
      const tailBase1X = cx - 10;
      const tailBase2X = cx + 10;
      const tailBaseY = isBottom ? by + 4 : by + bubbleH - 4;

      parts.push(
        `<polygon points="${tailBase1X},${tailBaseY} ${tailBase2X},${tailBaseY} ${tailTipX},${tailTipY}" fill="#FFFFFF" stroke="#1E1E1E" stroke-width="2.5"/>`,
        `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#FFFFFF" stroke="#1E1E1E" stroke-width="2.6"/>`,
      );

      const startTextY = cy - ((lines.length - 1) * 21) / 2 + 6;
      lines.forEach((line, lIdx) => {
        parts.push(
          `<text x="${cx}" y="${Math.round(startTextY + lIdx * 22)}" text-anchor="middle" font-family="Segoe UI, Noto Sans, DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="500" fill="#111827">${escapeXml(line)}</text>`,
        );
      });
    });

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${slotWidth}" height="${slotHeight}" viewBox="0 0 ${slotWidth} ${slotHeight}">${parts.join("")}</svg>`;
    return Buffer.from(svg);
  }

  private async renderSinglePanelSlot(params: {
    slotWidth: number;
    slotHeight: number;
    panel: {
      panelNumber: number;
      narration?: string | null;
      dialogue: unknown;
      assets: Array<{ storageKey: string; isSelected: boolean }>;
    };
  }): Promise<Buffer> {
    const { slotWidth, slotHeight, panel } = params;
    const selectedAsset =
      panel.assets.find((a) => a.isSelected) ?? panel.assets[0];

    let baseArtwork: Buffer;
    if (selectedAsset) {
      try {
        const raw = await this.storage.readFileBuffer(selectedAsset.storageKey);
        baseArtwork = await sharp(raw)
          .resize(slotWidth, slotHeight, {
            fit: "contain",
            background: { r: 255, g: 253, b: 249, alpha: 1 },
          })
          .png()
          .toBuffer();
      } catch {
        baseArtwork = await sharp({
          create: {
            width: slotWidth,
            height: slotHeight,
            channels: 4,
            background: { r: 255, g: 253, b: 249, alpha: 1 },
          },
        })
          .png()
          .toBuffer();
      }
    } else {
      baseArtwork = await sharp({
        create: {
          width: slotWidth,
          height: slotHeight,
          channels: 4,
          background: { r: 255, g: 253, b: 249, alpha: 1 },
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
      narration: panel.narration,
      dialogue,
    });

    return sharp(baseArtwork)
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
        comic: true,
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

    const layoutMode: RenderLayoutMode =
      params.layoutMode ??
      (version.panels.length <= 4 ? "GRID" : "CAROUSEL");

    const canvasW = 1080;
    const canvasH = 1350;
    const padding = 36;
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
        const slotH = canvasH - padding * 2 - 44;
        const panelBuf = await this.renderSinglePanelSlot({
          slotWidth: slotW,
          slotHeight: slotH,
          panel: pagePanels[0],
        });
        composites.push({ input: panelBuf, left: padding, top: padding });
      } else if (layoutMode === "VERTICAL") {
        const slotW = canvasW - padding * 2;
        const slotH = Math.floor((canvasH - padding * 2 - gutter - 44) / 2);
        for (let idx = 0; idx < pagePanels.length; idx++) {
          const panelBuf = await this.renderSinglePanelSlot({
            slotWidth: slotW,
            slotHeight: slotH,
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
        const slotH = Math.floor((canvasH - padding * 2 - gutter - 44) / 2);
        for (let idx = 0; idx < pagePanels.length; idx++) {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const panelBuf = await this.renderSinglePanelSlot({
            slotWidth: slotW,
            slotHeight: slotH,
            panel: pagePanels[idx],
          });
          composites.push({
            input: panelBuf,
            left: padding + col * (slotW + gutter),
            top: padding + row * (slotH + gutter),
          });
        }
      }

      // Subtle footer bar (Story title + page number)
      const footerSvg = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="44">
          <text x="${padding}" y="26" font-family="Segoe UI, Noto Sans, Arial, sans-serif" font-size="16" fill="#64748B">${escapeXml(version.comic.title.slice(0, 60))}</text>
          <text x="${canvasW - padding}" y="26" text-anchor="end" font-family="Segoe UI, Noto Sans, Arial, sans-serif" font-size="16" font-weight="600" fill="#475569">${pageIdx + 1} / ${pages.length}</text>
        </svg>`,
      );
      composites.push({ input: footerSvg, left: 0, top: canvasH - 44 });

      const finalPng = await sharp({
        create: {
          width: canvasW,
          height: canvasH,
          channels: 4,
          background: { r: 255, g: 255, b: 255, alpha: 1 },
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
}
