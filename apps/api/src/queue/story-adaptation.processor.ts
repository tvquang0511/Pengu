import { Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { PrismaService } from "../database/prisma.service.js";
import { AiService } from "../modules/ai/ai.service.js";
import { BULLMQ_WORKER_OPTIONS } from "./bullmq.config.js";
import type { AdaptStoryJobPayload } from "./story-adaptation-queue.service.js";

@Processor("story-adaptation", BULLMQ_WORKER_OPTIONS)
export class StoryAdaptationProcessor extends WorkerHost {
  private readonly logger = new Logger(StoryAdaptationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
  ) {
    super();
  }

  async process(job: Job<AdaptStoryJobPayload>): Promise<unknown> {
    const {
      storyId,
      provider = "auto",
      tone,
      targetPanelCount = 12,
      direction,
    } = job.data;

    this.logger.log(
      `Processing story-adaptation job ${job.id} for storyId=${storyId}`,
    );

    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });

    if (!story) {
      throw new Error(`Story "${storyId}" not found`);
    }

    const currentMeta =
      (story.metadata as Record<string, unknown> | null) ?? {};

    await this.prisma.story.update({
      where: { id: storyId },
      data: {
        metadata: {
          ...currentMeta,
          adaptation: {
            ...((currentMeta.adaptation as Record<string, unknown>) ?? {}),
            adaptationStatus: "RUNNING",
            error: null,
            updatedAt: new Date().toISOString(),
          },
        } as any,
      },
    });

    try {
      const { result, telemetry } = await this.aiService.adaptStory(
        {
          title: story.title,
          originalText: story.originalText ?? story.title,
          language: story.language,
          tone,
          targetPanelCount,
          direction,
        },
        provider,
      );

      const previousAdaptation = currentMeta.adaptation as
        | Record<string, unknown>
        | undefined;
      const history = Array.isArray(currentMeta.adaptationHistory)
        ? [...currentMeta.adaptationHistory]
        : [];

      if (
        previousAdaptation &&
        previousAdaptation.adaptationStatus === "COMPLETED"
      ) {
        history.push({
          archivedAt: new Date().toISOString(),
          summary: story.summary,
          coreConflict: story.coreConflict,
          ending: story.ending,
          adaptation: previousAdaptation,
        });
      }

      const nextMetadata = {
        ...currentMeta,
        adaptationHistory: history.slice(-5),
        adaptation: {
          adaptationStatus: "COMPLETED",
          ...(direction ? { targetDirection: direction } : {}),
          openingHook: result.openingHook,
          tone: result.tone,
          recommendedPanelCount: result.recommendedPanelCount,
          emotionalBeats: result.emotionalBeats,
          llmTelemetry: telemetry,
          updatedAt: new Date().toISOString(),
        },
      };

      const defaultArtStyle = await this.prisma.artStyle.findFirst({
        where: { isDefault: true, isActive: true },
      });

      await this.prisma.$transaction(async (tx) => {
        await tx.story.update({
          where: { id: storyId },
          data: {
            summary: result.summary,
            coreConflict: result.coreConflict,
            ending: result.ending,
            metadata: nextMetadata as any,
          },
        });

        await tx.character.deleteMany({
          where: { storyId },
        });

        if (result.characters.length > 0) {
          await tx.character.createMany({
            data: result.characters.map((ch) => ({
              storyId,
              artStyleId: defaultArtStyle?.id ?? null,
              name: ch.name,
              description: ch.description ?? "",
              appearance: ch.appearance as any,
              clothing: (ch.clothing ?? {}) as any,
              personality: (ch.personality ?? {}) as any,
            })),
          });
        }
      });

      this.logger.log(
        `Completed story-adaptation for storyId=${storyId} via ${telemetry.provider}`,
      );
      return { storyId, telemetry };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown adaptation error";
      this.logger.error(
        `Story adaptation failed for storyId=${storyId}: ${errorMessage}`,
      );

      await this.prisma.story.update({
        where: { id: storyId },
        data: {
          metadata: {
            ...currentMeta,
            adaptation: {
              ...((currentMeta.adaptation as Record<string, unknown>) ?? {}),
              adaptationStatus: "FAILED",
              error: errorMessage,
              updatedAt: new Date().toISOString(),
            },
          } as any,
        },
      });

      throw error;
    }
  }
}
