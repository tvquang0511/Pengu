import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { StorageService } from "../../core/storage/storage.service.js";
import { UpdateStoryboardPanelsSchema } from "../../schemas/index.js";
import { PrismaService } from "../../database/prisma.service.js";
import { ComicQueueService } from "../../queue/comic-queue.service.js";
import { AiService } from "../ai/ai.service.js";
import { ComicsService } from "./comics.service.js";
import {
  normalizeStoryDirection,
  resolveEffectiveDirection,
  type StoryDirectionId,
} from "./directions/index.js";
import { CreateComicVersionInputDto } from "./dto/create-comic-input.dto.js";

@Injectable()
export class ComicVersionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly comicQueueService: ComicQueueService,
    private readonly aiService: AiService,
    private readonly comicsService: ComicsService,
    @Optional() private readonly storage?: StorageService,
  ) {}

  async createNewVersion(comicId: string, dto: CreateComicVersionInputDto) {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
    });

    if (!comic) {
      throw new NotFoundException(`Comic with ID "${comicId}" not found`);
    }

    const targetPanelCount = dto.targetPanelCount ?? 12;
    const provider = dto.provider ?? "auto";

    const workflow = await this.prisma.$transaction(async (tx) => {
      await tx.comic.update({
        where: { id: comicId },
        data: { status: "QUEUED" },
      });

      return tx.workflowRun.create({
        data: {
          comicId,
          status: "PENDING",
          currentStep: "QUEUED",
          input: {
            comicId,
            targetPanelCount,
            provider,
            newVersion: true,
          },
        },
      });
    });

    try {
      await this.comicQueueService.enqueue(
        comicId,
        workflow.id,
        targetPanelCount,
        provider,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to enqueue job";
      await this.prisma.$transaction([
        this.prisma.workflowRun.update({
          where: { id: workflow.id },
          data: {
            status: "FAILED",
            currentStep: "ENQUEUE_FAILED",
            error: errorMessage,
            completedAt: new Date(),
          },
        }),
        this.prisma.comic.update({
          where: { id: comicId },
          data: { status: "FAILED" },
        }),
      ]);
      throw new InternalServerErrorException(
        "Failed to enqueue new comic version workflow",
      );
    }

    return {
      comicId,
      workflowId: workflow.id,
      status: "QUEUED",
    };
  }

  async getStoryboardPrompt(
    comicId: string,
    targetPanelCount = 12,
    directionOverride?: string,
  ) {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
      include: {
        story: {
          include: { characters: true },
        },
        artStyle: true,
      },
    });

    if (!comic) {
      throw new NotFoundException(`Comic with ID "${comicId}" not found`);
    }

    const storyMeta =
      (comic.story.metadata as Record<string, any> | null) ?? {};
    const adaptation = storyMeta.adaptation ?? {};
    const artVisualRules =
      (comic.artStyle.visualRules as Record<string, any> | null) ?? {};
    const resolvedDirection: StoryDirectionId = directionOverride
      ? normalizeStoryDirection(directionOverride)
      : resolveEffectiveDirection({
          comicDirection: comic.direction,
          artStyleVisualRules: artVisualRules,
        });
    const resolvedVisualMode: "CHARACTER_COMIC" | "SYMBOLIC_ABSTRACT" =
      resolvedDirection === "SYMBOLIC_ABSTRACT"
        ? "SYMBOLIC_ABSTRACT"
        : "CHARACTER_COMIC";
    const accentColorName =
      typeof artVisualRules.accentColorName === "string"
        ? artVisualRules.accentColorName
        : undefined;

    const prompt = this.aiService.buildManualStoryboardPrompt({
      title: comic.story.title,
      originalText: comic.story.originalText ?? comic.story.title,
      summary: comic.story.summary,
      coreConflict: comic.story.coreConflict,
      ending: comic.story.ending,
      openingHook: adaptation.openingHook,
      language: comic.story.language,
      targetPanelCount,
      artStyleName: comic.artStyle.name,
      direction: resolvedDirection,
      visualMode: resolvedVisualMode,
      accentColorName,
      characters: comic.story.characters.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
      })),
    });

    return {
      comicId,
      direction: resolvedDirection,
      visualMode: resolvedVisualMode,
      prompt,
    };
  }

  private resolvePanelCameraAngle(panelDraft: {
    cameraAngle?: string;
    textPlacement?: "top" | "center" | "bottom";
  }): string {
    if (panelDraft.textPlacement === "center") return "TEXT_CENTER";
    if (panelDraft.textPlacement === "bottom") return "TEXT_BOTTOM";
    if (panelDraft.textPlacement === "top") return "TEXT_TOP";
    return panelDraft.cameraAngle ?? "MEDIUM_SHOT";
  }

  async importStoryboardVersion(comicId: string, rawBody: unknown) {
    const normalizedBody = Array.isArray(rawBody)
      ? { layoutType: "CAROUSEL", panels: rawBody }
      : rawBody;

    const parsed = UpdateStoryboardPanelsSchema.safeParse(normalizedBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid storyboard JSON payload",
        issues: parsed.error.issues,
      });
    }

    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
      include: {
        story: {
          include: { characters: true },
        },
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          select: { versionNumber: true },
        },
      },
    });

    if (!comic) {
      throw new NotFoundException(`Comic with ID "${comicId}" not found`);
    }

    const dto = parsed.data;
    const sortedPanels = [...dto.panels]
      .sort((a, b) => a.panelNumber - b.panelNumber)
      .map((p, idx) => ({ ...p, panelNumber: idx + 1 }));

    const nextVersionNumber = (comic.versions[0]?.versionNumber ?? 0) + 1;
    const characterById = new Map(
      comic.story.characters.map((c) => [c.id, c]),
    );
    const characterByName = new Map(
      comic.story.characters.map((c) => [c.name.trim().toLowerCase(), c]),
    );

    await this.prisma.$transaction(async (tx) => {
      const version = await tx.comicVersion.create({
        data: {
          comicId,
          versionNumber: nextVersionNumber,
          layoutType: dto.layoutType ?? "CAROUSEL",
          totalPanels: sortedPanels.length,
        },
      });

      for (const panelDraft of sortedPanels) {
        const panel = await tx.panel.create({
          data: {
            comicVersionId: version.id,
            panelNumber: panelDraft.panelNumber,
            sceneDescription: panelDraft.sceneDescription,
            actionDescription: panelDraft.actionDescription ?? "",
            expressionDescription: panelDraft.expressionDescription ?? "",
            cameraAngle: this.resolvePanelCameraAngle(panelDraft),
            background: panelDraft.background ?? "",
            narration: panelDraft.narration ?? null,
            dialogue: panelDraft.dialogue as any,
            status: "PENDING",
          },
        });

        const linkedIds = new Set<string>();
        for (const ch of panelDraft.characters ?? []) {
          const matched =
            (ch.characterId && characterById.get(ch.characterId)) ||
            (ch.characterName &&
              characterByName.get(ch.characterName.trim().toLowerCase()));
          if (matched && !linkedIds.has(matched.id)) {
            linkedIds.add(matched.id);
            await tx.panelCharacter.create({
              data: {
                panelId: panel.id,
                characterId: matched.id,
                action: ch.action ?? null,
                expression: ch.expression ?? null,
              },
            });
          }
        }
      }

      await tx.comic.update({
        where: { id: comicId },
        data: { status: "NEEDS_REVIEW" },
      });
    });

    return this.comicsService.findOne(comicId);
  }

  async updateVersionPanels(
    comicId: string,
    versionId: string,
    rawBody: unknown,
  ) {
    const parsed = UpdateStoryboardPanelsSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid storyboard panels payload",
        issues: parsed.error.issues,
      });
    }

    const version = await this.prisma.comicVersion.findUnique({
      where: { id: versionId },
      include: {
        comic: {
          include: {
            story: {
              include: { characters: true },
            },
          },
        },
      },
    });

    if (!version || version.comicId !== comicId) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${comicId}"`,
      );
    }

    const dto = parsed.data;
    const sortedPanels = [...dto.panels]
      .sort((a, b) => a.panelNumber - b.panelNumber)
      .map((p, idx) => ({ ...p, panelNumber: idx + 1 }));

    const characterById = new Map(
      version.comic.story.characters.map((c) => [c.id, c]),
    );
    const characterByName = new Map(
      version.comic.story.characters.map((c) => [
        c.name.trim().toLowerCase(),
        c,
      ]),
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.panel.deleteMany({
        where: { comicVersionId: versionId },
      });

      await tx.comicVersion.update({
        where: { id: versionId },
        data: {
          layoutType: dto.layoutType ?? version.layoutType,
          totalPanels: sortedPanels.length,
        },
      });

      for (const panelDraft of sortedPanels) {
        const panel = await tx.panel.create({
          data: {
            comicVersionId: versionId,
            panelNumber: panelDraft.panelNumber,
            sceneDescription: panelDraft.sceneDescription,
            actionDescription: panelDraft.actionDescription ?? "",
            expressionDescription: panelDraft.expressionDescription ?? "",
            cameraAngle: this.resolvePanelCameraAngle(panelDraft),
            background: panelDraft.background ?? "",
            narration: panelDraft.narration ?? null,
            dialogue: panelDraft.dialogue as any,
            status: "PENDING",
          },
        });

        const linkedIds = new Set<string>();
        for (const ch of panelDraft.characters ?? []) {
          const matched =
            (ch.characterId && characterById.get(ch.characterId)) ||
            (ch.characterName &&
              characterByName.get(ch.characterName.trim().toLowerCase()));
          if (matched && !linkedIds.has(matched.id)) {
            linkedIds.add(matched.id);
            await tx.panelCharacter.create({
              data: {
                panelId: panel.id,
                characterId: matched.id,
                action: ch.action ?? null,
                expression: ch.expression ?? null,
              },
            });
          }
        }
      }
    });

    return this.comicsService.findOne(comicId);
  }

  async updateSinglePanel(
    comicId: string,
    versionId: string,
    panelId: string,
    body: { narration?: string | null; sceneDescription?: string },
  ) {
    const panel = await this.prisma.panel.findUnique({
      where: { id: panelId },
      include: { comicVersion: true },
    });

    if (
      !panel ||
      panel.comicVersionId !== versionId ||
      panel.comicVersion.comicId !== comicId
    ) {
      throw new NotFoundException(
        `Panel "${panelId}" not found in ComicVersion "${versionId}"`,
      );
    }

    const updateData: { narration?: string | null; sceneDescription?: string } =
      {};
    if (body.narration !== undefined) {
      const cleaned =
        typeof body.narration === "string" ? body.narration.trim() : "";
      updateData.narration = cleaned.length > 0 ? cleaned.slice(0, 260) : null;
    }
    if (
      typeof body.sceneDescription === "string" &&
      body.sceneDescription.trim().length > 0
    ) {
      updateData.sceneDescription = body.sceneDescription.trim();
    }

    return this.prisma.panel.update({
      where: { id: panelId },
      data: updateData,
    });
  }

  async approveStoryboardVersion(comicId: string, versionId: string) {
    const version = await this.prisma.comicVersion.findUnique({
      where: { id: versionId },
      include: { panels: true },
    });

    if (!version || version.comicId !== comicId) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${comicId}"`,
      );
    }

    if (version.panels.length === 0) {
      throw new BadRequestException(
        "Cannot approve an empty storyboard version",
      );
    }

    await this.prisma.panel.updateMany({
      where: { comicVersionId: versionId },
      data: { status: "APPROVED" },
    });

    return this.comicsService.findOne(comicId);
  }

  async deleteVersion(comicId: string, versionId: string) {
    const versions = await this.prisma.comicVersion.findMany({
      where: { comicId },
      select: { id: true, versionNumber: true },
    });

    const target = versions.find((v) => v.id === versionId);
    if (!target) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${comicId}"`,
      );
    }

    if (versions.length <= 1) {
      throw new BadRequestException(
        "Không thể xóa phiên bản duy nhất của bộ Comic.",
      );
    }

    const versionAssets = await this.prisma.asset.findMany({
      where: {
        panel: { comicVersionId: versionId },
      },
      select: { id: true, storageKey: true },
    });

    await this.prisma.$transaction(async (tx) => {
      if (versionAssets.length > 0) {
        await tx.asset.deleteMany({
          where: { id: { in: versionAssets.map((a) => a.id) } },
        });
      }
      await tx.comicVersion.delete({
        where: { id: versionId },
      });
    });

    if (this.storage && versionAssets.length > 0) {
      await Promise.all(
        versionAssets.map((a) =>
          this.storage!.deleteFile(a.storageKey).catch(() => undefined),
        ),
      );
    }

    return this.comicsService.findOne(comicId);
  }
}
