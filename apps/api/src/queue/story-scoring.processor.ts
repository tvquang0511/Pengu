import { Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { PrismaService } from "../database/prisma.service.js";
import { AiService } from "../modules/ai/ai.service.js";
import { BULLMQ_WORKER_OPTIONS } from "./bullmq.config.js";
import type { ScoreStoryJobPayload } from "./story-scoring-queue.service.js";

@Processor("story-scoring", BULLMQ_WORKER_OPTIONS)
export class StoryScoringProcessor extends WorkerHost {
  private readonly logger = new Logger(StoryScoringProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
  ) {
    super();
  }

  async process(job: Job<ScoreStoryJobPayload>): Promise<unknown> {
    const { storyId, provider = "auto" } = job.data;
    this.logger.log(`Scoring candidate story ${storyId} (job=${job.id})`);

    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });

    if (!story) {
      throw new Error(`Story "${storyId}" not found`);
    }

    const currentMeta =
      (story.metadata as Record<string, any> | null) ?? {};
    const currentDiscovery = currentMeta.discovery ?? {};

    await this.prisma.story.update({
      where: { id: storyId },
      data: {
        metadata: {
          ...currentMeta,
          discovery: {
            ...currentDiscovery,
            scoringStatus: "RUNNING",
            error: null,
          },
        } as any,
      },
    });

    try {
      let effectiveTitle = story.title;
      let effectiveText = story.originalText ?? story.title;
      let effectiveLanguage = story.language;
      let localizationPatch: Record<string, unknown> = {};

      const needsLocalization =
        Boolean(currentDiscovery.localizeToVi) &&
        currentDiscovery.localizationStatus !== "COMPLETED" &&
        story.language !== "vi";

      if (needsLocalization) {
        const rawTitle =
          (currentDiscovery.rawOriginalTitle as string | undefined) ??
          story.title;
        const rawText =
          (currentDiscovery.rawOriginalText as string | undefined) ??
          story.originalText ??
          story.title;

        const localized = await this.aiService.localizeStory(
          {
            title: rawTitle,
            originalText: rawText,
            sourceName: story.sourceTitle,
            sourceLanguage: story.language,
          },
          provider,
        );

        effectiveTitle = localized.result.title;
        effectiveText = localized.result.localizedText;
        effectiveLanguage =
          localized.telemetry.provider === "fallback" ? story.language : "vi";

        localizationPatch = {
          rawOriginalTitle: rawTitle,
          rawOriginalText: rawText,
          localizationStatus:
            localized.telemetry.provider === "fallback"
              ? "FALLBACK"
              : "COMPLETED",
          culturalNotes: localized.result.culturalNotes,
          localizationTelemetry: localized.telemetry,
          localizedAt: new Date().toISOString(),
        };
      }

      const { result, telemetry } = await this.aiService.scoreStory(
        {
          title: effectiveTitle,
          originalText: effectiveText,
          sourceTitle: story.sourceTitle,
        },
        provider,
      );

      const existingLoc = currentDiscovery.localization as
        | Record<string, unknown>
        | undefined;

      await this.prisma.story.update({
        where: { id: storyId },
        data: {
          title: effectiveTitle.slice(0, 500),
          originalText: effectiveText,
          language: effectiveLanguage,
          metadata: {
            ...currentMeta,
            discovery: {
              ...currentDiscovery,
              ...localizationPatch,
              ...(existingLoc
                ? {
                    localization: {
                      ...existingLoc,
                      scoreStale: false,
                    },
                  }
                : {}),
              scoringStatus: "COMPLETED",
              score: result,
              llmTelemetry: telemetry,
              scoredAt: new Date().toISOString(),
            },
          } as any,
        },
      });

      this.logger.log(
        `Scored storyId=${storyId}: overall=${result.overallScore}/100 via ${telemetry.provider}${needsLocalization ? " (localized)" : ""}`,
      );
      return { storyId, score: result, telemetry };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown scoring error";
      this.logger.error(
        `Story scoring failed for storyId=${storyId}: ${errorMessage}`,
      );

      await this.prisma.story.update({
        where: { id: storyId },
        data: {
          metadata: {
            ...currentMeta,
            discovery: {
              ...currentDiscovery,
              scoringStatus: "FAILED",
              error: errorMessage,
            },
          } as any,
        },
      });

      throw error;
    }
  }
}
