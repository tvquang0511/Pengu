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
