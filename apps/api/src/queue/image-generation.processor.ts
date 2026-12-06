import { Logger } from "@nestjs/common";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { PrismaService } from "../database/prisma.service.js";
import {
  ImageGenerationService,
  type RequestedImageProvider,
} from "../modules/images/image-generation.service.js";
import type { ReferenceImageInput } from "../modules/images/image-provider.interface.js";
import { PromptBuilderService } from "../modules/images/prompt-builder.service.js";
import { StorageService } from "../modules/images/storage.service.js";
import { BULLMQ_WORKER_OPTIONS } from "./bullmq.config.js";
import type { ImageJobPayload } from "./image-queue.service.js";

@Processor("image-generation", BULLMQ_WORKER_OPTIONS)
export class ImageGenerationProcessor extends WorkerHost {
  private readonly logger = new Logger(ImageGenerationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly imageService: ImageGenerationService,
    private readonly promptBuilder: PromptBuilderService,
    private readonly storage: StorageService,
  ) {
    super();
  }

  async process(job: Job<ImageJobPayload>): Promise<unknown> {
    if (job.data.type === "character-sheet") {
      return this.processCharacterSheet(
        job.data.characterId,
        job.data.provider ?? "auto",
      );
    }

    return this.processPanelImage(
      job.data.panelId,
      job.data.workflowRunId,
      job.data.promptOverride,
      job.data.provider ?? "auto",
    );
  }

  private async processCharacterSheet(
    characterId: string,
    provider: RequestedImageProvider,
  ) {
    const character = await this.prisma.character.findUnique({
      where: { id: characterId },
      include: {
        artStyle: true,
        references: true,
      },
    });

    if (!character) {
      throw new Error(`Character "${characterId}" not found`);
    }

    const { prompt, negativePrompt } =
      this.promptBuilder.buildCharacterSheetPrompt({
        character: {
          name: character.name,
          description: character.description,
          appearance: (character.appearance as Record<string, unknown>) ?? {},
          clothing: (character.clothing as Record<string, unknown>) ?? {},
          personality: (character.personality as Record<string, unknown>) ?? {},
        },
        artStyle: character.artStyle,
      });

    const generated = await this.imageService.generate(
      {
        prompt,
        negativePrompt,
        width: 768,
        height: 768,
        title: `Character: ${character.name}`,
        subtitle: "Character Reference Sheet",
      },
      provider,
    );

    const relativeKey = `characters/${character.id}/sheet-${randomUUID()}.png`;
    const stored = await this.storage.saveImageBuffer(
      relativeKey,
      generated.buffer,
      generated.mimeType,
    );

    const isFirst = character.references.length === 0;
    const ref = await this.prisma.characterReference.create({
      data: {
        characterId: character.id,
        storageKey: stored.storageKey,
        referenceType: "CHARACTER_SHEET",
        isPrimary: isFirst,
        metadata: {
          provider: generated.provider,
          modelName: generated.modelName,
          prompt,
          width: stored.width,
          height: stored.height,
          checksum: stored.checksum,
        },
      },
    });

    this.logger.log(
      `Generated CharacterReference ${ref.id} for character "${character.name}"`,
    );
    return { characterReferenceId: ref.id, storageKey: stored.storageKey };
  }

  private async processPanelImage(
    panelId: string,
    workflowRunId?: string,
    promptOverride?: string,
    provider: RequestedImageProvider = "auto",
  ) {
    const panel = await this.prisma.panel.findUnique({
      where: { id: panelId },
      include: {
        comicVersion: {
          include: {
            comic: {
              include: {
                artStyle: true,
              },
            },
          },
        },
        characters: {
          include: {
            character: {
              include: {
                references: true,
              },
            },
          },
        },
        generationJobs: true,
      },
    });

    if (!panel) {
      throw new Error(`Panel "${panelId}" not found`);
    }

    const artStyle = panel.comicVersion.comic.artStyle;
    const built = this.promptBuilder.buildPanelPrompt({
      artStyle,
      panel,
      characters: panel.characters.map((pc) => ({
        name: pc.character.name,
        appearance: (pc.character.appearance as Record<string, unknown>) ?? {},
        clothing: (pc.character.clothing as Record<string, unknown>) ?? {},
        action: pc.action,
        expression: pc.expression,
      })),
    });

    const finalPrompt = promptOverride?.trim() || built.prompt;
    const attemptNumber = panel.generationJobs.length + 1;

    const genJob = await this.prisma.generationJob.create({
      data: {
        workflowRunId: workflowRunId ?? null,
        panelId: panel.id,
        provider: provider === "auto" ? "auto" : provider,
        modelName: "pending",
        prompt: finalPrompt,
        input: {
          negativePrompt: built.negativePrompt,
          isRegeneration: attemptNumber > 1,
        },
        status: "ACTIVE",
        attemptNumber,
      },
    });

    await this.prisma.panel.update({
      where: { id: panel.id },
      data: {
        status: "GENERATING",
        imagePrompt: finalPrompt,
      },
    });

    try {
      const referenceImages = await this.loadReferenceImages(panel, artStyle);

      const generated = await this.imageService.generate(
        {
          prompt: finalPrompt,
          negativePrompt: built.negativePrompt,
          width: 768,
          height: 960,
          title: `Panel #${panel.panelNumber} (${panel.cameraAngle ?? "SHOT"})`,
          subtitle: panel.sceneDescription?.slice(0, 55) ?? "",
          referenceImages:
            referenceImages.length > 0 ? referenceImages : undefined,
        },
        provider,
      );

      const relativeKey = `panels/${panel.comicVersion.comicId}/v${panel.comicVersion.versionNumber}/panel-${panel.panelNumber}-${randomUUID()}.png`;
      const stored = await this.storage.saveImageBuffer(
        relativeKey,
        generated.buffer,
        generated.mimeType,
      );

      const asset = await this.prisma.$transaction(async (tx) => {
        await tx.asset.updateMany({
          where: { panelId: panel.id, type: "PANEL_IMAGE" },
          data: { isSelected: false },
        });

        const createdAsset = await tx.asset.create({
          data: {
            panelId: panel.id,
            type: "PANEL_IMAGE",
            storageKey: stored.storageKey,
            mimeType: stored.mimeType,
            width: stored.width,
            height: stored.height,
            fileSize: stored.fileSize,
            checksum: stored.checksum,
            isSelected: true,
            metadata: {
              provider: generated.provider,
              modelName: generated.modelName,
              attemptNumber,
              isRegeneration: attemptNumber > 1,
            },
          },
        });

        await tx.generationJob.update({
          where: { id: genJob.id },
          data: {
            provider: generated.provider,
            modelName: generated.modelName,
            outputAssetId: createdAsset.id,
            status: "COMPLETED",
            estimatedCost: generated.estimatedCost,
            actualCost: generated.actualCost,
            providerRequestId: generated.providerRequestId,
            completedAt: new Date(),
          },
        });

        await tx.panel.update({
          where: { id: panel.id },
          data: {
            status: "GENERATED",
          },
        });

        return createdAsset;
      });

      this.logger.log(
        `Generated image asset ${asset.id} for panel #${panel.panelNumber} (attempt=${attemptNumber}, provider=${generated.provider})`,
      );
      return { panelId: panel.id, assetId: asset.id, jobId: genJob.id };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Image generation failed";
      this.logger.error(
        `Failed to generate/save image for panel #${panel.panelNumber} (${panel.id}): ${errorMessage}`,
      );
      await this.prisma.$transaction([
        this.prisma.generationJob.update({
          where: { id: genJob.id },
          data: {
            status: "FAILED",
            errorMessage,
            completedAt: new Date(),
          },
        }),
        this.prisma.panel.update({
          where: { id: panel.id },
          data: {
            status: "FAILED",
          },
        }),
      ]);
      throw error;
    }
  }

  /**
   * Load up to 3 role-labeled compact reference images (max 512px PNG) for
   * multimodal providers (e.g. Gemini Image API) following the 2-Anchor strategy:
   * 1) role="style": ArtStyle's Style Reference Image (attached to ALL panels, including Panel #1)
   * 2) role="anchor_panel": Panel #1's selected PANEL_IMAGE (attached to Panel #2+, skipping fallback SVG)
   * 3) role="character_sheet": Primary CharacterReference of a character in this panel (if available)
   */
  private async loadReferenceImages(
    panel: {
      comicVersionId: string;
      panelNumber: number;
      characters: Array<{
        character: {
          name?: string;
          references?: Array<{ storageKey: string; isPrimary?: boolean }>;
        };
      }>;
    },
    artStyle?: { visualRules?: unknown } | null,
  ): Promise<ReferenceImageInput[]> {
    const MAX_REFS = 3;
    const candidates: Array<{
      role: ReferenceImageInput["role"];
      label?: string;
      storageKey: string;
    }> = [];
    const seenKeys = new Set<string>();

    const pushCandidate = (
      role: ReferenceImageInput["role"],
      storageKey: string,
      label?: string,
    ) => {
      if (
        !storageKey ||
        seenKeys.has(storageKey) ||
        candidates.length >= MAX_REFS
      ) {
        return;
      }
      seenKeys.add(storageKey);
      candidates.push({ role, storageKey, label });
    };

    try {
      // 1. ArtStyle Style Reference Image (locks ink style across ALL panels)
      const visualRules =
        (artStyle?.visualRules as Record<string, unknown> | null) ?? {};
      if (typeof visualRules.styleReferenceStorageKey === "string") {
        pushCandidate("style", visualRules.styleReferenceStorageKey);
      }

      // 2. Anchor Panel #1 (locks character & continuity for Panel #2+)
      if (
        panel.panelNumber > 1 &&
        typeof this.prisma.asset?.findFirst === "function"
      ) {
        const anchorAsset = await this.prisma.asset.findFirst({
          where: {
            type: "PANEL_IMAGE",
            isSelected: true,
            panel: {
              comicVersionId: panel.comicVersionId,
              panelNumber: 1,
            },
          },
          orderBy: { createdAt: "desc" },
        });

        const anchorProvider = (
          anchorAsset?.metadata as Record<string, unknown> | null
        )?.provider;

        if (anchorAsset?.storageKey && anchorProvider !== "fallback") {
          pushCandidate("anchor_panel", anchorAsset.storageKey);
        }
      }

      // 3. Optional Character Reference Sheet (for characters in this panel)
      for (const pc of panel.characters ?? []) {
        if (candidates.length >= MAX_REFS) break;
        const refs = pc.character?.references ?? [];
        const primary = refs.find((r) => r.isPrimary) ?? refs[0];
        if (primary?.storageKey) {
          pushCandidate(
            "character_sheet",
            primary.storageKey,
            pc.character?.name,
          );
        }
      }

      const resolved: ReferenceImageInput[] = [];
      for (const item of candidates) {
        try {
          const raw = await this.storage.readFileBuffer(item.storageKey);
          const resized = await sharp(raw)
            .resize(512, 512, { fit: "inside", withoutEnlargement: true })
            .png()
            .toBuffer();
          resolved.push({
            role: item.role,
            label: item.label,
            buffer: resized,
          });
        } catch {
          // Skip unreadable reference without blocking generation
        }
      }

      return resolved;
    } catch {
      return [];
    }
  }
}
