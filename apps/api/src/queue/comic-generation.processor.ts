import { Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { PrismaService } from "../database/prisma.service.js";
import { CreateComicJobPayload } from "./comic-queue.service.js";

@Processor("comic-generation")
export class ComicGenerationProcessor extends WorkerHost {
  private readonly logger = new Logger(ComicGenerationProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<CreateComicJobPayload>): Promise<unknown> {
    const { comicId, workflowId, targetPanelCount = 6 } = job.data;
    this.logger.log(
      `Processing job ${job.id} (workflowId=${workflowId}, comicId=${comicId}, panels=${targetPanelCount})`,
    );

    try {
      await this.prisma.$transaction([
        this.prisma.workflowRun.update({
          where: { id: workflowId },
          data: {
            status: "RUNNING",
            currentStep: "STORYBOARD_INITIALIZATION",
            startedAt: new Date(),
            error: null,
          },
        }),
        this.prisma.comic.update({
          where: { id: comicId },
          data: {
            status: "GENERATING",
          },
        }),
      ]);

      // Idempotent ComicVersion v1 + skeleton panels creation
      const existingVersion = await this.prisma.comicVersion.findUnique({
        where: {
          comicId_versionNumber: {
            comicId,
            versionNumber: 1,
          },
        },
      });

      if (!existingVersion) {
        const panelData = Array.from({ length: targetPanelCount }, (_, idx) => ({
          panelNumber: idx + 1,
          sceneDescription: `Khung cảnh #${idx + 1} (Bản nháp khởi tạo từ workflow)`,
          actionDescription: "Nhân vật thực hiện hành động theo mạch truyện",
          expressionDescription: "Biểu cảm tự nhiên",
          cameraAngle: idx === 0 ? "WIDE_SHOT" : "MEDIUM_SHOT",
          narration: idx === 0 ? "Mở đầu câu chuyện..." : null,
          dialogue: [],
          status: "PENDING" as const,
        }));

        await this.prisma.comicVersion.create({
          data: {
            comicId,
            versionNumber: 1,
            layoutType: "VERTICAL",
            outputFormat: "PNG",
            totalPanels: targetPanelCount,
            canvasWidth: 1080,
            canvasHeight: 1350,
            panels: {
              create: panelData,
            },
          },
        });
      }

      const resultPayload = {
        comicId,
        workflowId,
        versionNumber: 1,
        panelsInitialized: targetPanelCount,
        completedStep: "STORYBOARD_INITIALIZATION",
      };

      await this.prisma.$transaction([
        this.prisma.workflowRun.update({
          where: { id: workflowId },
          data: {
            status: "COMPLETED",
            currentStep: "READY_FOR_REVIEW",
            result: resultPayload,
            completedAt: new Date(),
          },
        }),
        this.prisma.comic.update({
          where: { id: comicId },
          data: {
            status: "NEEDS_REVIEW",
          },
        }),
      ]);

      this.logger.log(
        `Completed job ${job.id} (workflowId=${workflowId}, comicId=${comicId})`,
      );
      return resultPayload;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown worker error";
      this.logger.error(
        `Job ${job.id} failed (workflowId=${workflowId}): ${errorMessage}`,
      );

      await this.prisma.$transaction([
        this.prisma.workflowRun.update({
          where: { id: workflowId },
          data: {
            status: "FAILED",
            currentStep: "FAILED",
            error: errorMessage,
            completedAt: new Date(),
          },
        }),
        this.prisma.comic.update({
          where: { id: comicId },
          data: {
            status: "FAILED",
          },
        }),
      ]);

      throw error;
    }
  }
}
