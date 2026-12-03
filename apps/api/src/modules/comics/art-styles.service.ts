import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../database/prisma.service.js";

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
  constructor(private readonly prisma: PrismaService) {}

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
}
