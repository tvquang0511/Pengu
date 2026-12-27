import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service.js";
import { normalizeStoryDirection } from "../comics/directions/index.js";

export interface BrandKitPublicDto {
  id: string;
  ownerId: string;
  name: string;
  tagline: string | null;
  toneOfVoice: string;
  targetAudience: string | null;
  defaultDirection: string;
  defaultArtStyleId: string | null;
  defaultArtStyleName: string | null;
  defaultPanelCount: number;
  watermarkText: string | null;
  hashtagBank: string[];
  defaultFacebookAccountId: string | null;
  defaultFacebookAccountName: string | null;
  defaultInstagramAccountId: string | null;
  defaultInstagramAccountName: string | null;
  postingNotes: string | null;
  isDefault: boolean;
  isVirtual?: boolean;
  createdAt: string;
  updatedAt: string;
}

export const VIRTUAL_DEFAULT_BRAND_KIT: BrandKitPublicDto = {
  id: "virtual-default",
  ownerId: "default",
  name: "Pengu Truyện Tranh (Mặc định)",
  tagline: "Những câu chuyện ngắn chạm cảm xúc mỗi ngày",
  toneOfVoice: "Ấm áp, đồng cảm, đời thường, sâu sắc nhưng không giáo điều",
  targetAudience: "Người trẻ 18–30 tuổi tại Việt Nam",
  defaultDirection: "SYMBOLIC_ABSTRACT",
  defaultArtStyleId: null,
  defaultArtStyleName: null,
  defaultPanelCount: 8,
  watermarkText: "@pengu.truyentranh",
  hashtagBank: ["#pengu", "#truyentranh", "#tamsu", "#chualanh"],
  defaultFacebookAccountId: null,
  defaultFacebookAccountName: null,
  defaultInstagramAccountId: null,
  defaultInstagramAccountName: null,
  postingNotes:
    "Ưu tiên truyện đời thường, tình cảm, gia đình giàu cảm xúc; tránh tin giật gân tiêu cực.",
  isDefault: true,
  isVirtual: true,
  createdAt: new Date(0).toISOString(),
  updatedAt: new Date(0).toISOString(),
};

function normalizeHashtags(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw.map((v) => String(v ?? "").trim())
    : typeof raw === "string"
      ? raw.split(/[\s,\n]+/).map((v) => v.trim())
      : [];

  return Array.from(
    new Set(
      list
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t.replace(/^#+/, "")}`)),
    ),
  ).slice(0, 20);
}

@Injectable()
export class BrandKitsService {
  constructor(private readonly prisma: PrismaService) {}

  private toDto(row: any): BrandKitPublicDto {
    return {
      id: row.id,
      ownerId: row.ownerId,
      name: row.name,
      tagline: row.tagline ?? null,
      toneOfVoice: row.toneOfVoice,
      targetAudience: row.targetAudience ?? null,
      defaultDirection: row.defaultDirection,
      defaultArtStyleId: row.defaultArtStyleId ?? null,
      defaultArtStyleName: row.defaultArtStyle?.name ?? null,
      defaultPanelCount: row.defaultPanelCount,
      watermarkText: row.watermarkText ?? null,
      hashtagBank: Array.isArray(row.hashtagBank)
        ? (row.hashtagBank as string[])
        : [],
      defaultFacebookAccountId: row.defaultFacebookAccountId ?? null,
      defaultFacebookAccountName: row.defaultFacebookAccount?.displayName ?? null,
      defaultInstagramAccountId: row.defaultInstagramAccountId ?? null,
      defaultInstagramAccountName:
        row.defaultInstagramAccount?.displayName ?? null,
      postingNotes: row.postingNotes ?? null,
      isDefault: row.isDefault,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private readonly includeRelations = {
    defaultArtStyle: { select: { name: true } },
    defaultFacebookAccount: { select: { displayName: true } },
    defaultInstagramAccount: { select: { displayName: true } },
  } as const;

  async list(ownerId = "default"): Promise<BrandKitPublicDto[]> {
    const rows = await this.prisma.brandKit.findMany({
      where: { ownerId },
      include: this.includeRelations,
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    });
    return rows.map((r) => this.toDto(r));
  }

  async getDefault(ownerId = "default"): Promise<BrandKitPublicDto> {
    const row = await this.prisma.brandKit.findFirst({
      where: { ownerId },
      include: this.includeRelations,
      orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    });
    return row ? this.toDto(row) : VIRTUAL_DEFAULT_BRAND_KIT;
  }

  async findByIdOrDefault(
    id?: string | null,
    ownerId = "default",
  ): Promise<BrandKitPublicDto> {
    if (id && id !== "virtual-default") {
      const row = await this.prisma.brandKit.findFirst({
        where: { id, ownerId },
        include: this.includeRelations,
      });
      if (row) return this.toDto(row);
    }
    return this.getDefault(ownerId);
  }

  async create(
    payload: {
      name: string;
      tagline?: string | null;
      toneOfVoice?: string;
      targetAudience?: string | null;
      defaultDirection?: string;
      defaultArtStyleId?: string | null;
      defaultPanelCount?: number;
      watermarkText?: string | null;
      hashtagBank?: string[] | string;
      defaultFacebookAccountId?: string | null;
      defaultInstagramAccountId?: string | null;
      postingNotes?: string | null;
      isDefault?: boolean;
    },
    ownerId = "default",
  ): Promise<BrandKitPublicDto> {
    const name = (payload.name ?? "").trim();
    if (!name) {
      throw new BadRequestException("Tên Brand Kit không được để trống.");
    }

    const existingCount = await this.prisma.brandKit.count({
      where: { ownerId },
    });
    const shouldBeDefault = Boolean(payload.isDefault) || existingCount === 0;

    if (shouldBeDefault) {
      await this.prisma.brandKit.updateMany({
        where: { ownerId },
        data: { isDefault: false },
      });
    }

    const created = await this.prisma.brandKit.create({
      data: {
        ownerId,
        name,
        tagline: payload.tagline?.trim() || null,
        toneOfVoice:
          payload.toneOfVoice?.trim() ||
          VIRTUAL_DEFAULT_BRAND_KIT.toneOfVoice,
        targetAudience: payload.targetAudience?.trim() || null,
        defaultDirection: normalizeStoryDirection(payload.defaultDirection),
        defaultArtStyleId: payload.defaultArtStyleId || null,
        defaultPanelCount: Math.min(
          16,
          Math.max(4, Number(payload.defaultPanelCount ?? 8) || 8),
        ),
        watermarkText: payload.watermarkText?.trim() || null,
        hashtagBank: normalizeHashtags(payload.hashtagBank) as any,
        defaultFacebookAccountId: payload.defaultFacebookAccountId || null,
        defaultInstagramAccountId: payload.defaultInstagramAccountId || null,
        postingNotes: payload.postingNotes?.trim() || null,
        isDefault: shouldBeDefault,
      },
      include: this.includeRelations,
    });

    return this.toDto(created);
  }

  async update(
    id: string,
    payload: Partial<{
      name: string;
      tagline: string | null;
      toneOfVoice: string;
      targetAudience: string | null;
      defaultDirection: string;
      defaultArtStyleId: string | null;
      defaultPanelCount: number;
      watermarkText: string | null;
      hashtagBank: string[] | string;
      defaultFacebookAccountId: string | null;
      defaultInstagramAccountId: string | null;
      postingNotes: string | null;
      isDefault: boolean;
    }>,
    ownerId = "default",
  ): Promise<BrandKitPublicDto> {
    const existing = await this.prisma.brandKit.findFirst({
      where: { id, ownerId },
    });
    if (!existing) {
      throw new NotFoundException(`BrandKit "${id}" không tồn tại.`);
    }

    if (payload.isDefault) {
      await this.prisma.brandKit.updateMany({
        where: { ownerId },
        data: { isDefault: false },
      });
    }

    const data: Record<string, unknown> = {};
    if (typeof payload.name === "string" && payload.name.trim()) {
      data.name = payload.name.trim();
    }
    if (payload.tagline !== undefined) {
      data.tagline = payload.tagline?.trim() || null;
    }
    if (typeof payload.toneOfVoice === "string" && payload.toneOfVoice.trim()) {
      data.toneOfVoice = payload.toneOfVoice.trim();
    }
    if (payload.targetAudience !== undefined) {
      data.targetAudience = payload.targetAudience?.trim() || null;
    }
    if (typeof payload.defaultDirection === "string") {
      data.defaultDirection = normalizeStoryDirection(payload.defaultDirection);
    }
    if (payload.defaultArtStyleId !== undefined) {
      data.defaultArtStyleId = payload.defaultArtStyleId || null;
    }
    if (payload.defaultPanelCount !== undefined) {
      data.defaultPanelCount = Math.min(
        16,
        Math.max(4, Number(payload.defaultPanelCount) || 8),
      );
    }
    if (payload.watermarkText !== undefined) {
      data.watermarkText = payload.watermarkText?.trim() || null;
    }
    if (payload.hashtagBank !== undefined) {
      data.hashtagBank = normalizeHashtags(payload.hashtagBank);
    }
    if (payload.defaultFacebookAccountId !== undefined) {
      data.defaultFacebookAccountId = payload.defaultFacebookAccountId || null;
    }
    if (payload.defaultInstagramAccountId !== undefined) {
      data.defaultInstagramAccountId = payload.defaultInstagramAccountId || null;
    }
    if (payload.postingNotes !== undefined) {
      data.postingNotes = payload.postingNotes?.trim() || null;
    }
    if (typeof payload.isDefault === "boolean") {
      data.isDefault = payload.isDefault;
    }

    const updated = await this.prisma.brandKit.update({
      where: { id: existing.id },
      data: data as any,
      include: this.includeRelations,
    });

    return this.toDto(updated);
  }

  async remove(id: string, ownerId = "default") {
    const existing = await this.prisma.brandKit.findFirst({
      where: { id, ownerId },
    });
    if (!existing) {
      throw new NotFoundException(`BrandKit "${id}" không tồn tại.`);
    }
    await this.prisma.brandKit.delete({ where: { id: existing.id } });
    return { deletedId: id };
  }
}
