import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { StorageService } from "../../core/storage/storage.service.js";
import { PrismaService } from "../../database/prisma.service.js";

const MAX_STYLE_REF_BYTES = 10 * 1024 * 1024;

const UploadStyleRefSchema = z.object({
  imageBase64: z.string().min(20, "imageBase64 is required"),
  fileName: z.string().max(255).optional(),
});

const CreateArtStyleSchema = z.object({
  name: z.string().min(2).max(255),
  slug: z
    .string()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, "slug chỉ gồm chữ thường, số và dấu gạch ngang"),
  description: z.string().optional(),
  basePrompt: z.string().min(10),
  negativePrompt: z.string().optional(),
  colorPalette: z.record(z.string(), z.unknown()).optional().default({}),
  visualRules: z.record(z.string(), z.unknown()).optional().default({}),
  isDefault: z.boolean().optional().default(false),
});

const UpdateArtStyleSchema = z.object({
  name: z.string().min(2).max(255).optional(),
  description: z.string().optional(),
  basePrompt: z.string().min(10).optional(),
  negativePrompt: z.string().optional(),
  colorPalette: z.record(z.string(), z.unknown()).optional(),
  visualRules: z.record(z.string(), z.unknown()).optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

@Injectable()
export class ArtStylesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly storage?: StorageService,
  ) {}

  async findAllActive() {
    await this.prisma.ensureDefaultArtStyle();
    return this.prisma.artStyle.findMany({
      where: { isActive: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });
  }

  async resolveForComic(artStyleId?: string) {
    let artStyle = artStyleId
      ? await this.prisma.artStyle.findUnique({ where: { id: artStyleId } })
      : await this.prisma.artStyle.findFirst({
          where: { isDefault: true, isActive: true },
        });

    if (!artStyle && !artStyleId) {
      await this.prisma.ensureDefaultArtStyle();
      artStyle = await this.prisma.artStyle.findFirst({
        where: { isActive: true },
      });
    }

    if (!artStyle) {
      throw new NotFoundException(
        artStyleId
          ? `ArtStyle with ID "${artStyleId}" not found`
          : "No active ArtStyle available",
      );
    }

    return artStyle;
  }

  async create(rawBody: unknown) {
    const parsed = CreateArtStyleSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid ArtStyle payload",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    if (dto.isDefault) {
      await this.prisma.artStyle.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    return this.prisma.artStyle.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        description: dto.description ?? null,
        basePrompt: dto.basePrompt,
        negativePrompt: dto.negativePrompt ?? null,
        colorPalette: dto.colorPalette as any,
        visualRules: dto.visualRules as any,
        isDefault: dto.isDefault,
        isActive: true,
      },
    });
  }

  async update(id: string, rawBody: unknown) {
    const parsed = UpdateArtStyleSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid ArtStyle update payload",
        issues: parsed.error.issues,
      });
    }

    const existing = await this.prisma.artStyle.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`ArtStyle "${id}" not found`);
    }

    const dto = parsed.data;
    if (dto.isDefault) {
      await this.prisma.artStyle.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    return this.prisma.artStyle.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.basePrompt !== undefined ? { basePrompt: dto.basePrompt } : {}),
        ...(dto.negativePrompt !== undefined
          ? { negativePrompt: dto.negativePrompt }
          : {}),
        ...(dto.colorPalette !== undefined
          ? { colorPalette: dto.colorPalette as any }
          : {}),
        ...(dto.visualRules !== undefined
          ? { visualRules: dto.visualRules as any }
          : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async uploadStyleReference(id: string, rawBody: unknown) {
    if (!this.storage) {
      throw new BadRequestException("StorageService is not available");
    }

    const parsed = UploadStyleRefSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Dữ liệu ảnh mẫu phong cách không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const artStyle = await this.prisma.artStyle.findUnique({ where: { id } });
    if (!artStyle) {
      throw new NotFoundException(`ArtStyle "${id}" not found`);
    }

    const rawBase64 = parsed.data.imageBase64
      .trim()
      .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
    const rawBuffer = Buffer.from(rawBase64, "base64");

    if (rawBuffer.length === 0 || rawBuffer.length > MAX_STYLE_REF_BYTES) {
      throw new BadRequestException(
        "Kích thước ảnh mẫu phải > 0 và tối đa 10MB",
      );
    }

    const pngBuffer = await sharp(rawBuffer).png().toBuffer();
    const storageKey = `art-styles/${id}/style-ref-${randomUUID()}.png`;
    const stored = await this.storage.saveImageBuffer(
      storageKey,
      pngBuffer,
      "image/png",
    );

    const existingRules =
      (artStyle.visualRules as Record<string, unknown> | null) ?? {};
    const oldKey = existingRules.styleReferenceStorageKey;

    const updated = await this.prisma.artStyle.update({
      where: { id },
      data: {
        visualRules: {
          ...existingRules,
          styleReferenceStorageKey: stored.storageKey,
          styleReferenceUpdatedAt: new Date().toISOString(),
        } as any,
      },
    });

    if (typeof oldKey === "string" && oldKey && oldKey !== stored.storageKey) {
      await this.storage.deleteFile(oldKey).catch(() => undefined);
    }

    return {
      artStyleId: updated.id,
      styleReferenceStorageKey: stored.storageKey,
      width: stored.width,
      height: stored.height,
    };
  }

  async deleteStyleReference(id: string) {
    const artStyle = await this.prisma.artStyle.findUnique({ where: { id } });
    if (!artStyle) {
      throw new NotFoundException(`ArtStyle "${id}" not found`);
    }

    const existingRules =
      (artStyle.visualRules as Record<string, unknown> | null) ?? {};
    const oldKey = existingRules.styleReferenceStorageKey;
    const nextRules = { ...existingRules };
    delete nextRules.styleReferenceStorageKey;
    delete nextRules.styleReferenceUpdatedAt;

    await this.prisma.artStyle.update({
      where: { id },
      data: { visualRules: nextRules as any },
    });

    if (typeof oldKey === "string" && oldKey && this.storage) {
      await this.storage.deleteFile(oldKey).catch(() => undefined);
    }

    return { artStyleId: id, removed: true };
  }

  async getStyleReferenceContent(id: string) {
    if (!this.storage) {
      throw new NotFoundException("StorageService is not available");
    }

    const artStyle = await this.prisma.artStyle.findUnique({ where: { id } });
    if (!artStyle) {
      throw new NotFoundException(`ArtStyle "${id}" not found`);
    }

    const rules =
      (artStyle.visualRules as Record<string, unknown> | null) ?? {};
    const key = rules.styleReferenceStorageKey;
    if (typeof key !== "string" || !key) {
      throw new NotFoundException(
        `ArtStyle "${id}" chưa có ảnh mẫu phong cách`,
      );
    }

    const publicUrl = this.storage.getPublicUrl(key);
    if (publicUrl) {
      return { publicUrl, buffer: null as Buffer | null };
    }

    const buffer = await this.storage.readFileBuffer(key);
    return { publicUrl: null as string | null, buffer };
  }
}
