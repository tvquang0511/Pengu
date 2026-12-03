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

  async getVersionBatchPrompt(comicId: string, versionId: string) {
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

    const masterPrompt = [
      `You are an expert 2D webcomic illustrator. We will generate a consistent ${version.panels.length}-panel comic series for "${version.comic.title}".`,
      "",
      "## 1. LOCKED ART STYLE (Keep 100% identical across ALL panels)",
      artStyle.basePrompt,
      "",
      "## 2. STRICT RULES (DO NOT VIOLATE)",
      "- Aspect ratio: Vertical 4:5 (portrait) on a PURE SOLID WHITE (#FFFFFF) background.",
      "- Leave ~22% clean empty white space at the TOP of the frame (so I can add Vietnamese caption boxes later).",
      "- STRICTLY NO TEXT, NO LETTERS, NO SPEECH BUBBLES, NO CAPTIONS, NO WATERMARKS anywhere inside the image.",
      "- Keep character faces, hairstyles, proportions, and outfits 100% consistent across every single panel.",
      "- Wholesome, safe-for-work emotional storytelling illustration.",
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
      masterPrompt,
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
