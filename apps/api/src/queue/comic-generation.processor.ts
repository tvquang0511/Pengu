import { Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { PrismaService } from "../database/prisma.service.js";
import { AiService } from "../modules/ai/ai.service.js";
import { resolveEffectiveDirection } from "../modules/comics/directions/direction-registry.js";
import { BULLMQ_WORKER_OPTIONS } from "./bullmq.config.js";
import type { CreateComicJobPayload } from "./comic-queue.service.js";

@Processor("comic-generation", BULLMQ_WORKER_OPTIONS)
export class ComicGenerationProcessor extends WorkerHost {
  private readonly logger = new Logger(ComicGenerationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
  ) {
    super();
  }

  async process(job: Job<CreateComicJobPayload>): Promise<unknown> {
    const {
      comicId,
      workflowId,
      targetPanelCount = 12,
      provider = "auto",
    } = job.data;

    this.logger.log(
      `Processing storyboard job ${job.id} (workflowId=${workflowId}, comicId=${comicId}, panels=${targetPanelCount})`,
    );

    try {
      await this.prisma.$transaction([
        this.prisma.workflowRun.update({
          where: { id: workflowId },
          data: {
            status: "RUNNING",
            currentStep: "STORYBOARD_GENERATION",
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

      const comic = await this.prisma.comic.findUnique({
        where: { id: comicId },
        include: {
          story: {
            include: {
              characters: true,
            },
          },
          artStyle: true,
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 1,
          },
        },
      });

      if (!comic) {
        throw new Error(`Comic "${comicId}" not found`);
      }

      const storyMeta =
        (comic.story.metadata as Record<string, any> | null) ?? {};
      const adaptation = storyMeta.adaptation ?? {};
      const artVisualRules =
        (comic.artStyle.visualRules as Record<string, any> | null) ?? {};
      const visualMode =
        artVisualRules.visualMode === "SYMBOLIC_ABSTRACT"
          ? ("SYMBOLIC_ABSTRACT" as const)
          : ("CHARACTER_COMIC" as const);
      const effectiveDirection = resolveEffectiveDirection({
        comicDirection: comic.direction,
        artStyleVisualRules: artVisualRules,
      });
      const accentColorName =
        typeof artVisualRules.accentColorName === "string"
          ? artVisualRules.accentColorName
          : undefined;

      const { result: storyboard, telemetry } =
        await this.aiService.generateStoryboard(
          {
            title: comic.story.title,
            originalText: comic.story.originalText ?? comic.story.title,
            summary: comic.story.summary,
            coreConflict: comic.story.coreConflict,
            ending: comic.story.ending,
            openingHook: adaptation.openingHook,
            language: comic.story.language,
            targetPanelCount,
            artStyleName: comic.artStyle.name,
            direction: effectiveDirection,
            visualMode:
              effectiveDirection === "SYMBOLIC_ABSTRACT"
                ? "SYMBOLIC_ABSTRACT"
                : "CHARACTER_COMIC",
            accentColorName,
            characters: comic.story.characters.map((c) => ({
              id: c.id,
              name: c.name,
              description: c.description,
            })),
          },
          provider,
        );

      const nextVersionNumber = (comic.versions[0]?.versionNumber ?? 0) + 1;

      const characterById = new Map(
        comic.story.characters.map((c) => [c.id, c]),
      );
      const characterByName = new Map(
        comic.story.characters.map((c) => [c.name.trim().toLowerCase(), c]),
      );

      const createdVersion = await this.prisma.$transaction(async (tx) => {
        const version = await tx.comicVersion.create({
          data: {
            comicId,
            versionNumber: nextVersionNumber,
            layoutType: storyboard.layoutType ?? "VERTICAL",
            outputFormat: "PNG",
            totalPanels: storyboard.panels.length,
            canvasWidth: 1080,
            canvasHeight: 1350,
          },
        });

        for (const panelDraft of storyboard.panels) {
          const panel = await tx.panel.create({
            data: {
              comicVersionId: version.id,
              panelNumber: panelDraft.panelNumber,
              sceneDescription: panelDraft.sceneDescription,
              actionDescription: panelDraft.actionDescription ?? "",
              expressionDescription: panelDraft.expressionDescription ?? "",
              cameraAngle: panelDraft.cameraAngle ?? "MEDIUM_SHOT",
              background: panelDraft.background ?? "",
              narration: panelDraft.narration ?? null,
              dialogue: panelDraft.dialogue as any,
              status: "PENDING",
            },
          });

          const linkedCharacterIds = new Set<string>();
          for (const charInput of panelDraft.characters ?? []) {
            const matched =
              (charInput.characterId &&
                characterById.get(charInput.characterId)) ||
              (charInput.characterName &&
                characterByName.get(
                  charInput.characterName.trim().toLowerCase(),
                ));

            if (matched && !linkedCharacterIds.has(matched.id)) {
              linkedCharacterIds.add(matched.id);
              await tx.panelCharacter.create({
                data: {
                  panelId: panel.id,
                  characterId: matched.id,
                  action: charInput.action ?? null,
                  expression: charInput.expression ?? null,
                },
              });
            }
          }
        }

        return version;
      });

      const resultPayload = {
        comicId,
        workflowId,
        comicVersionId: createdVersion.id,
        versionNumber: createdVersion.versionNumber,
        panelsGenerated: storyboard.panels.length,
        telemetry,
        completedStep: "STORYBOARD_READY",
      };

      await this.prisma.$transaction([
        this.prisma.workflowRun.update({
          where: { id: workflowId },
          data: {
            status: "COMPLETED",
            currentStep: "READY_FOR_REVIEW",
            result: resultPayload as any,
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
        `Completed storyboard v${createdVersion.versionNumber} for comicId=${comicId} via ${telemetry.provider}`,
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
