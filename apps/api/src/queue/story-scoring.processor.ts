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
      const { result, telemetry } = await this.aiService.scoreStory(
        {
          title: story.title,
          originalText: story.originalText ?? story.title,
          sourceTitle: story.sourceTitle,
        },
        provider,
      );

      await this.prisma.story.update({
        where: { id: storyId },
        data: {
          metadata: {
            ...currentMeta,
            discovery: {
              ...currentDiscovery,
              scoringStatus: "COMPLETED",
              score: result,
              llmTelemetry: telemetry,
              scoredAt: new Date().toISOString(),
            },
          } as any,
        },
      });

      this.logger.log(
        `Scored storyId=${storyId}: overall=${result.overallScore}/100 via ${telemetry.provider}`,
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
