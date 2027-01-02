import { Injectable, Optional } from "@nestjs/common";
import { z } from "zod";
import { IdempotencyService } from "../../../core/idempotency/idempotency.service.js";
import { PrismaService } from "../../../database/prisma.service.js";
import { ImageQueueService } from "../../../queue/image-queue.service.js";
import { AiService } from "../../ai/ai.service.js";
import { BrandKitsService } from "../../brand-kits/brand-kits.service.js";
import {
  getStoryDirection,
  normalizeStoryDirection,
} from "../../comics/directions/index.js";
import {
  MAX_AUTO_FIX_ROUNDS,
  StoryboardLinterService,
} from "../../comics/linter/storyboard-linter.service.js";
import type { RequestedImageProvider } from "../../images/image-generation.service.js";
import { ComicRendererService } from "../../renderer/comic-renderer.service.js";
import {
  AiOverrideInputSchema,
  type AgentToolDefinition,
} from "./agent-tool.interface.js";

@Injectable()
export class ProductionToolsProvider {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiService: AiService,
    private readonly brandKits: BrandKitsService,
    private readonly linter: StoryboardLinterService,
    private readonly imageQueue: ImageQueueService,
    private readonly renderer: ComicRendererService,
    @Optional() private readonly idempotency?: IdempotencyService,
  ) {}

  getTools(): AgentToolDefinition[] {
    return [
      {
        name: "create_comic_and_storyboard",
        description:
          "Tạo dự án Comic + sinh kịch bản Storyboard (ComicVersion + các Panel) từ storyId đã chuẩn bị.",
        phase: "STORYBOARD",
        inputSchema: z.object({
          storyId: z.string().uuid().optional(),
          direction: z.string().max(50).optional(),
          artStyleId: z.string().uuid().optional(),
          targetPanelCount: z.number().int().min(4).max(16).optional(),
          aiOverride: AiOverrideInputSchema,
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            storyId: {
              type: "string",
              description: "UUID truyện (bỏ trống lấy từ snapshot).",
            },
            direction: { type: "string", description: "Hướng kể chuyện." },
            artStyleId: { type: "string", description: "UUID ArtStyle." },
            targetPanelCount: {
              type: "integer",
              description: "Số khung tranh (4-16).",
            },
            aiOverride: {
              type: "object",
              description: "Ghi đè mềm API/Model cho bước viết Storyboard.",
              properties: {
                credentialId: { type: "string" },
                provider: { type: "string" },
                model: { type: "string" },
              },
            },
          },
        },
        execute: async (input, ctx) => {
          const storyId = input.storyId ?? ctx.storyId;
          if (!storyId) {
            return {
              ok: false,
              errorCode: "MISSING_STORY_ID",
              summary:
                "Chưa có storyId. Hãy gọi select_and_prepare_story trước.",
            };
          }

          const story = await this.prisma.story.findUnique({
            where: { id: storyId },
            include: { characters: true },
          });
          if (!story) {
            return {
              ok: false,
              errorCode: "STORY_NOT_FOUND",
              summary: `Không tìm thấy truyện ${storyId}.`,
            };
          }

          const kit = await this.brandKits.findByIdOrDefault(
            ctx.brandKitId,
            ctx.ownerId,
          );
          const direction = normalizeStoryDirection(
            input.direction ??
              ctx.state.selectedDirection ??
              kit.defaultDirection,
          );
          const panelCount =
            input.targetPanelCount ??
            ctx.state.selectedPanelCount ??
            kit.defaultPanelCount ??
            8;

          // Resolve compatible ArtStyle
          let artStyle = input.artStyleId
            ? await this.prisma.artStyle.findUnique({
                where: { id: input.artStyleId },
              })
            : kit.defaultArtStyleId
              ? await this.prisma.artStyle.findUnique({
                  where: { id: kit.defaultArtStyleId },
                })
              : null;

          if (!artStyle) {
            const allStyles = await this.prisma.artStyle.findMany({
              where: { isActive: true },
              orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
            });
            artStyle =
              allStyles.find((s) => {
                const rules = (s.visualRules as Record<string, any> | null) ?? {};
                return (
                  rules.direction === direction ||
                  (Array.isArray(rules.supportedDirections) &&
                    rules.supportedDirections.includes(direction))
                );
              }) ??
              allStyles[0] ??
              null;
          }

          if (!artStyle) {
            return {
              ok: false,
              errorCode: "NO_ART_STYLE",
              summary: "Hệ thống chưa có ArtStyle nào để tạo Comic.",
            };
          }

          const idemKey = `agent:${ctx.runId}:create_comic:${storyId}`;
          const executeCreate = async () => {
            const storyMeta =
              (story.metadata as Record<string, any> | null) ?? {};
            const adaptation = storyMeta.adaptation ?? {};
            const storyText =
              storyMeta?.localization?.localizedText ??
              story.originalText ??
              story.summary ??
              story.title;

            const sbOut = await this.aiService.generateStoryboard({
              title: story.title,
              summary: adaptation.summary ?? story.summary ?? storyText.slice(0, 400),
              openingHook: adaptation.openingHook ?? story.title,
              originalText: storyText,
              artStyleName: artStyle.name,
              targetPanelCount: panelCount,
              direction,
              characters: (story.characters ?? []).map((c) => ({
                id: c.id,
                name: c.name,
                description: c.description,
              })),
            });

            const comic = await this.prisma.comic.create({
              data: {
                storyId: story.id,
                title: story.title,
                direction,
                artStyleId: artStyle.id,
                status: "DRAFT",
              },
            });

            const version = await this.prisma.comicVersion.create({
              data: {
                comicId: comic.id,
                versionNumber: 1,
                totalPanels: sbOut.result.panels.length,
                metadata: {
                  createdByAgentRunId: ctx.runId,
                  direction,
                } as any,
              },
            });

            await this.prisma.panel.createMany({
              data: sbOut.result.panels.map((p, idx) => ({
                comicVersionId: version.id,
                panelNumber: p.panelNumber ?? idx + 1,
                sceneDescription: p.sceneDescription,
                actionDescription: p.actionDescription ?? "",
                expressionDescription: p.expressionDescription ?? "",
                cameraAngle: p.cameraAngle ?? "MEDIUM",
                background: p.background ?? "",
                narration: p.narration ?? "",
                dialogue: (p.dialogue ?? []) as any,
                imagePrompt:
                  (p as Record<string, any>).imagePrompt ??
                  `${p.sceneDescription}. ${p.actionDescription ?? ""}`.trim(),
                status: "PENDING",
              })),
            });

            return {
              comicId: comic.id,
              versionId: version.id,
              panelCount: sbOut.result.panels.length,
              artStyleName: artStyle.name,
              direction,
              provider: sbOut.telemetry.provider,
              model: sbOut.telemetry.model,
            };
          };

          const created = this.idempotency
            ? await this.idempotency.execute({
                key: idemKey,
                scope: "create_comic",
                payload: { storyId, direction, panelCount },
                ownerId: ctx.ownerId,
                handler: executeCreate,
              })
            : await executeCreate();

          ctx.updateRunPatch({
            comicId: created.comicId,
            comicVersionId: created.versionId,
            currentPhase: "STORYBOARD",
          });

          const dirSpec = getStoryDirection(direction);
          return {
            ok: true,
            phase: "STORYBOARD",
            summary: `Đã tạo Comic & Storyboard ${created.panelCount} khung (${dirSpec.name} · ${created.artStyleName}). Bước tiếp theo bắt buộc: gọi lint_storyboard.`,
            data: created,
          };
        },
      },

      {
        name: "lint_storyboard",
        description:
          "Kiểm định chất lượng kịch bản Storyboard (9 luật 0ms + đánh giá mạch cảm xúc AI). BẮT BUỘC chạy trước khi vẽ ảnh.",
        phase: "LINT",
        inputSchema: z.object({
          mode: z.enum(["rules", "full"]).optional().default("full"),
          aiOverride: AiOverrideInputSchema,
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            mode: {
              type: "string",
              enum: ["rules", "full"],
              description: "Chế độ kiểm định ('full' gồm 9 luật + LLM critique).",
            },
          },
        },
        execute: async (input, ctx) => {
          if (!ctx.comicId || !ctx.comicVersionId) {
            return {
              ok: false,
              errorCode: "MISSING_COMIC_VERSION",
              summary:
                "Chưa có ComicVersion để kiểm định. Hãy gọi create_comic_and_storyboard trước.",
            };
          }

          const report = await this.linter.lintVersion(
            ctx.comicId,
            ctx.comicVersionId,
            { mode: input.mode },
          );

          ctx.state.lastLint = {
            overallScore: report.overallScore,
            passed: report.passed,
            errorCount: report.errorCount,
            warningCount: report.warningCount,
            autoFixRounds: report.autoFixCount,
          };

          ctx.updateRunPatch({ currentPhase: "LINT" });

          const topIssues = report.issues.slice(0, 6).map((iss) => ({
            panelNumber: iss.panelNumber,
            severity: iss.severity,
            code: iss.code,
            message: iss.message,
          }));

          return {
            ok: true,
            phase: "LINT",
            summary: report.passed
              ? `Storyboard ĐẠT CHUẨN (${report.overallScore}/100, ${report.errorCount} lỗi, ${report.warningCount} cảnh báo). Có thể sang bước duyệt hoặc vẽ ảnh.`
              : `Storyboard CHƯA ĐẠT (${report.overallScore}/100, ${report.errorCount} lỗi). Đã dùng ${report.autoFixCount}/${MAX_AUTO_FIX_ROUNDS} lượt tự sửa.`,
            data: {
              overallScore: report.overallScore,
              passed: report.passed,
              errorCount: report.errorCount,
              warningCount: report.warningCount,
              autoFixRoundsUsed: report.autoFixCount,
              maxAutoFixRounds: MAX_AUTO_FIX_ROUNDS,
              topIssues,
            },
          };
        },
      },

      {
        name: "auto_fix_storyboard",
        description:
          "Tự động sửa các lỗi Storyboard mà Linter phát hiện (tối đa 2 lượt, bảo toàn ảnh đã vẽ).",
        phase: "LINT",
        inputSchema: z.object({
          scope: z.enum(["auto", "text_only", "full"]).optional().default("auto"),
          aiOverride: AiOverrideInputSchema,
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            scope: {
              type: "string",
              enum: ["auto", "text_only", "full"],
              description: "Phạm vi tự sửa.",
            },
          },
        },
        execute: async (input, ctx) => {
          if (!ctx.comicId || !ctx.comicVersionId) {
            return {
              ok: false,
              errorCode: "MISSING_COMIC_VERSION",
              summary: "Chưa có ComicVersion để tự sửa.",
            };
          }

          const res = await this.linter.autoFixVersion(
            ctx.comicId,
            ctx.comicVersionId,
            { scope: input.scope },
          );

          ctx.state.lastLint = {
            overallScore: res.lintReport.overallScore,
            passed: res.lintReport.passed,
            errorCount: res.lintReport.errorCount,
            warningCount: res.lintReport.warningCount,
            autoFixRounds: res.autoFixCount,
          };

          return {
            ok: true,
            phase: "LINT",
            summary: `Đã tự sửa ${res.fixedPanelNumbers.length} khung (vòng ${res.autoFixCount}/${MAX_AUTO_FIX_ROUNDS}). Điểm mới: ${res.newScore}/100 (${res.passed ? "ĐẠT" : "CHƯA ĐẠT"}).`,
            data: {
              fixedPanels: res.fixedPanelNumbers,
              overallScore: res.newScore,
              passed: res.passed,
              errorCount: res.lintReport.errorCount,
              autoFixRoundsUsed: res.autoFixCount,
            },
          };
        },
      },

      {
        name: "dispatch_panel_images",
        description:
          "Đẩy các khung tranh chưa có ảnh vào hàng đợi vẽ ảnh AI (hoặc tạm dừng chờ Chrome Extension nếu artworkStrategy == PAUSE_FOR_WEB_EXTENSION).",
        phase: "ARTWORK",
        inputSchema: z.object({
          provider: z
            .enum(["auto", "cloudflare", "huggingface", "together", "pollinations", "gemini", "openai"])
            .optional()
            .default("auto"),
          aiOverride: AiOverrideInputSchema,
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            provider: {
              type: "string",
              enum: [
                "auto",
                "cloudflare",
                "huggingface",
                "together",
                "pollinations",
                "gemini",
                "openai",
              ],
              description: "Provider vẽ ảnh (mặc định 'auto' theo Settings).",
            },
          },
        },
        execute: async (input, ctx) => {
          if (!ctx.comicId || !ctx.comicVersionId) {
            return {
              ok: false,
              errorCode: "MISSING_COMIC_VERSION",
              summary: "Chưa có ComicVersion để vẽ ảnh.",
            };
          }

          const panels = await this.prisma.panel.findMany({
            where: { comicVersionId: ctx.comicVersionId },
            orderBy: { panelNumber: "asc" },
            include: {
              assets: { where: { type: "PANEL_IMAGE" } },
            },
          });

          const missing = panels.filter((p) => p.assets.length === 0);
          if (missing.length === 0) {
            return {
              ok: true,
              phase: "ARTWORK",
              summary: `Tất cả ${panels.length} khung tranh đều đã có ảnh. Có thể gọi render_comic_slides ngay.`,
              data: { total: panels.length, enqueued: 0, ready: panels.length },
            };
          }

          // Strategy 2: $0 Web Extension Mode -> yield cleanly for user to push images from Chrome Extension
          if (ctx.artworkStrategy === "PAUSE_FOR_WEB_EXTENSION") {
            ctx.updateRunPatch({
              currentPhase: "ARTWORK",
              pendingCheckpoint: "ARTWORK_EXTENSION",
              checkpointSummary: `Đang chờ bạn đẩy ${missing.length}/${panels.length} ảnh khung tranh từ Chrome Extension Gemini (hoặc upload thủ công), sau đó bấm "Tiếp tục" để Agent tự Render & Viết Caption.`,
            });
            return {
              ok: true,
              phase: "ARTWORK",
              yieldState: "WAITING_APPROVAL",
              checkpoint: "ARTWORK_EXTENSION",
              summary: `Tạm dừng chờ Chrome Extension đẩy ${missing.length}/${panels.length} ảnh khung tranh.`,
              data: {
                total: panels.length,
                missingCount: missing.length,
                comicId: ctx.comicId,
                versionId: ctx.comicVersionId,
              },
            };
          }

          // Strategy 1: API_AUTO -> enqueue missing panels into BullMQ image-generation queue
          const requestedProvider = (input.provider ??
            "auto") as RequestedImageProvider;
          for (const panel of missing) {
            await this.imageQueue.enqueuePanelImage(panel.id, {
              provider: requestedProvider,
            });
          }

          ctx.state.asyncPollCount = 0;
          ctx.updateRunPatch({ currentPhase: "ARTWORK" });

          return {
            ok: true,
            phase: "ARTWORK",
            yieldState: "WAITING_ASYNC",
            summary: `Đã đẩy ${missing.length}/${panels.length} khung tranh vào hàng đợi vẽ ảnh (${requestedProvider}). Worker tạm nghỉ và sẽ tự kiểm tra lại sau 15 giây.`,
            data: {
              total: panels.length,
              enqueued: missing.length,
              provider: requestedProvider,
            },
          };
        },
      },

      {
        name: "render_comic_slides",
        description:
          "Render toàn bộ khung tranh thành bộ slide PNG 1080x1350 hoàn chỉnh (kèm chữ Patrick Hand / khung truyện).",
        phase: "RENDER",
        inputSchema: z.object({
          layoutMode: z
            .enum(["CAROUSEL", "VERTICAL", "GRID_2X2"])
            .optional()
            .default("CAROUSEL"),
          skipTextOverlay: z.boolean().optional().default(false),
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            layoutMode: {
              type: "string",
              enum: ["CAROUSEL", "VERTICAL", "GRID_2X2"],
              description: "Bố cục xuất ảnh.",
            },
            skipTextOverlay: {
              type: "boolean",
              description: "Bỏ qua lớp chữ nếu ảnh đã có chữ sẵn.",
            },
          },
        },
        execute: async (input, ctx) => {
          if (!ctx.comicId || !ctx.comicVersionId) {
            return {
              ok: false,
              errorCode: "MISSING_COMIC_VERSION",
              summary: "Chưa có ComicVersion để render.",
            };
          }

          const idemKey =
            ctx.state.mode === "REVISION_LOOP"
              ? `agent:${ctx.runId}:render:${ctx.comicVersionId}:${input.layoutMode}:step${ctx.stepNumber}`
              : `agent:${ctx.runId}:render:${ctx.comicVersionId}:${input.layoutMode}`;
          const runRender = () =>
            this.renderer.renderComicVersion({
              comicId: ctx.comicId!,
              versionId: ctx.comicVersionId!,
              layoutMode: input.layoutMode,
              skipTextOverlay: input.skipTextOverlay,
            });

          const rendered = this.idempotency
            ? await this.idempotency.execute({
                key: idemKey,
                scope: "render_version",
                payload: {
                  comicId: ctx.comicId,
                  versionId: ctx.comicVersionId,
                  layoutMode: input.layoutMode,
                },
                ownerId: ctx.ownerId,
                handler: runRender,
              })
            : await runRender();

          ctx.updateRunPatch({ currentPhase: "RENDER" });

          const pageCount =
            (rendered as any)?.pages?.length ??
            (rendered as any)?.renderedPages?.length ??
            0;

          return {
            ok: true,
            phase: "RENDER",
            summary: `Đã render xong ${pageCount} slide PNG 1080×1350 (${input.layoutMode}). Bước tiếp theo: gọi generate_platform_captions.`,
            data: {
              comicId: ctx.comicId,
              versionId: ctx.comicVersionId,
              layoutMode: input.layoutMode,
              pageCount,
            },
          };
        },
      },
    ];
  }
}
