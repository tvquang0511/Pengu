import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { CandidateDecisionSchema } from "@storycanvas/contracts";
import { PrismaService } from "../../database/prisma.service.js";
import { StoryAdaptationQueueService } from "../../queue/story-adaptation-queue.service.js";
import { StoryScoringQueueService } from "../../queue/story-scoring-queue.service.js";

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
