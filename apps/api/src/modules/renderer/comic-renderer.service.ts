import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp, { type OverlayOptions } from "sharp";
import { StorageService } from "../../core/storage/storage.service.js";
import { PrismaService } from "../../database/prisma.service.js";
import {
  postProcessArtworkForStyle,
  trimOuterCanvasMargin,
} from "./image-postprocess.util.js";
import {
  buildPanelOverlaySvg,
  resolveEffectiveNarration,
  type SymbolicTextPlacement,
} from "./sketchy-svg.builder.js";
import {
  hexToRgba,
  resolveStyleFromArtStyle,
  type DialogueBubble,
  type RenderLayoutMode,
  type ResolvedRenderStyle,
} from "./style-resolver.util.js";
import { escapeXml } from "./text-layout.util.js";

export type { RenderLayoutMode } from "./style-resolver.util.js";

@Injectable()
export class ComicRendererService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private async renderSinglePanelSlot(params: {
    slotWidth: number;
    slotHeight: number;
    style: ResolvedRenderStyle;
    isSingleSlide: boolean;
    skipTextOverlay?: boolean;
    panel: {
      panelNumber: number;
      cameraAngle?: string | null;
      narration?: string | null;
      dialogue: unknown;
      assets: Array<{ storageKey: string; isSelected: boolean }>;
    };
  }): Promise<Buffer> {
    const {
      slotWidth,
      slotHeight,
      style,
      isSingleSlide,
      skipTextOverlay = false,
      panel,
    } = params;
    const bgRgba = hexToRgba(style.canvasBg);
    const selectedAsset =
      panel.assets.find((a) => a.isSelected) ?? panel.assets[0];

    const dialogue = Array.isArray(panel.dialogue)
      ? (panel.dialogue as DialogueBubble[])
      : [];
    const effectiveNarration = skipTextOverlay
      ? ""
      : resolveEffectiveNarration(panel.narration, dialogue);

    const symbolicPlacement: SymbolicTextPlacement | undefined =
      panel.cameraAngle === "TEXT_TOP" ||
      panel.cameraAngle === "TEXT_CENTER" ||
      panel.cameraAngle === "TEXT_BOTTOM"
        ? panel.cameraAngle
        : style.visualMode === "SYMBOLIC_ABSTRACT"
          ? "TEXT_TOP"
          : undefined;

    const isSymbolicContain =
      !skipTextOverlay &&
      isSingleSlide &&
      effectiveNarration.length > 0 &&
      style.preserveWhitespace;

    const reserveTopPx =
      !skipTextOverlay &&
      isSingleSlide &&
      effectiveNarration.length > 0 &&
      style.artworkFit === "contain" &&
      (isSymbolicContain
        ? symbolicPlacement === "TEXT_TOP"
        : style.narrationPosition === "top-center")
        ? Math.round(slotHeight * style.topReserveRatio)
        : 0;

    const reserveBottomPx =
      isSymbolicContain && symbolicPlacement === "TEXT_BOTTOM"
        ? Math.round(slotHeight * style.topReserveRatio)
        : 0;

    const sideMargin = skipTextOverlay
      ? 0
      : isSymbolicContain && symbolicPlacement !== "TEXT_CENTER"
        ? 96
        : style.artworkFit === "contain"
          ? 28
          : 0;
    const verticalPad = skipTextOverlay
      ? 0
      : isSymbolicContain && symbolicPlacement !== "TEXT_CENTER"
        ? 56
        : style.artworkFit === "contain"
          ? 28
          : 0;

    const artTargetW = Math.max(200, slotWidth - sideMargin);
    const artTargetH = Math.max(
      200,
      slotHeight - reserveTopPx - reserveBottomPx - verticalPad,
    );

    let baseCanvas: Buffer;
    if (selectedAsset) {
      try {
        const raw = await this.storage.readFileBuffer(selectedAsset.storageKey);
        if (skipTextOverlay) {
          const resizedRaw = await sharp(raw)
            .resize(artTargetW, artTargetH, {
              fit: "contain",
              background: bgRgba,
            })
            .png()
            .toBuffer();
          return resizedRaw;
        }
        const cleanedArt = await postProcessArtworkForStyle(raw, style);
        const croppedArt =
          style.artworkFit === "contain" && !style.preserveWhitespace
            ? await trimOuterCanvasMargin(cleanedArt, style.canvasBg)
            : cleanedArt;
        const resizedArt = await sharp(croppedArt)
          .resize(artTargetW, artTargetH, {
            fit: style.artworkFit,
            background: bgRgba,
          })
          .png()
          .toBuffer();

        const leftOffset = Math.round((slotWidth - artTargetW) / 2);
        const topOffset =
          symbolicPlacement === "TEXT_BOTTOM" && isSymbolicContain
            ? 40
            : symbolicPlacement === "TEXT_CENTER" && isSymbolicContain
              ? 0
              : reserveTopPx + (style.artworkFit === "contain" ? 10 : 0);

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

    const overlaySvg = buildPanelOverlaySvg({
      slotWidth,
      slotHeight,
      panelNumber: panel.panelNumber,
      narration: effectiveNarration,
      dialogue: [],
      style,
      isSingleSlide,
      placementOverride: symbolicPlacement,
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
    skipTextOverlay?: boolean;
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

    const style = resolveStyleFromArtStyle(
      (version.comic as any).artStyle,
      (version.comic as any).direction,
    );
    const bgRgba = hexToRgba(style.canvasBg);
    const layoutMode: RenderLayoutMode =
      params.layoutMode ?? (version.panels.length <= 4 ? "GRID" : "CAROUSEL");

    const canvasW = 1080;
    const canvasH = 1350;
    const skipText = Boolean(params.skipTextOverlay);
    const footerH = skipText ? 0 : style.showFooter ? 44 : 0;
    const padding = skipText ? 0 : layoutMode === "CAROUSEL" ? 16 : 32;
    const gutter = 24;

    const panelsPerPage =
      layoutMode === "GRID" ? 4 : layoutMode === "VERTICAL" ? 2 : 1;

    const pages: Array<typeof version.panels> = [];
    for (let i = 0; i < version.panels.length; i += panelsPerPage) {
      pages.push(version.panels.slice(i, i + panelsPerPage));
    }

    const renderedAssets: any[] = [];
    const versionPanelIds = version.panels.map((p) => p.id);

    const existingPageAssets =
      versionPanelIds.length > 0
        ? await this.prisma.asset.findMany({
            where: {
              panelId: { in: versionPanelIds },
              type: "COMIC_PAGE",
            },
            select: { id: true, storageKey: true },
          })
        : [];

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
          skipTextOverlay: skipText,
          panel: pagePanels[0],
        });
        composites.push({ input: panelBuf, left: padding, top: padding });
      } else if (layoutMode === "VERTICAL") {
        const slotW = canvasW - padding * 2;
        const slotH = Math.floor(
          (canvasH - padding * 2 - gutter - footerH) / 2,
        );
        for (let idx = 0; idx < pagePanels.length; idx++) {
          const panelBuf = await this.renderSinglePanelSlot({
            slotWidth: slotW,
            slotHeight: slotH,
            style,
            isSingleSlide: false,
            skipTextOverlay: skipText,
            panel: pagePanels[idx],
          });
          composites.push({
            input: panelBuf,
            left: padding,
            top: padding + idx * (slotH + gutter),
          });
        }
      } else {
        const slotW = Math.floor((canvasW - padding * 2 - gutter) / 2);
        const slotH = Math.floor(
          (canvasH - padding * 2 - gutter - footerH) / 2,
        );
        for (let idx = 0; idx < pagePanels.length; idx++) {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const panelBuf = await this.renderSinglePanelSlot({
            slotWidth: slotW,
            slotHeight: slotH,
            style,
            isSingleSlide: false,
            skipTextOverlay: skipText,
            panel: pagePanels[idx],
          });
          composites.push({
            input: panelBuf,
            left: padding + col * (slotW + gutter),
            top: padding + row * (slotH + gutter),
          });
        }
      }

      if (style.showFooter && !skipText) {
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

    // Remove previous COMIC_PAGE files from Storage & DB after the new batch succeeded
    if (existingPageAssets.length > 0) {
      const oldIds = existingPageAssets.map((a) => a.id);
      await this.prisma.asset.deleteMany({
        where: { id: { in: oldIds } },
      });
      await Promise.all(
        existingPageAssets.map((a) =>
          this.storage.deleteFile(a.storageKey).catch(() => undefined),
        ),
      );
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
