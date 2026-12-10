import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { PrismaService } from "../../database/prisma.service.js";
import { PromptBuilderService } from "./prompt-builder.service.js";
import { StorageService } from "./storage.service.js";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB

const UploadPanelAssetSchema = z.object({
  imageBase64: z.string().min(20, "imageBase64 is required"),
  mimeType: z.string().optional(),
  fileName: z.string().max(255).optional(),
});

@Injectable()
export class PanelUploadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly promptBuilder: PromptBuilderService,
    private readonly storage: StorageService,
  ) {}

  async getPanelPrompt(panelId: string) {
    const panel = await this.prisma.panel.findUnique({
      where: { id: panelId },
      include: {
        comicVersion: {
          include: {
            comic: {
              include: {
                artStyle: true,
              },
            },
          },
        },
        characters: {
          include: {
            character: true,
          },
        },
      },
    });

    if (!panel) {
      throw new NotFoundException(`Panel "${panelId}" not found`);
    }

    const built = this.promptBuilder.buildPanelPrompt({
      artStyle: panel.comicVersion.comic.artStyle,
      panel,
      characters: panel.characters.map((pc) => ({
        name: pc.character.name,
        appearance: (pc.character.appearance as Record<string, unknown>) ?? {},
        clothing: (pc.character.clothing as Record<string, unknown>) ?? {},
        action: pc.action,
        expression: pc.expression,
      })),
    });

    return {
      panelId: panel.id,
      panelNumber: panel.panelNumber,
      prompt: panel.imagePrompt?.trim() || built.prompt,
      negativePrompt: built.negativePrompt,
    };
  }

  async getVersionBatchPrompt(
    comicId: string,
    versionId: string,
    includeTextInImage = false,
  ) {
    const version = await this.prisma.comicVersion.findUnique({
      where: { id: versionId },
      include: {
        comic: {
          include: {
            artStyle: true,
            story: {
              include: {
                characters: true,
              },
            },
          },
        },
        panels: {
          orderBy: { panelNumber: "asc" },
          include: {
            characters: {
              include: { character: true },
            },
          },
        },
      },
    });

    if (!version || version.comicId !== comicId) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${comicId}"`,
      );
    }

    const artStyle = version.comic.artStyle;
    const characters = version.comic.story.characters;

    const characterSheetLines =
      characters.length > 0
        ? characters.map((c, idx) => {
            const app = (c.appearance as Record<string, string> | null) ?? {};
            const cloth = (c.clothing as Record<string, string> | null) ?? {};
            return `${idx + 1}. **${c.name}**: ${c.description ?? "main character"} | Hair: ${app.hairStyle ?? "messy black hair"} | Features: ${app.distinctiveFeatures ?? "minimalist dot eyes"} | Outfit: ${cloth.top ?? "simple dark hoodie/shirt"}, ${cloth.bottom ?? "simple pants"}`;
          })
        : ["1. **Main Character**: Minimalist hand-drawn character with messy black hair and simple dot eyes."];

    const panelLines = version.panels.map((p) => {
      const charList =
        p.characters.length > 0
          ? p.characters
              .map(
                (pc) =>
                  `${pc.character.name} (${pc.action ?? "standing"}, ${pc.expression ?? "natural"})`,
              )
              .join(", ")
          : "Main character";
      return [
        `### Panel ${p.panelNumber} (${p.cameraAngle ?? "MEDIUM_SHOT"})`,
        includeTextInImage && p.narration?.trim()
          ? `- Vietnamese Caption Text (RENDER VERBATIM in top white header bar, accurate Vietnamese diacritics): "${p.narration.trim()}"`
          : "",
        `- Scene: ${p.sceneDescription ?? ""}`,
        p.actionDescription ? `- Action: ${p.actionDescription}` : "",
        p.expressionDescription
          ? `- Expression: ${p.expressionDescription}`
          : "",
        p.background ? `- Background: ${p.background}` : "- Background: Pure white minimal background",
        `- Characters: ${charList}`,
      ]
        .filter(Boolean)
        .join("\n");
    });

    const strictRules = includeTextInImage
      ? [
          "- Aspect ratio: Vertical 4:5 (portrait, 1080x1350).",
          "- Reserve a clean pure-white caption header strip at the top (~18% height) above the framed comic illustration.",
          "- Render the exact Vietnamese Caption Text provided for each panel centered inside that top white header strip using clean, legible dark-ink sans-serif / hand-lettered comic typography with 100% accurate Vietnamese diacritics (dấu tiếng Việt chuẩn xác, không sai chính tả).",
          "- Do NOT draw speech bubbles, watermarks, or any other text inside the illustration area.",
          "- Keep character faces, hairstyles, proportions, and outfits 100% consistent across every single panel.",
          "- Wholesome, safe-for-work emotional storytelling illustration.",
        ]
      : [
          "- Aspect ratio: Vertical 4:5 (portrait).",
          "- Fill the entire frame edge-to-edge with the scene illustration (do NOT add extra blank white borders or empty top margin — captions will be placed separately outside the artwork).",
          "- STRICTLY NO TEXT, NO LETTERS, NO SPEECH BUBBLES, NO CAPTIONS, NO WATERMARKS anywhere inside the image.",
          "- Keep character faces, hairstyles, proportions, and outfits 100% consistent across every single panel.",
          "- Wholesome, safe-for-work emotional storytelling illustration.",
        ];

    const masterPrompt = [
      `You are an expert 2D webcomic illustrator. We will generate a consistent ${version.panels.length}-panel comic series for "${version.comic.title}".`,
      "",
      "## 1. LOCKED ART STYLE (Keep 100% identical across ALL panels)",
      artStyle.basePrompt,
      "",
      "## 2. STRICT RULES (DO NOT VIOLATE)",
      ...strictRules,
      "",
      "## 3. LOCKED CHARACTER DESIGNS",
      ...characterSheetLines,
      "",
      "## 4. WORKFLOW",
      `Please generate **Panel 1** first. After I review it (or reply "next"), generate Panel 2, Panel 3, ... up to Panel ${version.panels.length} in the exact same style and character design.`,
      "",
      "## 5. PANEL LIST",
      ...panelLines,
    ].join("\n");

    return {
      comicId,
      versionId,
      totalPanels: version.panels.length,
      artStyleName: artStyle.name,
      includeTextInImage,
      masterPrompt,
    };
  }

  async getVersionExtensionJob(
    comicId: string,
    versionId: string,
    includeTextInImage = false,
  ) {
    const version = await this.prisma.comicVersion.findUnique({
      where: { id: versionId },
      include: {
        comic: {
          include: {
            artStyle: true,
            story: {
              include: {
                characters: true,
              },
            },
          },
        },
        panels: {
          orderBy: { panelNumber: "asc" },
          include: {
            characters: {
              include: { character: true },
            },
          },
        },
      },
    });

    if (!version || version.comicId !== comicId) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${comicId}"`,
      );
    }

    const artStyle = version.comic.artStyle;
    const visualRules =
      (artStyle.visualRules as Record<string, unknown> | null) ?? {};
    const hasStyleRef = Boolean(visualRules.styleReferenceStorageKey);

    const characters = version.comic.story.characters;
    const characterLines =
      characters.length > 0
        ? characters.map((c, idx) => {
            const app = (c.appearance as Record<string, string> | null) ?? {};
            const cloth = (c.clothing as Record<string, string> | null) ?? {};
            return `${idx + 1}. ${c.name}: ${c.description ?? "main character"} | Hair: ${app.hairStyle ?? "messy black hair"} | Features: ${app.distinctiveFeatures ?? "minimalist dot eyes"} | Outfit: ${cloth.top ?? "simple outfit"}, ${cloth.bottom ?? "simple pants"}`;
          })
        : ["1. Main Character: Minimalist hand-drawn character with simple dot eyes."];

    const panels = version.panels.map((p, idx) => {
      const charList =
        p.characters.length > 0
          ? p.characters
              .map(
                (pc) =>
                  `${pc.character.name} (${pc.action ?? "standing"}, ${pc.expression ?? "natural"})`,
              )
              .join(", ")
          : "Main character";

      const captionText = p.narration?.trim() ?? "";
      const sceneBlock = [
        includeTextInImage && captionText
          ? `- Vietnamese Caption Text (MUST render verbatim in clean top white header bar, accurate Vietnamese diacritics): "${captionText}"`
          : "",
        `- Camera: ${p.cameraAngle ?? "MEDIUM_SHOT"}`,
        `- Scene: ${p.sceneDescription ?? ""}`,
        p.actionDescription ? `- Action: ${p.actionDescription}` : "",
        p.expressionDescription ? `- Expression: ${p.expressionDescription}` : "",
        `- Background: ${p.background || "Pure white minimal background"}`,
        `- Characters: ${charList}`,
      ]
        .filter(Boolean)
        .join("\n");

      const firstTurnRules = includeTextInImage
        ? [
            "- Aspect ratio: Vertical 4:5 portrait.",
            "- Reserve a clean pure-white header strip at the top (~18% height) and render the exact Vietnamese Caption Text cleanly in dark ink with 100% accurate Vietnamese diacritics.",
            "- No speech bubbles, no watermarks, no extra text inside the illustration.",
            "- Keep character faces, hairstyles, proportions, and outfits 100% consistent across all panels.",
          ]
        : [
            "- Aspect ratio: Vertical 4:5 portrait.",
            "- Fill the entire frame edge-to-edge with the scene illustration (do NOT add extra blank white borders or empty top margin — captions are added separately).",
            "- STRICTLY NO TEXT, NO LETTERS, NO SPEECH BUBBLES, NO CAPTIONS, NO WATERMARKS.",
            "- Keep character faces, hairstyles, proportions, and outfits 100% consistent across all panels.",
          ];

      const followUpRule = includeTextInImage
        ? "- Rules: Vertical 4:5 portrait, keep the exact same top white header bar layout & font style as Panel #1, render the Vietnamese Caption Text verbatim with accurate diacritics, no speech bubbles or watermarks."
        : "- Rules: Vertical 4:5 portrait, full-bleed edge-to-edge illustration (no extra blank white top margin or outer border), STRICTLY NO TEXT, NO SPEECH BUBBLES.";

      const turnPrompt =
        idx === 0
          ? [
              `We will create a consistent ${version.panels.length}-panel vertical comic series titled "${version.comic.title}".`,
              `ART STYLE: ${artStyle.basePrompt}`,
              "STRICT RULES FOR ALL PANELS:",
              ...firstTurnRules,
              "",
              "LOCKED CHARACTERS:",
              ...characterLines,
              "",
              `NOW GENERATE ONLY PANEL #${p.panelNumber}:`,
              sceneBlock,
            ].join("\n")
          : [
              `Now generate ONLY Panel #${p.panelNumber} in the exact same art style and character design as Panel #1:`,
              sceneBlock,
              followUpRule,
            ].join("\n");

      return {
        panelId: p.id,
        panelNumber: p.panelNumber,
        narration: p.narration ?? "",
        turnPrompt,
      };
    });

    const apiPort = Number(process.env.API_PORT ?? process.env.PORT ?? 4000);
    const publicBase = (
      process.env.PUBLIC_API_URL ??
      process.env.RENDER_EXTERNAL_URL ??
      ""
    )
      .trim()
      .replace(/\/+$/, "");
    const apiBaseUrl = publicBase
      ? publicBase.endsWith("/api/v1")
        ? publicBase
        : `${publicBase}/api/v1`
      : `http://localhost:${apiPort}/api/v1`;

    return {
      jobVersion: "1.0",
      apiBaseUrl,
      comicId,
      comicTitle: version.comic.title,
      versionId,
      versionNumber: version.versionNumber,
      artStyleName: artStyle.name,
      styleReferenceUrl: hasStyleRef
        ? `${apiBaseUrl}/art-styles/${artStyle.id}/style-reference/content`
        : null,
      pacing: {
        beforeSubmitDelayMs: [800, 1500] as [number, number],
        betweenPanelsDelayMs: [6000, 10000] as [number, number],
        generationTimeoutMs: 90000,
      },
      panels,
    };
  }

  async uploadPanelAsset(panelId: string, rawBody: unknown) {
    const parsed = UploadPanelAssetSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu upload ảnh không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const panel = await this.prisma.panel.findUnique({
      where: { id: panelId },
      include: {
        comicVersion: true,
      },
    });
    if (!panel) {
      throw new NotFoundException(`Panel "${panelId}" not found`);
    }

    const rawBase64 = parsed.data.imageBase64
      .trim()
      .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");

    let rawBuffer: Buffer;
    try {
      rawBuffer = Buffer.from(rawBase64, "base64");
    } catch {
      throw new BadRequestException("Chuỗi base64 ảnh không hợp lệ");
    }

    if (rawBuffer.length === 0) {
      throw new BadRequestException("File ảnh rỗng");
    }
    if (rawBuffer.length > MAX_IMAGE_BYTES) {
      throw new BadRequestException("Ảnh vượt quá giới hạn 10MB");
    }

    let pngBuffer: Buffer;
    try {
      pngBuffer = await sharp(rawBuffer).png().toBuffer();
    } catch {
      throw new BadRequestException(
        "File tải lên không phải ảnh hợp lệ (hỗ trợ PNG, JPG, WebP)",
      );
    }

    const relativeKey = `panels/${panel.comicVersion.comicId}/v${panel.comicVersion.versionNumber}/panel-${panel.panelNumber}-manual-${randomUUID()}.png`;
    const stored = await this.storage.saveImageBuffer(
      relativeKey,
      pngBuffer,
      "image/png",
    );

    const asset = await this.prisma.$transaction(async (tx) => {
      await tx.asset.updateMany({
        where: { panelId: panel.id, type: "PANEL_IMAGE" },
        data: { isSelected: false },
      });

      const created = await tx.asset.create({
        data: {
          panelId: panel.id,
          type: "PANEL_IMAGE",
          storageKey: stored.storageKey,
          mimeType: stored.mimeType,
          width: stored.width,
          height: stored.height,
          fileSize: stored.fileSize,
          checksum: stored.checksum,
          isSelected: true,
          metadata: {
            provider: "manual-upload",
            modelName: "user-upload",
            originalFileName: parsed.data.fileName ?? null,
            uploadedAt: new Date().toISOString(),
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

      await tx.panel.update({
        where: { id: panel.id },
        data: { status: "GENERATED" },
      });

      return created;
    });

    return {
      panelId: panel.id,
      asset: {
        id: asset.id,
        type: asset.type,
        storageKey: asset.storageKey,
        mimeType: asset.mimeType,
        width: asset.width,
        height: asset.height,
        isSelected: asset.isSelected,
        metadata: asset.metadata,
        createdAt: asset.createdAt,
      },
    };
  }
}
