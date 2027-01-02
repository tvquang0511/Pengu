import { Injectable, Optional } from "@nestjs/common";
import { z } from "zod";
import { IdempotencyService } from "../../../core/idempotency/idempotency.service.js";
import { BrandKitsService } from "../../brand-kits/brand-kits.service.js";
import { PublishPackageService } from "../../publish/publish-package.service.js";
import { SocialPublishService } from "../../publish/social-publish.service.js";
import {
  AiOverrideInputSchema,
  type AgentToolDefinition,
} from "./agent-tool.interface.js";

@Injectable()
export class PublishAndControlToolsProvider {
  constructor(
    private readonly brandKits: BrandKitsService,
    private readonly publishPackage: PublishPackageService,
    private readonly socialPublish: SocialPublishService,
    @Optional() private readonly idempotency?: IdempotencyService,
  ) {}

  getTools(): AgentToolDefinition[] {
    return [
      {
        name: "request_human_approval",
        description:
          "Tạm dừng phiên Agent ở một Checkpoint (STORYBOARD / ARTWORK_EXTENSION / PUBLISH) để chờ người dùng duyệt và bấm Tiếp tục.",
        phase: "APPROVAL",
        inputSchema: z.object({
          checkpoint: z.enum(["STORYBOARD", "ARTWORK_EXTENSION", "PUBLISH"]),
          message: z.string().min(4).max(1000),
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            checkpoint: {
              type: "string",
              enum: ["STORYBOARD", "ARTWORK_EXTENSION", "PUBLISH"],
              description: "Điểm kiểm duyệt cần xin ý kiến người dùng.",
            },
            message: {
              type: "string",
              description: "Tóm tắt ngắn gọn tình trạng để người dùng duyệt.",
            },
          },
          required: ["checkpoint", "message"],
        },
        execute: async (input, ctx) => {
          ctx.updateRunPatch({
            currentPhase: "APPROVAL",
            pendingCheckpoint: input.checkpoint,
            checkpointSummary: input.message,
          });
          return {
            ok: true,
            phase: "APPROVAL",
            yieldState: "WAITING_APPROVAL",
            checkpoint: input.checkpoint,
            summary: `Đã tạm dừng tại Checkpoint ${input.checkpoint}: ${input.message}`,
            data: {
              checkpoint: input.checkpoint,
              message: input.message,
            },
          };
        },
      },

      {
        name: "generate_platform_captions",
        description:
          "Sinh Smart Caption + Hashtag + CTA chuẩn cho từng nền tảng (FACEBOOK, INSTAGRAM, TIKTOK) dựa trên Brand Kit.",
        phase: "CAPTION",
        inputSchema: z.object({
          platforms: z
            .array(z.enum(["FACEBOOK", "INSTAGRAM", "TIKTOK"]))
            .min(1)
            .max(3)
            .optional()
            .default(["FACEBOOK", "INSTAGRAM"]),
          customNote: z.string().max(400).optional(),
          aiOverride: AiOverrideInputSchema,
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            platforms: {
              type: "array",
              items: {
                type: "string",
                enum: ["FACEBOOK", "INSTAGRAM", "TIKTOK"],
              },
              description: "Danh sách nền tảng cần viết caption.",
            },
            customNote: {
              type: "string",
              description: "Ghi chú thêm cho giọng văn caption.",
            },
          },
        },
        execute: async (input, ctx) => {
          if (!ctx.comicId) {
            return {
              ok: false,
              errorCode: "MISSING_COMIC_ID",
              summary: "Chưa có comicId để sinh caption.",
            };
          }

          ctx.state.captions = ctx.state.captions ?? {};
          const generated: Record<string, { preview: string; hashtagCount: number }> =
            {};

          for (const platform of input.platforms) {
            const res = await this.publishPackage.generateSmartCaption(
              ctx.comicId,
              {
                platform,
                versionId: ctx.comicVersionId ?? undefined,
                brandKitId: ctx.brandKitId ?? undefined,
                customNote: input.customNote,
              },
            );
            ctx.state.captions[platform] = {
              platform,
              caption: res.fullCaption,
              hashtags: res.hashtags,
              cta: res.cta,
              provider: res.provider,
            };
            generated[platform] = {
              preview: res.fullCaption.slice(0, 140),
              hashtagCount: res.hashtags.length,
            };
          }

          ctx.updateRunPatch({ currentPhase: "CAPTION" });

          return {
            ok: true,
            phase: "CAPTION",
            summary: `Đã sinh Smart Caption cho ${input.platforms.join(", ")}.`,
            data: { platforms: input.platforms, generated },
          };
        },
      },

      {
        name: "schedule_social_publish",
        description:
          "Lên lịch hoặc đăng bài bộ truyện lên nhiều kênh / Nhóm kênh đã kết nối (Facebook, Instagram, Telegram, Webhook, TikTok) với caption riêng từng nền tảng & khung giờ vàng.",
        phase: "PUBLISH",
        inputSchema: z.object({
          accountIds: z.array(z.string().uuid()).optional(),
          channelGroupId: z.string().uuid().optional(),
          scheduledAt: z.string().optional(),
          staggerMinutes: z.number().int().min(0).max(1440).optional(),
          useNextPreferredSlot: z.boolean().optional(),
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            accountIds: {
              type: "array",
              items: { type: "string" },
              description:
                "Danh sách SocialAccount UUID (bỏ trống để lấy từ Brand Kit hoặc Nhóm kênh mặc định).",
            },
            channelGroupId: {
              type: "string",
              description:
                "UUID của Nhóm kênh (SocialChannelGroup) nếu muốn đăng đồng loạt cả cụm kênh.",
            },
            scheduledAt: {
              type: "string",
              description:
                "Thời gian hẹn đăng chuẩn ISO-8601 (bỏ trống để đăng ngay hoặc dùng khung giờ vàng).",
            },
            staggerMinutes: {
              type: "number",
              description: "Số phút đăng lệch nhau giữa các kênh để chống spam.",
            },
            useNextPreferredSlot: {
              type: "boolean",
              description:
                "Nếu true, tự động chọn khung giờ vàng tiếp theo đã cấu hình trên từng kênh.",
            },
          },
        },
        execute: async (input, ctx) => {
          if (!ctx.comicId || !ctx.comicVersionId) {
            return {
              ok: false,
              errorCode: "MISSING_COMIC_VERSION",
              summary: "Chưa có ComicVersion đã render để đăng bài.",
            };
          }

          // HARD CODE GUARDRAIL: Never publish without human approval unless FULL_AUTONOMOUS + lint passed
          const approved = ctx.state.approvedCheckpoints ?? [];
          const lintPassed = Boolean(ctx.state.lastLint?.passed);
          if (
            ctx.autonomyMode !== "FULL_AUTONOMOUS" &&
            !approved.includes("PUBLISH")
          ) {
            const msg =
              "Chốt chặn an toàn: Bộ truyện đã render & viết xong Caption. Vui lòng duyệt để Agent lên lịch đăng MXH.";
            ctx.updateRunPatch({
              currentPhase: "APPROVAL",
              pendingCheckpoint: "PUBLISH",
              checkpointSummary: msg,
            });
            return {
              ok: true,
              phase: "APPROVAL",
              yieldState: "WAITING_APPROVAL",
              checkpoint: "PUBLISH",
              summary: msg,
            };
          }

          if (ctx.autonomyMode === "FULL_AUTONOMOUS" && !lintPassed) {
            const msg =
              "Hạ cấp an toàn: Chế độ FULL_AUTONOMOUS yêu cầu Storyboard Linter đạt chuẩn (>= 80 & 0 lỗi) mới được tự đăng. Vui lòng kiểm tra và duyệt thủ công.";
            ctx.updateRunPatch({
              currentPhase: "APPROVAL",
              pendingCheckpoint: "PUBLISH",
              checkpointSummary: msg,
            });
            return {
              ok: true,
              phase: "APPROVAL",
              yieldState: "WAITING_APPROVAL",
              checkpoint: "PUBLISH",
              summary: msg,
            };
          }

          const kit = await this.brandKits.findByIdOrDefault(
            ctx.brandKitId,
            ctx.ownerId,
          );
          const resolvedAccountIds =
            input.accountIds && input.accountIds.length > 0
              ? input.accountIds
              : [
                  kit.defaultFacebookAccountId,
                  kit.defaultInstagramAccountId,
                ].filter((id): id is string => Boolean(id));

          if (resolvedAccountIds.length === 0 && !input.channelGroupId) {
            return {
              ok: true,
              phase: "PUBLISH",
              summary:
                "Chưa có kênh hoặc Nhóm kênh mặc định nào trong Brand Kit. Đã sẵn sàng gói xuất bản để tải xuống thủ công; hãy gọi complete_agent_run.",
              data: { published: false, reason: "NO_SOCIAL_ACCOUNTS" },
            };
          }

          const captionsByPlatform: Record<string, string> = {};
          if (ctx.state.captions?.FACEBOOK?.caption) {
            captionsByPlatform.FACEBOOK = ctx.state.captions.FACEBOOK.caption;
          }
          if (ctx.state.captions?.INSTAGRAM?.caption) {
            captionsByPlatform.INSTAGRAM = ctx.state.captions.INSTAGRAM.caption;
          }
          if (ctx.state.captions?.TIKTOK?.caption) {
            captionsByPlatform.TIKTOK = ctx.state.captions.TIKTOK.caption;
          }

          const captionText =
            captionsByPlatform.FACEBOOK ??
            captionsByPlatform.INSTAGRAM ??
            captionsByPlatform.TIKTOK ??
            "Câu chuyện mới từ Pengu.";

          const idemKey = `agent:${ctx.runId}:publish:${ctx.comicVersionId}`;
          const publishPayload = {
            versionId: ctx.comicVersionId,
            ...(resolvedAccountIds.length > 0
              ? { accountIds: resolvedAccountIds }
              : {}),
            ...(input.channelGroupId
              ? { channelGroupId: input.channelGroupId }
              : {}),
            caption: captionText,
            ...(Object.keys(captionsByPlatform).length > 0
              ? { captionsByPlatform }
              : {}),
            scheduledAt: input.scheduledAt,
            staggerMinutes: input.staggerMinutes,
            useNextPreferredSlot: input.useNextPreferredSlot,
          };

          const runPublish = () =>
            this.socialPublish.createPublishJobs(
              ctx.comicId!,
              publishPayload,
              ctx.ownerId,
            );

          const res = this.idempotency
            ? await this.idempotency.execute({
                key: idemKey,
                scope: "social_publish",
                payload: {
                  comicId: ctx.comicId,
                  ...publishPayload,
                },
                ownerId: ctx.ownerId,
                handler: runPublish,
              })
            : await runPublish();

          const jobsCreated = Array.isArray((res as any)?.jobs)
            ? (res as any).jobs.length
            : resolvedAccountIds.length;

          ctx.updateRunPatch({ currentPhase: "PUBLISH" });

          return {
            ok: true,
            phase: "PUBLISH",
            summary: `Đã tạo ${jobsCreated} lệnh xuất bản đa kênh. Hãy gọi complete_agent_run để kết thúc phiên.`,
            data: {
              accountCount: jobsCreated,
              jobsCreated,
              batchId: (res as any)?.batchId ?? null,
            },
          };
        },
      },

      {
        name: "complete_agent_run",
        description:
          "Đóng phiên chạy Agent khi đã hoàn tất toàn bộ mục tiêu và ghi lại bản tóm tắt kết quả cuối cùng.",
        phase: "DONE",
        inputSchema: z.object({
          finalSummary: z.string().min(4).max(1500),
          status: z
            .enum(["COMPLETED", "NEEDS_REVIEW"])
            .optional()
            .default("COMPLETED"),
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            finalSummary: {
              type: "string",
              description: "Tóm tắt kết quả sản xuất cuối cùng bằng tiếng Việt.",
            },
            status: {
              type: "string",
              enum: ["COMPLETED", "NEEDS_REVIEW"],
            },
          },
          required: ["finalSummary"],
        },
        execute: async (input, ctx) => {
          ctx.updateRunPatch({
            currentPhase: "DONE",
            finalSummary: input.finalSummary,
          });
          return {
            ok: true,
            phase: "DONE",
            yieldState: "COMPLETED",
            summary: input.finalSummary,
            data: { status: input.status },
          };
        },
      },
    ];
  }
}
