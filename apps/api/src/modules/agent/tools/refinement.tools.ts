import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../../database/prisma.service.js";
import { ImageQueueService } from "../../../queue/image-queue.service.js";
import type { RequestedImageProvider } from "../../images/image-generation.service.js";
import {
  AiOverrideInputSchema,
  type AgentToolDefinition,
} from "./agent-tool.interface.js";

@Injectable()
export class RefinementToolsProvider {
  constructor(
    private readonly prisma: PrismaService,
    private readonly imageQueue: ImageQueueService,
  ) {}

  getTools(): AgentToolDefinition[] {
    return [
      {
        name: "create_story_from_raw_text",
        description:
          "Tạo một bản ghi Story mới từ cốt truyện thô / tâm sự / ý tưởng mà người dùng dán trực tiếp vào khung chat (khi chưa có storyId sẵn).",
        phase: "DISCOVERY",
        inputSchema: z.object({
          title: z.string().min(2).max(400).optional(),
          rawText: z.string().min(20).max(16000),
          sourceUrl: z.string().max(1000).optional(),
          language: z.string().max(10).optional().default("vi"),
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "Tiêu đề ngắn gọn cho câu chuyện.",
            },
            rawText: {
              type: "string",
              description: "Toàn văn cốt truyện hoặc ý tưởng người dùng cung cấp.",
            },
            sourceUrl: {
              type: "string",
              description: "Đường dẫn gốc nếu người dùng có dán link.",
            },
            language: {
              type: "string",
              description: "Mã ngôn ngữ ('vi' hoặc 'en').",
            },
          },
          required: ["rawText"],
        },
        execute: async (input, ctx) => {
          const cleanText = input.rawText.trim();
          const derivedTitle =
            input.title?.trim() ||
            cleanText.split(/[\n.!?]/)[0]?.trim().slice(0, 90) ||
            "Câu chuyện mới từ Agent";

          const created = await this.prisma.story.create({
            data: {
              title: derivedTitle,
              originalText: cleanText,
              sourceUrl: input.sourceUrl?.trim() || null,
              sourceTitle: "Nhập trực tiếp qua 07 Agent",
              language: input.language || "vi",
              status: "DRAFT",
              metadata: {
                discovery: {
                  sourceName: "07 Agent Chat",
                  decision: "APPROVED",
                  createdByAgentRunId: ctx.runId,
                },
              } as any,
            },
          });

          ctx.updateRunPatch({
            storyId: created.id,
            currentPhase: "DISCOVERY",
          });

          return {
            ok: true,
            phase: "DISCOVERY",
            summary: `Đã tiếp nhận và lưu câu chuyện "${created.title}". Bước tiếp theo: gọi select_and_prepare_story.`,
            data: {
              storyId: created.id,
              title: created.title,
              language: created.language,
            },
          };
        },
      },

      {
        name: "revise_storyboard_panels",
        description:
          "Chỉnh sửa trực tiếp lời dẫn (narration), câu thoại (dialogueText), mô tả cảnh hoặc prompt vẽ của một vài khung tranh cụ thể theo yêu cầu chat của người dùng mà không làm mất các khung khác.",
        phase: "STORYBOARD",
        inputSchema: z.object({
          edits: z
            .array(
              z.object({
                panelNumber: z.number().int().min(1).max(24),
                narration: z.string().max(500).optional(),
                dialogueText: z.string().max(300).optional(),
                speaker: z.string().max(80).optional(),
                sceneDescription: z.string().max(1000).optional(),
                imagePrompt: z.string().max(1500).optional(),
              }),
            )
            .min(1)
            .max(12),
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            edits: {
              type: "array",
              description: "Danh sách các khung cần chỉnh sửa.",
              items: {
                type: "object",
                properties: {
                  panelNumber: { type: "integer" },
                  narration: { type: "string" },
                  dialogueText: { type: "string" },
                  speaker: { type: "string" },
                  sceneDescription: { type: "string" },
                  imagePrompt: { type: "string" },
                },
                required: ["panelNumber"],
              },
            },
          },
          required: ["edits"],
        },
        execute: async (input, ctx) => {
          if (!ctx.comicVersionId) {
            return {
              ok: false,
              errorCode: "MISSING_COMIC_VERSION",
              summary: "Chưa có Storyboard để chỉnh sửa.",
            };
          }

          const panels = await this.prisma.panel.findMany({
            where: { comicVersionId: ctx.comicVersionId },
            orderBy: { panelNumber: "asc" },
          });
          const byNum = new Map(panels.map((p) => [p.panelNumber, p]));
          const updatedNumbers: number[] = [];

          for (const edit of input.edits) {
            const target = byNum.get(edit.panelNumber);
            if (!target) continue;

            const updateData: Record<string, unknown> = {};
            if (edit.narration !== undefined) {
              updateData.narration = edit.narration.trim();
            }
            if (edit.sceneDescription !== undefined) {
              updateData.sceneDescription = edit.sceneDescription.trim();
            }
            if (edit.imagePrompt !== undefined) {
              updateData.imagePrompt = edit.imagePrompt.trim();
            }
            if (edit.dialogueText !== undefined) {
              const trimmed = edit.dialogueText.trim();
              updateData.dialogue = trimmed
                ? [
                    {
                      speaker: edit.speaker?.trim() || "Nhân vật",
                      text: trimmed,
                      position: "top-left",
                    },
                  ]
                : [];
            }

            if (Object.keys(updateData).length > 0) {
              await this.prisma.panel.update({
                where: { id: target.id },
                data: updateData as any,
              });
              updatedNumbers.push(edit.panelNumber);
            }
          }

          if (updatedNumbers.length === 0) {
            return {
              ok: false,
              errorCode: "NO_PANELS_UPDATED",
              summary: "Không tìm thấy số khung phù hợp để cập nhật.",
            };
          }

          ctx.updateRunPatch({ currentPhase: "STORYBOARD" });

          return {
            ok: true,
            phase: "STORYBOARD",
            summary: `Đã cập nhật nội dung khung ${updatedNumbers.join(", ")}. Nếu đã vẽ ảnh trước đó, hãy gọi render_comic_slides để cập nhật chữ trên slide, hoặc gọi request_human_approval để người dùng xem lại.`,
            data: { updatedPanels: updatedNumbers },
          };
        },
      },

      {
        name: "regenerate_specific_panels",
        description:
          "Vẽ lại riêng một số khung tranh cụ thể (VD: [3, 5]) theo yêu cầu sửa của người dùng, giữ nguyên các khung đã ưng ý.",
        phase: "ARTWORK",
        inputSchema: z.object({
          panelNumbers: z.array(z.number().int().min(1).max(24)).min(1).max(8),
          provider: z
            .enum([
              "auto",
              "cloudflare",
              "huggingface",
              "together",
              "pollinations",
              "gemini",
              "openai",
            ])
            .optional()
            .default("auto"),
          aiOverride: AiOverrideInputSchema,
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            panelNumbers: {
              type: "array",
              items: { type: "integer" },
              description: "Danh sách số thứ tự các khung cần vẽ lại.",
            },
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
            },
          },
          required: ["panelNumbers"],
        },
        execute: async (input, ctx) => {
          if (!ctx.comicVersionId) {
            return {
              ok: false,
              errorCode: "MISSING_COMIC_VERSION",
              summary: "Chưa có ComicVersion để vẽ lại khung tranh.",
            };
          }

          const panels = await this.prisma.panel.findMany({
            where: {
              comicVersionId: ctx.comicVersionId,
              panelNumber: { in: input.panelNumbers },
            },
            orderBy: { panelNumber: "asc" },
          });

          if (panels.length === 0) {
            return {
              ok: false,
              errorCode: "PANELS_NOT_FOUND",
              summary: `Không tìm thấy các khung ${input.panelNumbers.join(", ")} để vẽ lại.`,
            };
          }

          if (ctx.artworkStrategy === "PAUSE_FOR_WEB_EXTENSION") {
            ctx.updateRunPatch({
              currentPhase: "ARTWORK",
              pendingCheckpoint: "ARTWORK_EXTENSION",
              checkpointSummary: `Đang chờ bạn đẩy ảnh mới cho khung ${panels.map((p) => p.panelNumber).join(", ")} từ Chrome Extension Gemini.`,
            });
            return {
              ok: true,
              phase: "ARTWORK",
              yieldState: "WAITING_APPROVAL",
              checkpoint: "ARTWORK_EXTENSION",
              summary: `Tạm dừng chờ đẩy lại ảnh cho khung ${panels.map((p) => p.panelNumber).join(", ")}.`,
            };
          }

          const requestedProvider = (input.provider ??
            "auto") as RequestedImageProvider;
          for (const panel of panels) {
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
            summary: `Đã đưa khung ${panels.map((p) => p.panelNumber).join(", ")} vào hàng đợi vẽ lại (${requestedProvider}).`,
            data: {
              enqueued: panels.length,
              panelNumbers: panels.map((p) => p.panelNumber),
              provider: requestedProvider,
            },
          };
        },
      },
    ];
  }
}
