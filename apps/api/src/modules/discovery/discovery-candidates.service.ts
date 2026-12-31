import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../database/prisma.service.js";
import { StoryAdaptationQueueService } from "../../queue/story-adaptation-queue.service.js";
import { StoryScoringQueueService } from "../../queue/story-scoring-queue.service.js";
import { CandidateDecisionSchema } from "../../schemas/index.js";
import { AiService } from "../ai/ai.service.js";
import { computeHeuristicDirectionRecommendations } from "../comics/directions/direction-recommender.util.js";
import { STORY_LOCALIZATION_PROMPT_VERSION } from "../ai/prompts/story-localization.prompt.js";
import {
  cleanUrl,
  computeContentHash,
  fetchAndExtractArticle,
} from "./engine/index.js";
import {
  assertLocalizationAllowed,
  resolveCandidateLocalizationState,
  type CandidateLocalizationMetadata,
} from "./localization-state.util.js";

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

const RunCandidateLocalizationSchema = z.object({
  targetLanguage: z.literal("vi").optional().default("vi"),
  provider: z
    .enum(["auto", "gemini", "openai", "fallback"])
    .optional()
    .default("auto"),
  confirmRights: z.boolean().optional(),
  forceRetranslate: z.boolean().optional(),
});

const PatchCandidateLocalizationSchema = z.object({
  title: z.string().min(2).max(500).optional(),
  text: z.string().min(20).max(24000).optional(),
  culturalNotes: z.string().max(600).optional(),
  activeVersion: z.enum(["source", "translation"]).optional(),
  rightsStatus: z.enum(["UNKNOWN", "AUTHORIZED", "NOT_ALLOWED"]).optional(),
});

@Injectable()
export class DiscoveryCandidatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scoringQueue: StoryScoringQueueService,
    private readonly adaptationQueue: StoryAdaptationQueueService,
    @Optional() private readonly aiService?: AiService,
  ) {}

  async listCandidates(params: {
    minScore?: number;
    maxScore?: number;
    decision?: string;
    search?: string;
    category?: string;
    sourceName?: string;
    olderThanDays?: number;
    maxChars?: number;
    unscoredOnly?: boolean;
    hasComic?: "yes" | "no";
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

    const olderCutoffMs =
      typeof params.olderThanDays === "number" && params.olderThanDays > 0
        ? Date.now() - params.olderThanDays * 24 * 60 * 60 * 1000
        : null;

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

      const rawScore = discovery.score?.overallScore;
      const hasScore = typeof rawScore === "number";

      if (params.unscoredOnly && hasScore) {
        return false;
      }

      if (typeof params.minScore === "number" && params.minScore > 0) {
        const overall = hasScore ? rawScore : 0;
        if (overall < params.minScore) {
          return false;
        }
      }

      if (typeof params.maxScore === "number" && params.maxScore > 0) {
        if (!hasScore || rawScore > params.maxScore) {
          return false;
        }
      }

      if (olderCutoffMs !== null && story.createdAt.getTime() > olderCutoffMs) {
        return false;
      }

      if (typeof params.maxChars === "number" && params.maxChars > 0) {
        const len = (story.originalText ?? "").trim().length;
        if (len > params.maxChars) {
          return false;
        }
      }

      if (params.hasComic === "yes" && story.comics.length === 0) {
        return false;
      }
      if (params.hasComic === "no" && story.comics.length > 0) {
        return false;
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

    return filtered
      .sort((a, b) => {
        const scoreA =
          ((a.metadata as any)?.discovery?.score?.overallScore as number) ?? -1;
        const scoreB =
          ((b.metadata as any)?.discovery?.score?.overallScore as number) ?? -1;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return b.createdAt.getTime() - a.createdAt.getTime();
      })
      .map((story) => {
        const meta = (story.metadata as Record<string, any> | null) ?? {};
        const disc = meta.discovery ?? {};
        const existingRecs = disc.score?.directionRecommendations;
        const recommendations =
          Array.isArray(existingRecs) && existingRecs.length > 0
            ? existingRecs
            : computeHeuristicDirectionRecommendations({
                title: story.title,
                originalText: story.originalText,
                sourceName: disc.sourceName ?? story.sourceTitle,
              });
        return {
          ...story,
          metadata: {
            ...meta,
            directionRecommendations: recommendations,
          },
        };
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

  /**
   * Safe bulk cleanup by filter rules (supports dryRun preview).
   * Automatically protects bookmarked candidates and candidates already linked to comics.
   */
  async purgeCandidates(rawBody: unknown) {
    const schema = z.object({
      dryRun: z.boolean().optional().default(true),
      includeRejected: z.boolean().optional().default(false),
      maxScore: z.number().min(1).max(100).optional(),
      olderThanDays: z.number().int().min(1).max(365).optional(),
      maxChars: z.number().int().min(50).max(5000).optional(),
      sourceName: z.string().max(150).optional(),
      unscoredOnly: z.boolean().optional().default(false),
      protectBookmarked: z.boolean().optional().default(true),
    });

    const parsed = schema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Tham số dọn dẹp không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const hasAnyRule =
      dto.includeRejected ||
      dto.maxScore !== undefined ||
      dto.olderThanDays !== undefined ||
      dto.maxChars !== undefined ||
      (dto.sourceName && dto.sourceName !== "ALL") ||
      dto.unscoredOnly;

    if (!hasAnyRule) {
      throw new BadRequestException(
        "Vui lòng chọn ít nhất 1 tiêu chí dọn dẹp (VD: Đã loại, Điểm thấp, Cũ hơn X ngày, Nguồn...).",
      );
    }

    const stories = await this.prisma.story.findMany({
      include: { comics: { select: { id: true } } },
      orderBy: { createdAt: "asc" },
    });

    const olderCutoffMs = dto.olderThanDays
      ? Date.now() - dto.olderThanDays * 24 * 60 * 60 * 1000
      : null;

    const deletable: Array<{ id: string; title: string }> = [];
    let protectedCount = 0;

    for (const story of stories) {
      const meta = (story.metadata as Record<string, any> | null) ?? {};
      const disc = meta.discovery;
      if (!disc?.isCandidate) continue;

      const decision = String(disc.decision ?? "PENDING");
      const rawScore = disc.score?.overallScore;
      const hasScore = typeof rawScore === "number";
      const textLen = (story.originalText ?? "").trim().length;

      // Match ANY of the selected cleanup rules (union of junk rules), scoped by sourceName if provided
      if (
        dto.sourceName &&
        dto.sourceName !== "ALL" &&
        disc.sourceName !== dto.sourceName
      ) {
        continue;
      }

      const ruleMatches: boolean[] = [];
      if (dto.includeRejected) ruleMatches.push(decision === "REJECTED");
      if (dto.maxScore !== undefined) {
        ruleMatches.push(
          decision === "PENDING" && hasScore && rawScore <= dto.maxScore,
        );
      }
      if (olderCutoffMs !== null) {
        ruleMatches.push(
          decision === "PENDING" && story.createdAt.getTime() < olderCutoffMs,
        );
      }
      if (dto.maxChars !== undefined) {
        ruleMatches.push(decision === "PENDING" && textLen <= dto.maxChars);
      }
      if (dto.unscoredOnly) {
        ruleMatches.push(decision === "PENDING" && !hasScore);
      }

      // If only sourceName was selected with no sub-rule, match PENDING/REJECTED from that source
      const matched =
        ruleMatches.length > 0
          ? ruleMatches.some(Boolean)
          : decision !== "APPROVED";

      if (!matched) continue;

      // Safety protections
      const isProtected =
        story.comics.length > 0 ||
        (dto.protectBookmarked && Boolean(disc.isBookmarked));

      if (isProtected) {
        protectedCount += 1;
        continue;
      }

      deletable.push({ id: story.id, title: story.title });
    }

    let deletedCount = 0;
    if (!dto.dryRun && deletable.length > 0) {
      const res = await this.prisma.story.deleteMany({
        where: { id: { in: deletable.map((d) => d.id) } },
      });
      deletedCount = res.count;
    }

    return {
      dryRun: dto.dryRun,
      matchedCount: deletable.length,
      protectedCount,
      deletedCount,
      sampleTitles: deletable.slice(0, 6).map((d) => d.title),
    };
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

  async getLocalizationPrompt(storyId: string) {
    if (!this.aiService) {
      throw new BadRequestException("AiService is not available");
    }
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }
    const state = resolveCandidateLocalizationState(story);
    const prompt = this.aiService.buildManualLocalizationPrompt({
      title: state.source.title,
      originalText: state.source.text,
      sourceName: story.sourceTitle,
      sourceLanguage: state.source.language,
    });
    return {
      storyId,
      sourceLanguage: state.source.language,
      prompt,
    };
  }

  async localizeCandidate(storyId: string, rawBody: unknown) {
    if (!this.aiService) {
      throw new BadRequestException("AiService is not available");
    }
    const parsed = RunCandidateLocalizationSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Payload chuyển ngữ không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }

    const state = resolveCandidateLocalizationState(story);
    if (state.status === "RUNNING") {
      throw new ConflictException(
        "Câu chuyện này đang trong quá trình chuyển ngữ, vui lòng đợi hoàn tất.",
      );
    }

    const nextRights = assertLocalizationAllowed(state, dto.confirmRights);
    if (!state.source.text.trim()) {
      throw new BadRequestException(
        "Câu chuyện chưa có nội dung gốc để chuyển ngữ.",
      );
    }

    if (
      state.translation?.editedAt &&
      !dto.forceRetranslate
    ) {
      throw new ConflictException(
        "Bản dịch hiện tại đã được biên tập thủ công. Truyền forceRetranslate=true nếu bạn chắc chắn muốn dịch lại (bản sửa tay sẽ được lưu vào lịch sử).",
      );
    }

    const beforeMeta = (story.metadata as Record<string, any> | null) ?? {};
    await this.prisma.story.update({
      where: { id: storyId },
      data: {
        metadata: {
          ...beforeMeta,
          discovery: {
            ...(beforeMeta.discovery ?? {}),
            localization: {
              ...state,
              rightsStatus: nextRights,
              status: "RUNNING",
              error: null,
            },
          },
        } as any,
      },
    });

    try {
      const localized = await this.aiService.localizeStory(
        {
          title: state.source.title,
          originalText: state.source.text,
          sourceName: story.sourceTitle,
          sourceLanguage: state.source.language,
        },
        dto.provider,
        { rejectFallback: true },
      );

      const latest = await this.prisma.story.findUnique({
        where: { id: storyId },
      });
      const latestMeta = (latest?.metadata as Record<string, any> | null) ?? {};
      const latestDisc = latestMeta.discovery ?? {};

      const history = [...(state.history ?? [])];
      if (state.translation) {
        history.unshift({
          title: state.translation.title,
          text: state.translation.text,
          culturalNotes: state.translation.culturalNotes,
          provider: state.translation.provider,
          translatedAt: state.translation.translatedAt,
        });
      }

      const nextLocalization: CandidateLocalizationMetadata = {
        status: "COMPLETED",
        source: state.source,
        translation: {
          title: localized.result.title,
          text: localized.result.localizedText,
          language: "vi",
          culturalNotes: localized.result.culturalNotes,
          provider: localized.telemetry.provider,
          model: localized.telemetry.model,
          promptVersion:
            localized.telemetry.promptVersion ||
            STORY_LOCALIZATION_PROMPT_VERSION,
          sourceHash: computeContentHash(state.source.text),
          translatedAt: new Date().toISOString(),
        },
        history: history.slice(0, 3),
        // Do NOT auto-overwrite active content: editor decides when to apply translation
        activeVersion: state.activeVersion,
        rightsStatus: nextRights,
        scoreStale:
          state.activeVersion === "translation" && Boolean(latestDisc.score),
        isOutdated: false,
        error: null,
      };

      const shouldSyncActiveFields = state.activeVersion === "translation";

      return await this.prisma.story.update({
        where: { id: storyId },
        data: {
          ...(shouldSyncActiveFields
            ? {
                title: localized.result.title.slice(0, 500),
                originalText: localized.result.localizedText,
                language: "vi",
              }
            : {}),
          metadata: {
            ...latestMeta,
            discovery: {
              ...latestDisc,
              localization: nextLocalization,
            },
          } as any,
        },
      });
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : "Chuyển ngữ thất bại";
      const latest = await this.prisma.story.findUnique({
        where: { id: storyId },
      });
      const latestMeta = (latest?.metadata as Record<string, any> | null) ?? {};
      const latestDisc = latestMeta.discovery ?? {};

      await this.prisma.story.update({
        where: { id: storyId },
        data: {
          metadata: {
            ...latestMeta,
            discovery: {
              ...latestDisc,
              localization: {
                ...state,
                rightsStatus: nextRights,
                status: "FAILED",
                error: errMsg,
              },
            },
          } as any,
        },
      });

      throw new BadRequestException(errMsg);
    }
  }

  async updateCandidateLocalization(storyId: string, rawBody: unknown) {
    const parsed = PatchCandidateLocalizationSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Payload cập nhật bản dịch không hợp lệ",
        issues: parsed.error.issues,
      });
    }

    const dto = parsed.data;
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story) {
      throw new NotFoundException(`Story "${storyId}" not found`);
    }

    const currentMeta = (story.metadata as Record<string, any> | null) ?? {};
    const currentDisc = currentMeta.discovery ?? {};
    const state = resolveCandidateLocalizationState(story);

    const nextRights = dto.rightsStatus ?? state.rightsStatus;
    let nextTranslation = state.translation ? { ...state.translation } : undefined;

    if (
      dto.title !== undefined ||
      dto.text !== undefined ||
      dto.culturalNotes !== undefined
    ) {
      const nowIso = new Date().toISOString();
      nextTranslation = {
        title: (dto.title ?? nextTranslation?.title ?? state.source.title).trim(),
        text: (dto.text ?? nextTranslation?.text ?? "").trim(),
        language: "vi",
        culturalNotes:
          dto.culturalNotes !== undefined
            ? dto.culturalNotes.trim() || undefined
            : nextTranslation?.culturalNotes,
        provider: nextTranslation?.provider ?? "manual",
        model: nextTranslation?.model,
        promptVersion:
          nextTranslation?.promptVersion ?? STORY_LOCALIZATION_PROMPT_VERSION,
        sourceHash: computeContentHash(state.source.text),
        translatedAt: nextTranslation?.translatedAt ?? nowIso,
        editedAt: nowIso,
      };
      if (!nextTranslation.text) {
        throw new BadRequestException(
          "Nội dung bản dịch tiếng Việt không được để trống.",
        );
      }
    }

    const nextActiveVersion = dto.activeVersion ?? state.activeVersion;
    if (nextActiveVersion === "translation" && !nextTranslation) {
      throw new BadRequestException(
        "Chưa có bản dịch tiếng Việt để chọn làm phiên bản đang dùng.",
      );
    }

    const activeVersionChanged = nextActiveVersion !== state.activeVersion;
    const activeEdited =
      nextActiveVersion === "translation" &&
      (dto.title !== undefined || dto.text !== undefined);
    const hasExistingScore = Boolean(currentDisc.score);
    const nextScoreStale =
      hasExistingScore && (activeVersionChanged || activeEdited)
        ? true
        : Boolean(state.scoreStale);

    const nextStatus = nextTranslation ? "COMPLETED" : state.status;

    const nextLocalization: CandidateLocalizationMetadata = {
      ...state,
      status: nextStatus,
      translation: nextTranslation,
      activeVersion: nextActiveVersion,
      rightsStatus: nextRights,
      scoreStale: nextScoreStale,
      isOutdated: false,
      error: null,
    };

    const nextStoryFields =
      nextActiveVersion === "translation" && nextTranslation
        ? {
            title: nextTranslation.title.slice(0, 500),
            originalText: nextTranslation.text,
            language: "vi",
          }
        : {
            title: state.source.title.slice(0, 500),
            originalText: state.source.text,
            language: state.source.language,
          };

    return this.prisma.story.update({
      where: { id: storyId },
      data: {
        ...nextStoryFields,
        metadata: {
          ...currentMeta,
          discovery: {
            ...currentDisc,
            contentHash: computeContentHash(nextStoryFields.originalText),
            localization: nextLocalization,
          },
        } as any,
      },
    });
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
