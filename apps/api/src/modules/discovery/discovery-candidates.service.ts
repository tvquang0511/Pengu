import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../database/prisma.service.js";
import { StoryAdaptationQueueService } from "../../queue/story-adaptation-queue.service.js";
import { StoryScoringQueueService } from "../../queue/story-scoring-queue.service.js";
import { CandidateDecisionSchema } from "../../schemas/index.js";
import {
  cleanUrl,
  computeContentHash,
  fetchAndExtractArticle,
} from "./engine/index.js";

const UpdateCandidateSchema = z.object({
  title: z.string().min(1).max(500).optional(),
  originalText: z.string().min(1).max(12000).optional(),
  isBookmarked: z.boolean().optional(),
  editorNote: z.string().max(1000).optional(),
});

const BulkCandidateActionSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum(["APPROVE", "REJECT", "DELETE", "RESCORE"]),
  autoAdapt: z.boolean().optional().default(true),
});

const CreateManualCandidateSchema = z.object({
  title: z.string().min(2).max(500),
  originalText: z.string().min(20).max(12000),
  sourceUrl: z.string().url().optional().or(z.literal("")),
  sourceName: z.string().max(150).optional().default("Nhập thủ công"),
  category: z.string().max(80).optional().default("tinh-yeu"),
  autoScore: z.boolean().optional().default(true),
});

@Injectable()
export class DiscoveryCandidatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scoringQueue: StoryScoringQueueService,
    private readonly adaptationQueue: StoryAdaptationQueueService,
  ) {}

  async listCandidates(params: {
    minScore?: number;
    decision?: string;
    search?: string;
    category?: string;
    sourceName?: string;
  }) {
    const stories = await this.prisma.story.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        characters: true,
        comics: {
          select: { id: true, title: true, status: true },
        },
      },
    });

    const filtered = stories.filter((story) => {
      const meta = (story.metadata as Record<string, any> | null) ?? {};
      const discovery = meta.discovery;
      if (!discovery?.isCandidate) {
        return false;
      }

      if (
        params.decision &&
        params.decision !== "ALL" &&
        discovery.decision !== params.decision
      ) {
        return false;
      }

      if (
        params.category &&
        params.category !== "ALL" &&
        discovery.category !== params.category
      ) {
        return false;
      }

      if (
        params.sourceName &&
        params.sourceName !== "ALL" &&
        discovery.sourceName !== params.sourceName
      ) {
        return false;
      }

      if (typeof params.minScore === "number" && params.minScore > 0) {
        const overall = discovery.score?.overallScore ?? 0;
        if (overall < params.minScore) {
          return false;
        }
      }

      if (params.search && params.search.trim().length > 0) {
        const q = params.search.trim().toLowerCase();
        const hay =
          `${story.title} ${story.originalText ?? ""} ${story.sourceTitle ?? ""}`.toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }

      return true;
    });

    return filtered.sort((a, b) => {
      const scoreA =
        ((a.metadata as any)?.discovery?.score?.overallScore as number) ?? -1;
      const scoreB =
        ((b.metadata as any)?.discovery?.score?.overallScore as number) ?? -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  }

  async createManualCandidate(rawBody: unknown) {
    const parsed = CreateManualCandidateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid manual story payload",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const normalizedUrl = cleanUrl(dto.sourceUrl || null);
    const contentHash = computeContentHash(dto.originalText);

    const story = await this.prisma.story.create({
      data: {
        title: dto.title.trim(),
        originalText: dto.originalText.trim(),
        sourceUrl: normalizedUrl,
        sourceTitle: dto.sourceName,
        language: "vi",
        status: "DRAFT",
        metadata: {
          discovery: {
            isCandidate: true,
            sourceType: "manual",
            sourceName: dto.sourceName,
            category: dto.category,
            cleanUrl: normalizedUrl,
            contentHash,
            extractor: "manual",
            scoringStatus: dto.autoScore ? "QUEUED" : "IDLE",
            decision: "PENDING",
            isBookmarked: false,
            collectedAt: new Date().toISOString(),
          },
        } as any,
      },
    });

    if (dto.autoScore) {
      await this.scoringQueue.enqueue(story.id, "auto");
    }

    return story;
  }

  async updateCandidate(storyId: string, rawBody: unknown) {
    const parsed = UpdateCandidateSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid candidate update payload",
        issues: parsed.error.issues,
      });
    }

    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }

    const dto = parsed.data;
    const currentMeta = (story.metadata as Record<string, any> | null) ?? {};
    const currentDiscovery = currentMeta.discovery ?? {};

    return this.prisma.story.update({
      where: { id: storyId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.originalText !== undefined
          ? { originalText: dto.originalText.trim() }
          : {}),
        metadata: {
          ...currentMeta,
          discovery: {
            ...currentDiscovery,
            ...(dto.originalText !== undefined
              ? { contentHash: computeContentHash(dto.originalText.trim()) }
              : {}),
            ...(dto.isBookmarked !== undefined
              ? { isBookmarked: dto.isBookmarked }
              : {}),
            ...(dto.editorNote !== undefined
              ? { editorNote: dto.editorNote }
              : {}),
          },
        } as any,
      },
    });
  }

  async deleteCandidate(storyId: string) {
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
      include: { comics: { select: { id: true } } },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }
    if (story.comics.length > 0) {
      throw new ConflictException(
        "Không thể xóa vĩnh viễn vì câu chuyện này đã có Comic liên kết.",
      );
    }

    await this.prisma.story.delete({ where: { id: storyId } });
    return { deletedId: storyId };
  }

  async reExtractCandidate(storyId: string, forceJina = false) {
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }
    if (!story.sourceUrl) {
      throw new BadRequestException("Story does not have a sourceUrl to re-extract");
    }

    const extracted = await fetchAndExtractArticle(story.sourceUrl, {
      enableJinaFallback: true,
      ...(forceJina
        ? {
            fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
              const urlStr = String(input);
              if (!urlStr.startsWith("https://r.jina.ai/")) {
                return new Response("", { status: 403 });
              }
              return fetch(input, init);
            }) as typeof fetch,
          }
        : {}),
    });

    if (!extracted || extracted.content.length < 80) {
      throw new BadRequestException(
        "Không thể bóc thêm nội dung từ đường dẫn bài gốc.",
      );
    }

    const currentMeta = (story.metadata as Record<string, any> | null) ?? {};
    const currentDiscovery = currentMeta.discovery ?? {};

    return this.prisma.story.update({
      where: { id: storyId },
      data: {
        originalText: extracted.content,
        metadata: {
          ...currentMeta,
          discovery: {
            ...currentDiscovery,
            extractor: extracted.extractor,
            contentHash: computeContentHash(extracted.content),
            reExtractedAt: new Date().toISOString(),
          },
        } as any,
      },
    });
  }

  async bulkAction(rawBody: unknown) {
    const parsed = BulkCandidateActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid bulk action payload",
        issues: parsed.error.issues,
      });
    }

    const { ids, action, autoAdapt } = parsed.data;
    let processedCount = 0;

    if (action === "DELETE") {
      const stories = await this.prisma.story.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          comics: { select: { id: true } },
        },
      });

      const deletableIds = stories
        .filter((s) => s.comics.length === 0)
        .map((s) => s.id);
      const skippedLinkedCount = stories.length - deletableIds.length;

      const deleted =
        deletableIds.length > 0
          ? await this.prisma.story.deleteMany({
              where: { id: { in: deletableIds } },
            })
          : { count: 0 };

      return {
        action,
        processedCount: deleted.count,
        skippedLinkedCount,
      };
    }

    for (const id of ids) {
      try {
        if (action === "APPROVE") {
          await this.decideCandidate(id, { decision: "APPROVED", autoAdapt });
        } else if (action === "REJECT") {
          await this.decideCandidate(id, { decision: "REJECTED", autoAdapt: false });
        } else if (action === "RESCORE") {
          await this.triggerScore(id);
        }
        processedCount++;
      } catch {
        // Continue remaining items in bulk batch
      }
    }

    return { action, processedCount };
  }

  async triggerScore(storyId: string) {
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }

    const currentMeta = (story.metadata as Record<string, any> | null) ?? {};
    await this.prisma.story.update({
      where: { id: storyId },
      data: {
        metadata: {
          ...currentMeta,
          discovery: {
            ...(currentMeta.discovery ?? {}),
            isCandidate: true,
            scoringStatus: "QUEUED",
          },
        } as any,
      },
    });

    await this.scoringQueue.enqueue(storyId, "auto");
    return { storyId, status: "QUEUED" };
  }

  async decideCandidate(storyId: string, rawBody: unknown) {
    const parsed = CandidateDecisionSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid decision payload",
        issues: parsed.error.issues,
      });
    }

    const { decision, autoAdapt } = parsed.data;
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }

    const currentMeta = (story.metadata as Record<string, any> | null) ?? {};
    const currentDiscovery = currentMeta.discovery ?? {};

    const updated = await this.prisma.story.update({
      where: { id: storyId },
      data: {
        status: decision === "REJECTED" ? "ARCHIVED" : "DRAFT",
        metadata: {
          ...currentMeta,
          discovery: {
            ...currentDiscovery,
            decision,
            decidedAt: new Date().toISOString(),
          },
          ...(decision === "APPROVED" && autoAdapt
            ? {
                adaptation: {
                  ...(currentMeta.adaptation ?? {}),
                  adaptationStatus: "QUEUED",
                },
              }
            : {}),
        } as any,
      },
    });

    if (decision === "APPROVED" && autoAdapt) {
      await this.adaptationQueue.enqueue({
        storyId,
        provider: "auto",
        targetPanelCount: 12,
      });
    }

    return updated;
  }
}
