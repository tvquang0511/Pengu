import { Injectable, Optional } from "@nestjs/common";
import { z } from "zod";
import { PrismaService } from "../../../database/prisma.service.js";
import { AiService } from "../../ai/ai.service.js";
import { BrandKitsService } from "../../brand-kits/brand-kits.service.js";
import { normalizeStoryDirection } from "../../comics/directions/index.js";
import { ApifyDiscoveryService } from "../../discovery/apify/apify-discovery.service.js";
import { DiscoveryCandidatesService } from "../../discovery/discovery-candidates.service.js";
import { DiscoverySourcesService } from "../../discovery/discovery-sources.service.js";
import {
  AiOverrideInputSchema,
  type AgentToolDefinition,
} from "./agent-tool.interface.js";
import { optionalUuidSchema } from "./schema-helpers.util.js";

const FREE_SOURCE_TYPES = new Set([
  "RSS",
  "REDDIT",
  "YOUTUBE_TRANSCRIPT",
  "YOUTUBE_COMMENTS",
]);

@Injectable()
export class DiscoveryToolsProvider {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brandKits: BrandKitsService,
    private readonly candidates: DiscoveryCandidatesService,
    private readonly sources: DiscoverySourcesService,
    private readonly aiService: AiService,
    @Optional() private readonly apifyDiscovery?: ApifyDiscoveryService,
  ) {}

  getTools(): AgentToolDefinition[] {
    return [
      {
        name: "get_active_brand_kit",
        description:
          "Đọc Brand Kit đang áp dụng (tên kênh, giọng văn, hướng kể chuyện mặc định, số khung mặc định, hashtag bank, trang FB/IG mặc định).",
        phase: "INIT",
        inputSchema: z.object({
          brandKitId: optionalUuidSchema,
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            brandKitId: {
              type: "string",
              description: "UUID của Brand Kit (bỏ trống để lấy mặc định).",
            },
          },
        },
        execute: async (input, ctx) => {
          const kit = await this.brandKits.findByIdOrDefault(
            input.brandKitId ?? ctx.brandKitId,
            ctx.ownerId,
          );
          ctx.state.brandKitName = kit.name;
          ctx.state.selectedDirection =
            ctx.state.selectedDirection ?? kit.defaultDirection;
          ctx.state.selectedPanelCount =
            ctx.state.selectedPanelCount ?? kit.defaultPanelCount;

          return {
            ok: true,
            phase: "INIT",
            summary: `Đã đọc Brand Kit "${kit.name}" (Hướng mặc định: ${kit.defaultDirection}, ${kit.defaultPanelCount} khung).`,
            data: {
              id: kit.id,
              name: kit.name,
              toneOfVoice: kit.toneOfVoice,
              defaultDirection: kit.defaultDirection,
              defaultArtStyleId: kit.defaultArtStyleId,
              defaultArtStyleName: kit.defaultArtStyleName,
              defaultPanelCount: kit.defaultPanelCount,
              hashtagBank: kit.hashtagBank.slice(0, 8),
              defaultFacebookAccountId: kit.defaultFacebookAccountId,
              defaultInstagramAccountId: kit.defaultInstagramAccountId,
              postingNotes: kit.postingNotes,
            },
          };
        },
      },

      {
        name: "list_story_candidates",
        description:
          "Liệt kê top ứng viên truyện trong Hộp duyệt (gọn, đã kèm điểm số và hướng đi gợi ý).",
        phase: "DISCOVERY",
        inputSchema: z.object({
          decision: z.enum(["PENDING", "APPROVED", "ALL"]).optional().default("PENDING"),
          minScore: z.number().min(0).max(100).optional(),
          limit: z.number().int().min(1).max(15).optional().default(8),
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            decision: {
              type: "string",
              enum: ["PENDING", "APPROVED", "ALL"],
              description: "Lọc theo trạng thái duyệt.",
            },
            minScore: {
              type: "number",
              description: "Điểm tối thiểu (0-100).",
            },
            limit: {
              type: "integer",
              description: "Số lượng bài tối đa trả về (1-15).",
            },
          },
        },
        execute: async (input) => {
          const list = await this.candidates.listCandidates({
            decision: input.decision === "ALL" ? undefined : input.decision,
            minScore: input.minScore,
          });
          const items = (Array.isArray(list) ? list : [])
            .slice(0, input.limit)
            .map((item: any) => ({
              storyId: item.id,
              title: String(item.title ?? "").slice(0, 140),
              language: item.language ?? "vi",
              decision: item.decision ?? "PENDING",
              overallScore: item.score?.overall ?? null,
              suggestedDirection:
                item.directionRecommendations?.[0]?.direction ?? null,
              suggestedPanelCount:
                item.directionRecommendations?.[0]?.recommendedPanelCount ??
                null,
              hasComic: Array.isArray(item.comics) && item.comics.length > 0,
              snippet: String(item.originalText ?? "")
                .replace(/\s+/g, " ")
                .slice(0, 320),
            }));

          const previewLines = items
            .slice(0, 5)
            .map(
              (c, idx) =>
                `${idx + 1}) storyId="${c.storyId}" | "${c.title}" (${c.overallScore ?? "chưa chấm"}đ, ${c.language})`,
            )
            .join("\n");

          return {
            ok: true,
            phase: "DISCOVERY",
            summary:
              items.length > 0
                ? `Tìm thấy ${items.length} ứng viên truyện (${input.decision}). Top ứng viên:\n${previewLines}\nHãy chọn 1 storyId UUID chính xác ở trên để gọi select_and_prepare_story.`
                : `Không có ứng viên nào ở trạng thái ${input.decision}. Có thể gọi collect_fresh_candidates hoặc lọc APPROVED.`,
            data: { count: items.length, candidates: items },
          };
        },
      },

      {
        name: "collect_fresh_candidates",
        description:
          "Quét thêm truyện mới từ các nguồn MIỄN PHÍ đang bật (RSS, Reddit, YouTube). Không gọi Apify trả phí.",
        phase: "DISCOVERY",
        inputSchema: z.object({
          maxSources: z.number().int().min(1).max(5).optional().default(2),
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            maxSources: {
              type: "integer",
              description: "Số nguồn miễn phí tối đa sẽ quét (1-5).",
            },
          },
        },
        execute: async (input) => {
          const allSources = await this.sources.listSources();
          const eligible = allSources
            .filter(
              (s: any) =>
                s.isEnabled &&
                FREE_SOURCE_TYPES.has(String(s.type ?? "").toUpperCase()),
            )
            .slice(0, input.maxSources);

          if (eligible.length === 0) {
            return {
              ok: true,
              phase: "DISCOVERY",
              summary:
                "Không có nguồn săn truyện miễn phí nào đang bật (RSS/Reddit/YouTube).",
              data: { sourcesRun: 0, collected: 0 },
            };
          }

          let collected = 0;
          const results: Array<{ name: string; ok: boolean; saved?: number }> =
            [];
          for (const src of eligible) {
            try {
              const res: any = await this.sources.runSource(src.id);
              const saved = Number(res?.savedCount ?? res?.createdCount ?? 0);
              collected += saved;
              results.push({ name: src.name, ok: true, saved });
            } catch {
              results.push({ name: src.name, ok: false });
            }
          }

          return {
            ok: true,
            phase: "DISCOVERY",
            summary: `Đã quét ${eligible.length} nguồn miễn phí, thu thập thêm ${collected} bài mới.`,
            data: { sourcesRun: eligible.length, collected, results },
          };
        },
      },

      {
        name: "collect_apify_and_viral_trends",
        description:
          "Làm việc với nguồn Apify Viral Radar (TikTok/Facebook/Instagram): đồng bộ & liệt kê trend đang có ('sync_and_list'), kích hoạt quét nguồn Apify đang bật ('trigger_scan'), hoặc remix 1 trend thành Story mới ('remix_trend'). Chỉ dùng khi người dùng yêu cầu cào/lấy dữ liệu bằng Apify.",
        phase: "DISCOVERY",
        inputSchema: z.object({
          action: z
            .enum(["sync_and_list", "trigger_scan", "remix_trend"])
            .default("sync_and_list"),
          trendId: optionalUuidSchema,
          sourceId: optionalUuidSchema,
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            action: {
              type: "string",
              enum: ["sync_and_list", "trigger_scan", "remix_trend"],
              description:
                "sync_and_list: đồng bộ & xem các Viral Trend Apify; trigger_scan: chạy quét 1 nguồn Apify đang bật; remix_trend: biến trendId thành Story mới.",
            },
            trendId: {
              type: "string",
              description: "UUID của ViralTrendBrief (dùng khi action=remix_trend).",
            },
            sourceId: {
              type: "string",
              description: "UUID nguồn Apify (tùy chọn khi action=trigger_scan).",
            },
          },
          required: ["action"],
        },
        execute: async (input, ctx) => {
          if (!this.apifyDiscovery) {
            return {
              ok: false,
              errorCode: "APIFY_UNAVAILABLE",
              summary: "Module Apify chưa được bật trên hệ thống.",
            };
          }

          if (input.action === "remix_trend") {
            if (!input.trendId) {
              return {
                ok: false,
                errorCode: "MISSING_TREND_ID",
                summary:
                  "Cần truyền trendId (UUID) từ kết quả sync_and_list để remix thành truyện.",
              };
            }
            const remixed: any = await this.apifyDiscovery.generateStoryFromTrend(
              input.trendId,
            );
            const createdStoryId = remixed?.story?.id ?? remixed?.id;
            if (createdStoryId) {
              ctx.updateRunPatch({
                storyId: createdStoryId,
                currentPhase: "DISCOVERY",
              });
            }
            return {
              ok: true,
              phase: "DISCOVERY",
              summary: `Đã remix Viral Trend thành truyện mới storyId="${createdStoryId}" ("${remixed?.story?.title ?? remixed?.title ?? "Truyện từ Trend"}"). Bước tiếp theo: gọi select_and_prepare_story.`,
              data: {
                storyId: createdStoryId,
                title: remixed?.story?.title ?? remixed?.title,
              },
            };
          }

          if (input.action === "trigger_scan") {
            const allSources = await this.sources.listSources();
            const apifySources = allSources.filter(
              (s: any) =>
                s.isEnabled &&
                String(s.type ?? "").toUpperCase().startsWith("APIFY"),
            );
            const target = input.sourceId
              ? apifySources.find((s: any) => s.id === input.sourceId)
              : apifySources[0];
            if (!target) {
              return {
                ok: true,
                phase: "DISCOVERY",
                summary:
                  "Chưa có nguồn Apify nào đang bật trong 02 Săn truyện. Hãy gọi sync_and_list để xem các Trend đã cào sẵn hoặc list_story_candidates.",
                data: { apifySourcesCount: 0 },
              };
            }
            const triggered: any = await this.apifyDiscovery.triggerSourceRun(
              target.id,
            );
            ctx.state.pendingApify = {
              sourceId: target.id,
              sourceName: target.name,
              apifyRunId: triggered?.runId ?? triggered?.audit?.runId,
              startedAt: new Date().toISOString(),
              pollCount: 0,
            };
            ctx.updateRunPatch({ currentPhase: "DISCOVERY" });
            return {
              ok: true,
              phase: "DISCOVERY",
              yieldState: "WAITING_ASYNC",
              summary: `Đã kích hoạt cào dữ liệu mới bằng Apify từ nguồn "${target.name}" (runId=${ctx.state.pendingApify.apifyRunId ?? "started"}). Agent đang tự động chờ Apify cào xong (kiểm tra mỗi 20 giây, 0 tốn token) rồi sẽ tự thức dậy remix bài mới.`,
              data: {
                sourceId: target.id,
                sourceName: target.name,
                apifyRunId: ctx.state.pendingApify.apifyRunId,
                waitingAsync: true,
              },
            };
          }

          // sync_and_list
          await this.apifyDiscovery.syncAllPendingRuns().catch(() => undefined);
          const trendsRes: any = await this.apifyDiscovery.listTrends({
            status: "NEW",
          });
          const trends = (
            Array.isArray(trendsRes) ? trendsRes : trendsRes?.items ?? []
          )
            .slice(0, 5)
            .map((t: any) => ({
              trendId: t.id,
              platform: t.platform,
              topicTitle: t.topicTitle,
              avgViews: t.avgViews,
              recommendedDirection: t.recommendedDirection,
            }));

          const lines = trends
            .map(
              (t: any, i: number) =>
                `${i + 1}) trendId="${t.trendId}" | [${t.platform}] "${t.topicTitle}"`,
            )
            .join("\n");

          return {
            ok: true,
            phase: "DISCOVERY",
            summary:
              trends.length > 0
                ? `Đã đồng bộ Apify và tìm thấy ${trends.length} Viral Trend mới:\n${lines}\nHãy gọi collect_apify_and_viral_trends(action="remix_trend", trendId="...") để tạo truyện từ 1 trend.`
                : "Chưa có Viral Trend mới từ Apify. Bạn có thể gọi list_story_candidates để chọn bài trong Hộp duyệt.",
            data: { count: trends.length, trends },
          };
        },
      },

      {
        name: "select_and_prepare_story",
        description:
          "Chọn 1 storyId, tự động duyệt (APPROVED), dịch sang tiếng Việt nếu là tiếng Anh, và chạy chuyển thể bản thảo (Adaptation).",
        phase: "STORY_PREP",
        inputSchema: z.object({
          storyId: z.string().uuid(),
          targetDirection: z.string().max(50).optional(),
          targetPanelCount: z.number().int().min(4).max(16).optional(),
          aiOverride: AiOverrideInputSchema,
        }),
        parametersJsonSchema: {
          type: "object",
          properties: {
            storyId: { type: "string", description: "UUID của truyện đã chọn." },
            targetDirection: {
              type: "string",
              description:
                "Hướng kể chuyện (CLASSIC_CHARACTER, SYMBOLIC_ABSTRACT, POV_FIRST_PERSON, SLICE_OF_LIFE, CINEMATIC_DRAMA, COMEDY_GAG).",
            },
            targetPanelCount: {
              type: "integer",
              description: "Số khung tranh mong muốn (4-16).",
            },
            aiOverride: {
              type: "object",
              description: "Tùy chọn ghi đè mềm API/Model cho bước dịch/chuyển thể.",
              properties: {
                credentialId: { type: "string" },
                provider: { type: "string" },
                model: { type: "string" },
              },
            },
          },
          required: ["storyId"],
        },
        execute: async (input, ctx) => {
          const story = await this.prisma.story.findUnique({
            where: { id: input.storyId },
          });
          if (!story) {
            return {
              ok: false,
              errorCode: "STORY_NOT_FOUND",
              summary: `Không tìm thấy truyện với id=${input.storyId}.`,
            };
          }

          const direction = normalizeStoryDirection(
            input.targetDirection ??
              ctx.state.selectedDirection ??
              "SYMBOLIC_ABSTRACT",
          );
          const panelCount =
            input.targetPanelCount ?? ctx.state.selectedPanelCount ?? 8;

          let workingTitle = story.title;
          let workingText = story.originalText ?? story.summary ?? story.title;
          let localizedNow = false;
          const existingMeta =
            (story.metadata as Record<string, any> | null) ?? {};

          // 1. Auto-localize if non-Vietnamese and not yet localized
          if (
            story.language &&
            story.language.toLowerCase() !== "vi" &&
            !existingMeta?.localization?.localizedText
          ) {
            const loc = await this.aiService.localizeStory({
              title: story.title,
              originalText: workingText,
              sourceLanguage: story.language,
            });
            workingTitle = loc.result.title || story.title;
            workingText = loc.result.localizedText || workingText;
            localizedNow = true;
            existingMeta.localization = {
              title: workingTitle,
              localizedText: workingText,
              culturalNotes: loc.result.culturalNotes,
              activeVersion: "translation",
              localizedAt: new Date().toISOString(),
            };
          } else if (existingMeta?.localization?.localizedText) {
            workingTitle = existingMeta.localization.title || story.title;
            workingText = existingMeta.localization.localizedText;
          }

          // 2. Run Story Adaptation synchronously so Agent immediately has adaptation
          const adapted = await this.aiService.adaptStory({
            title: workingTitle,
            originalText: workingText,
            language: "vi",
            targetPanelCount: panelCount,
            direction,
          });

          const nextMeta = {
            ...existingMeta,
            discovery: {
              ...(existingMeta.discovery ?? {}),
              decision: "APPROVED",
              decidedAt: new Date().toISOString(),
            },
            adaptation: {
              ...adapted.result,
              direction,
              targetPanelCount: panelCount,
              adaptedAt: new Date().toISOString(),
              approvedAt: new Date().toISOString(),
              provider: adapted.telemetry.provider,
              model: adapted.telemetry.model,
            },
          };

          await this.prisma.story.update({
            where: { id: story.id },
            data: {
              title: workingTitle,
              summary: adapted.result.summary,
              status: "READY",
              metadata: nextMeta as any,
            },
          });

          // Sync adapted characters into DB `characters` table so character-based directions have full character sheets
          const adaptedChars = Array.isArray(adapted.result.characters)
            ? adapted.result.characters
            : [];
          if (adaptedChars.length > 0) {
            const existingChars = await this.prisma.character.findMany({
              where: { storyId: story.id },
              select: { id: true, name: true },
            });
            const existingNames = new Set(
              existingChars.map((c) => c.name.trim().toLowerCase()),
            );
            for (const ch of adaptedChars) {
              const name = String(ch?.name ?? "").trim();
              if (!name || existingNames.has(name.toLowerCase())) continue;
              await this.prisma.character.create({
                data: {
                  storyId: story.id,
                  name: name.slice(0, 255),
                  description: ch.description ?? null,
                  appearance: (ch.appearance ?? {}) as any,
                  personality: (ch.personality ?? {}) as any,
                  clothing: (ch.clothing ?? {}) as any,
                },
              });
              existingNames.add(name.toLowerCase());
            }
          }

          ctx.state.selectedDirection = direction;
          ctx.state.selectedPanelCount = panelCount;
          ctx.updateRunPatch({
            storyId: story.id,
            currentPhase: "STORY_PREP",
          });

          return {
            ok: true,
            phase: "STORY_PREP",
            summary: `Đã chuẩn bị xong truyện "${workingTitle}"${localizedNow ? " (đã dịch Việt)" : ""} theo hướng ${direction} (${panelCount} khung). Bước tiếp theo: gọi create_comic_and_storyboard.`,
            data: {
              storyId: story.id,
              title: workingTitle,
              direction,
              targetPanelCount: panelCount,
              localizedNow,
              openingHook: adapted.result.openingHook,
              characterCount: adapted.result.characters?.length ?? 0,
            },
          };
        },
      },
    ];
  }
}
