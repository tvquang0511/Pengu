import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { PrismaService } from "../../../database/prisma.service.js";
import { AiService } from "../../ai/ai.service.js";
import { DiscoveryIngestService } from "../discovery-ingest.service.js";
import { cleanUrl, type CollectedItem } from "../engine/index.js";
import { ApifyClientService } from "./apify.client.js";
import {
  detectCompetitorOutliers,
  normalizeAndFilterViralPosts,
  type ApifySocialPlatform,
  type NormalizedSocialPost,
} from "./apify-normalizer.util.js";

const DEFAULT_ACTORS: Record<ApifySocialPlatform, string> = {
  FACEBOOK: "apify~facebook-posts-scraper",
  TIKTOK: "a8lETyMNCF1YNLmWZ",
  INSTAGRAM: "apify~instagram-scraper",
};

function parseStringList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((v) => (typeof v === "string" ? v.trim() : ""))
      .filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw
      .split(/[\n,;]+/)
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function buildStoryTitleFromPost(post: NormalizedSocialPost): string {
  const firstLine = post.text
    .split(/\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 8);
  const candidate = firstLine ?? post.text;
  return candidate.length > 120
    ? `${candidate.slice(0, 117).trim()}...`
    : candidate;
}

@Injectable()
export class ApifyDiscoveryService {
  private readonly logger = new Logger(ApifyDiscoveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly apifyClient: ApifyClientService,
    private readonly ingestService: DiscoveryIngestService,
    private readonly aiService: AiService,
  ) {}

  getStatus() {
    const publicWebhook = this.apifyClient.getPublicWebhookUrl();
    return {
      configured: this.apifyClient.isConfigured(),
      hasWebhookSecret: this.apifyClient.getWebhookSecret().length > 0,
      webhookUrl: publicWebhook,
      supportedActors: DEFAULT_ACTORS,
    };
  }

  private resolvePlatform(
    sourceType: string,
    config: Record<string, unknown>,
  ): ApifySocialPlatform {
    if (sourceType === "APIFY_FB_CONFESSION") return "FACEBOOK";
    const raw = String(config.platform ?? "TIKTOK")
      .trim()
      .toUpperCase();
    if (raw === "INSTAGRAM") return "INSTAGRAM";
    if (raw === "FACEBOOK") return "FACEBOOK";
    return "TIKTOK";
  }

  private buildActorRequest(
    sourceType: string,
    config: Record<string, unknown>,
  ): { actorId: string; platform: ApifySocialPlatform; input: Record<string, unknown> } {
    const platform = this.resolvePlatform(sourceType, config);
    const rawActorId =
      typeof config.actorId === "string" && config.actorId.trim()
        ? config.actorId.trim()
        : "";
    const customActorId =
      !rawActorId || rawActorId === "clockworks~free-tiktok-scraper"
        ? DEFAULT_ACTORS[platform]
        : rawActorId;

    const limit = Math.min(Math.max(Number(config.limit) || 15, 5), 30);

    if (platform === "FACEBOOK") {
      const pageUrls = parseStringList(config.pageUrls ?? config.urls);
      if (pageUrls.length === 0) {
        throw new BadRequestException(
          "Nguồn Apify Facebook cần ít nhất 1 URL Page Confession (config.pageUrls).",
        );
      }
      return {
        actorId: customActorId,
        platform,
        input: {
          startUrls: pageUrls.map((url) => ({ url })),
          resultsLimit: limit,
        },
      };
    }

    if (platform === "INSTAGRAM") {
      const rawCompetitors = parseStringList(
        config.competitors ?? config.profiles,
      );
      const hashtags = parseStringList(config.hashtags).map((h) =>
        h.replace(/^#/, ""),
      );
      const directUrls = [
        ...parseStringList(config.urls ?? config.pageUrls),
        ...rawCompetitors.map((c) => {
          if (/^https?:\/\//i.test(c)) return c;
          const cleanHandle = c.replace(/^@/, "").replace(/\/+$/, "");
          return `https://www.instagram.com/${encodeURIComponent(cleanHandle)}/`;
        }),
      ];
      if (hashtags.length === 0 && directUrls.length === 0) {
        throw new BadRequestException(
          "Nguồn Apify Instagram cần ít nhất 1 hashtag, username đối thủ hoặc URL trang.",
        );
      }
      const startUrls =
        directUrls.length > 0
          ? directUrls
          : hashtags.map(
              (tag) => `https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`,
            );
      return {
        actorId: customActorId,
        platform,
        input: {
          directUrls: startUrls,
          resultsType: "posts",
          resultsLimit: sourceType === "APIFY_COMPETITOR" ? Math.max(limit, 20) : limit,
        },
      };
    }

    // TIKTOK (default: cheap TikTok Search Scraper a8lETyMNCF1YNLmWZ @ $0.40/1k)
    const searchQueries = parseStringList(
      config.searchQueries ?? config.hashtags ?? config.queries,
    ).map((h) => h.replace(/^#/, ""));
    const rawProfiles = parseStringList(
      config.competitors ?? config.profiles ?? config.urls,
    );
    const normalizedHandles = rawProfiles
      .map((entry) => {
        const match = entry.match(/tiktok\.com\/@([A-Za-z0-9._-]+)/i);
        if (match?.[1]) return match[1];
        return entry.replace(/^@/, "").replace(/\/+$/, "").trim();
      })
      .filter(Boolean);

    if (searchQueries.length === 0 && normalizedHandles.length === 0) {
      throw new BadRequestException(
        sourceType === "APIFY_COMPETITOR"
          ? "Nguồn Săn Đối Thủ TikTok cần ít nhất 1 @username hoặc URL kênh (VD: @kenh_doi_thu)."
          : "Nguồn Apify TikTok cần ít nhất 1 từ khóa tìm kiếm hoặc hashtag (VD: chuyện gia đình, tamsu).",
      );
    }

    const effectiveLimit =
      sourceType === "APIFY_COMPETITOR" ? Math.max(limit, 20) : limit;

    if (customActorId === "a8lETyMNCF1YNLmWZ") {
      return {
        actorId: customActorId,
        platform,
        input: {
          searchQueries:
            searchQueries.length > 0
              ? searchQueries
              : normalizedHandles.map((h) => `@${h}`),
          searchType: "videos",
          maxResultsPerQuery: effectiveLimit,
        },
      };
    }

    return {
      actorId: customActorId,
      platform,
      input: {
        ...(searchQueries.length > 0 ? { hashtags: searchQueries } : {}),
        ...(normalizedHandles.length > 0 ? { profiles: normalizedHandles } : {}),
        resultsPerPage: effectiveLimit,
        shouldDownloadVideos: false,
        shouldDownloadCovers: false,
      },
    };
  }

  async triggerSourceRun(sourceId: string) {
    const source = await this.prisma.discoverySource.findUnique({
      where: { id: sourceId },
    });
    if (!source) {
      throw new NotFoundException(`DiscoverySource "${sourceId}" not found`);
    }

    const config = (source.config as Record<string, unknown> | null) ?? {};
    const { actorId, platform, input } = this.buildActorRequest(
      source.type,
      config,
    );

    const run = await this.apifyClient.startActorRun(actorId, input, {
      sourceId: source.id,
    });

    const updatedConfig = {
      ...config,
      platform,
      actorId: run.actorId,
      lastApifyRunId: run.runId,
      lastDatasetId: run.defaultDatasetId,
      apifyRunStatus: run.status,
      lastTriggeredAt: new Date().toISOString(),
    };

    await this.prisma.discoverySource.update({
      where: { id: source.id },
      data: {
        config: updatedConfig as any,
        lastError: null,
      },
    });

    const webhookAttached = Boolean(
      this.apifyClient.getPublicWebhookUrl(source.id),
    );

    return {
      sourceId: source.id,
      sourceName: source.name,
      async: true,
      runId: run.runId,
      datasetId: run.defaultDatasetId,
      status: run.status,
      webhookAttached,
      message: webhookAttached
        ? "Đã kích hoạt Apify chạy ngầm. Kết quả sẽ tự động đổ về qua Webhook sau 30–90 giây."
        : "Đã kích hoạt Apify chạy ngầm (chế độ Localhost). Đợi ~45 giây rồi bấm 'Đồng bộ kết quả' để kéo Dataset về.",
    };
  }

  async syncSourceRun(
    sourceId: string,
    override?: { datasetId?: string; runId?: string },
  ) {
    const source = await this.prisma.discoverySource.findUnique({
      where: { id: sourceId },
    });
    if (!source) {
      throw new NotFoundException(`DiscoverySource "${sourceId}" not found`);
    }

    const config = (source.config as Record<string, unknown> | null) ?? {};
    let datasetId = override?.datasetId?.trim() || "";
    const runId =
      override?.runId?.trim() ||
      (typeof config.lastApifyRunId === "string" ? config.lastApifyRunId : "");

    if (!datasetId) {
      if (!runId) {
        throw new BadRequestException(
          "Nguồn này chưa có lần chạy Apify nào. Hãy bấm 'Chạy Apify' trước hoặc nhập Dataset ID.",
        );
      }

      const runDetails = await this.apifyClient.getRunStatus(runId);
      if (
        runDetails.status === "RUNNING" ||
        runDetails.status === "READY"
      ) {
        return {
          sourceId: source.id,
          runId,
          status: runDetails.status,
          collectedCount: 0,
          trendsCreated: 0,
          message:
            "Apify vẫn đang cào dữ liệu. Hãy chờ thêm 15–30 giây rồi bấm Đồng bộ lại.",
        };
      }

      if (runDetails.status !== "SUCCEEDED") {
        await this.prisma.discoverySource.update({
          where: { id: source.id },
          data: {
            config: { ...config, apifyRunStatus: runDetails.status } as any,
            lastError: `Apify Run ${runId} kết thúc với trạng thái ${runDetails.status}`,
          },
        });
        throw new BadRequestException(
          `Apify Run ${runId} thất bại (${runDetails.status}).`,
        );
      }

      datasetId = runDetails.defaultDatasetId;
    }

    return this.ingestDatasetForSource(source.id, {
      runId: runId || `manual-${datasetId}`,
      datasetId,
      forceReprocess: Boolean(override?.datasetId),
    });
  }

  async handleWebhook(
    payload: Record<string, unknown>,
    opts: {
      sourceIdQuery?: string;
      secretHeader?: string;
      secretQuery?: string;
    },
  ) {
    const expectedSecret = this.apifyClient.getWebhookSecret();
    if (expectedSecret) {
      const provided = (opts.secretHeader ?? opts.secretQuery ?? "").trim();
      if (provided !== expectedSecret) {
        throw new UnauthorizedException("Invalid Apify webhook secret");
      }
    }

    const eventType = String(payload.eventType ?? "ACTOR.RUN.SUCCEEDED");
    const resource = (payload.resource as Record<string, unknown> | undefined) ?? {};
    const runId = String(resource.id ?? payload.runId ?? "").trim();
    const datasetId = String(
      resource.defaultDatasetId ?? payload.datasetId ?? "",
    ).trim();
    const sourceId = (
      opts.sourceIdQuery ??
      (typeof payload.sourceId === "string" ? payload.sourceId : "")
    ).trim();

    let source = sourceId
      ? await this.prisma.discoverySource.findUnique({ where: { id: sourceId } })
      : null;

    if (!source && runId) {
      const allApify = await this.prisma.discoverySource.findMany({
        where: {
          type: {
            in: ["APIFY_FB_CONFESSION", "APIFY_TREND_RADAR", "APIFY_COMPETITOR"],
          },
        },
      });
      source =
        allApify.find(
          (s) => (s.config as Record<string, unknown>)?.lastApifyRunId === runId,
        ) ?? null;
    }

    if (!source) {
      this.logger.warn(
        `Apify webhook received for unknown source (runId=${runId}, datasetId=${datasetId})`,
      );
      return { ok: false, reason: "source_not_found", runId, datasetId };
    }

    if (eventType === "ACTOR.RUN.FAILED" || eventType === "ACTOR.RUN.ABORTED") {
      const cfg = (source.config as Record<string, unknown> | null) ?? {};
      await this.prisma.discoverySource.update({
        where: { id: source.id },
        data: {
          config: { ...cfg, apifyRunStatus: "FAILED" } as any,
          lastError: `Apify webhook báo lỗi: ${eventType}`,
        },
      });
      return { ok: true, status: "FAILED", sourceId: source.id, runId };
    }

    if (!datasetId) {
      throw new BadRequestException("Webhook payload thiếu defaultDatasetId");
    }

    return this.ingestDatasetForSource(source.id, {
      runId: runId || `webhook-${Date.now()}`,
      datasetId,
    });
  }

  async ingestDatasetForSource(
    sourceId: string,
    params: { runId: string; datasetId: string; forceReprocess?: boolean },
  ) {
    const source = await this.prisma.discoverySource.findUnique({
      where: { id: sourceId },
    });
    if (!source) {
      throw new NotFoundException(`DiscoverySource "${sourceId}" not found`);
    }

    const config = (source.config as Record<string, unknown> | null) ?? {};
    if (
      !params.forceReprocess &&
      config.lastProcessedRunId === params.runId
    ) {
      return {
        sourceId: source.id,
        runId: params.runId,
        status: "ALREADY_PROCESSED",
        collectedCount: 0,
        trendsCreated: 0,
        message: "Lần chạy Apify này đã được đồng bộ trước đó.",
      };
    }

    const platform = this.resolvePlatform(source.type, config);
    const limit = Math.min(Math.max(Number(config.limit) || 20, 5), 50);
    const rawItems = await this.apifyClient.getDatasetItems(
      params.datasetId,
      limit * 2,
    );

    const allNormalized = normalizeAndFilterViralPosts(rawItems, platform, {
      minLength: 10,
    });
    const strictViralPosts = normalizeAndFilterViralPosts(rawItems, platform, {
      minLength:
        source.type === "APIFY_FB_CONFESSION"
          ? Number(config.minLength ?? 200)
          : 15,
      minEngagementScore: Number(config.minEngagementScore ?? 0),
      minViews: Number(config.minViews ?? 0),
      minLikes: Number(config.minLikes ?? 0),
      minShares: Number(config.minShares ?? 0),
    });

    // For Trend Radar, never waste a paid Apify run if minViews was slightly too strict:
    // fall back to top engagement normalized posts when strict filter returns 0
    const viralPosts =
      source.type === "APIFY_TREND_RADAR" &&
      strictViralPosts.length === 0 &&
      allNormalized.length > 0
        ? allNormalized.slice(0, 15)
        : strictViralPosts;

    this.logger.log(
      `Apify sync source="${source.name}" (${source.type}): raw=${rawItems.length}, normalized=${allNormalized.length}, viral=${viralPosts.length}${rawItems[0] ? `, sampleKeys=${Object.keys(rawItems[0]).slice(0, 10).join(",")}` : ""}`,
    );

    if (source.type === "APIFY_FB_CONFESSION") {
      const collectedItems: CollectedItem[] = viralPosts
        .slice(0, limit)
        .map((post) => ({
          title: buildStoryTitleFromPost(post),
          originalText: post.text.slice(0, 8000),
          sourceUrl: post.url,
          cleanUrl: cleanUrl(post.url),
          sourceName: source.name,
          sourceType: "APIFY_FB_CONFESSION",
          language: source.language || "vi",
          category: source.category || "tinh-yeu",
          author: post.author ?? undefined,
          publishedAt: post.publishedAt,
          engagementScore: post.engagementScore,
          metadata: {
            extractor: "apify-fb-confession",
            platform: post.platform,
            apifyRunId: params.runId,
            apifyDatasetId: params.datasetId,
            metrics: post.metrics,
            hashtags: post.hashtags,
          },
        }));

      const ingestResult = await this.ingestService.ingestCollectedItems(
        collectedItems,
        {
          autoScore: source.autoScore,
          sourceId: source.id,
        },
      );

      await this.prisma.discoverySource.update({
        where: { id: source.id },
        data: {
          lastFetchedAt: new Date(),
          lastError: null,
          totalCollected: { increment: ingestResult.collectedCount },
          config: {
            ...config,
            apifyRunStatus: "SUCCEEDED",
            lastProcessedRunId: params.runId,
            lastDatasetId: params.datasetId,
          } as any,
        },
      });

      return {
        sourceId: source.id,
        runId: params.runId,
        status: "SUCCEEDED",
        mode: "DIRECT_STORY",
        rawCount: rawItems.length,
        viralCount: viralPosts.length,
        collectedCount: ingestResult.collectedCount,
        skippedDuplicates: ingestResult.skippedDuplicates,
        trendsCreated: 0,
      };
    }

    // PA4 (Phase 2): APIFY_COMPETITOR -> Detect Viral Outliers (>= 2.5x channel median) & synthesize Trend Briefs
    if (source.type === "APIFY_COMPETITOR") {
      const minMultiplier = Math.max(
        1.2,
        Number(config.outlierMultiplier ?? 2.5),
      );
      const { outliers, allPosts, medianViews } = detectCompetitorOutliers(
        rawItems,
        platform,
        { minMultiplier },
      );

      if (outliers.length === 0) {
        await this.prisma.discoverySource.update({
          where: { id: source.id },
          data: {
            lastFetchedAt: new Date(),
            config: {
              ...config,
              apifyRunStatus: "SUCCEEDED",
              lastDatasetId: params.datasetId,
            } as any,
          },
        });
        return {
          sourceId: source.id,
          runId: params.runId,
          status: "SUCCEEDED",
          mode: "COMPETITOR_OUTLIER",
          rawCount: rawItems.length,
          viralCount: 0,
          outlierCount: 0,
          baselineMedianViews: medianViews,
          collectedCount: 0,
          trendsCreated: 0,
          message: `Đã quét ${allPosts.length} bài của đối thủ (trung vị ${medianViews.toLocaleString("vi-VN")} views) nhưng chưa có bài nào nổ view >= ${minMultiplier}x.`,
        };
      }

      const topOutliers = outliers.slice(0, 15);
      const maxOutlierRatio = topOutliers[0]?.outlierRatio ?? minMultiplier;

      const synthesis = await this.aiService.synthesizeViralTrends({
        platform,
        sourceName: `${source.name} (Outlier >= ${minMultiplier}x)`,
        category: source.category,
        maxTrends: Math.min(4, Math.max(2, topOutliers.length)),
        posts: topOutliers.map((p) => ({
          text: `[OUTLIER ${p.outlierRatio}x trung vị kênh ${p.author ? `@${p.author}` : "đối thủ"}] ${p.text}`,
          views: p.metrics.views,
          likes: p.metrics.likes,
          comments: p.metrics.comments,
          shares: p.metrics.shares,
          topComments: p.topComments,
          hashtags: p.hashtags,
        })),
      });

      const totalOutlierViews = topOutliers.reduce(
        (sum, p) => sum + p.metrics.views,
        0,
      );
      const maxViews = topOutliers.reduce(
        (max, p) => Math.max(max, p.metrics.views),
        0,
      );
      const topShareCount = topOutliers.reduce(
        (max, p) => Math.max(max, p.metrics.shares),
        0,
      );
      const samplePosts = topOutliers.slice(0, 6).map((p) => ({
        url: p.url,
        author: p.author,
        snippet: p.text.slice(0, 140),
        views: p.metrics.views,
        likes: p.metrics.likes,
        shares: p.metrics.shares,
        outlierRatio: p.outlierRatio,
      }));

      const createdTrends = [];
      for (const item of synthesis.result.trends) {
        const created = await this.prisma.viralTrendBrief.create({
          data: {
            sourceId: source.id,
            apifyRunId: params.runId,
            platform,
            topicTitle: item.topicTitle,
            emotionalCore: item.emotionalCore,
            hookTemplates: item.hookTemplates as any,
            visualMotifs: item.visualMotifs as any,
            recommendedVisualMode: item.recommendedVisualMode,
            hashtags: item.hashtags as any,
            viralMetrics: {
              isCompetitorOutlier: true,
              maxOutlierRatio,
              baselineMedianViews: medianViews,
              outlierCount: outliers.length,
              sampleCount: allPosts.length,
              avgViews: Math.round(totalOutlierViews / topOutliers.length),
              maxViews,
              topShareCount,
              samplePosts,
              aiModel: synthesis.telemetry.model,
            } as any,
            status: "NEW",
          },
        });
        createdTrends.push(created);
      }

      await this.prisma.discoverySource.update({
        where: { id: source.id },
        data: {
          lastFetchedAt: new Date(),
          lastError: null,
          totalCollected: { increment: createdTrends.length },
          config: {
            ...config,
            apifyRunStatus: "SUCCEEDED",
            lastProcessedRunId: params.runId,
            lastDatasetId: params.datasetId,
          } as any,
        },
      });

      return {
        sourceId: source.id,
        runId: params.runId,
        status: "SUCCEEDED",
        mode: "COMPETITOR_OUTLIER",
        rawCount: rawItems.length,
        viralCount: outliers.length,
        outlierCount: outliers.length,
        maxOutlierRatio,
        baselineMedianViews: medianViews,
        collectedCount: 0,
        trendsCreated: createdTrends.length,
        trends: createdTrends,
      };
    }

    // PA2: APIFY_TREND_RADAR -> Synthesize 3-5 Viral Trend Briefs with FIT-AI (Qwen-27B)
    if (viralPosts.length === 0) {
      await this.prisma.discoverySource.update({
        where: { id: source.id },
        data: {
          lastFetchedAt: new Date(),
          config: {
            ...config,
            apifyRunStatus: "SUCCEEDED",
            lastDatasetId: params.datasetId,
          } as any,
        },
      });
      return {
        sourceId: source.id,
        runId: params.runId,
        status: "SUCCEEDED",
        mode: "TREND_RADAR",
        rawCount: rawItems.length,
        viralCount: 0,
        collectedCount: 0,
        trendsCreated: 0,
        message:
          rawItems.length === 0
            ? "Apify Dataset trả về 0 bài viết (kiểm tra lại từ khóa / hashtag hoặc trạng thái Actor trên Apify Console)."
            : `Apify trả về ${rawItems.length} dòng nhưng không bóc được nội dung văn bản (xem log sampleKeys ở terminal API).`,
      };
    }

    const topPosts = viralPosts.slice(0, 22);
    const synthesis = await this.aiService.synthesizeViralTrends({
      platform,
      sourceName: source.name,
      category: source.category,
      maxTrends: 4,
      posts: topPosts.map((p) => ({
        text: p.text,
        views: p.metrics.views,
        likes: p.metrics.likes,
        comments: p.metrics.comments,
        shares: p.metrics.shares,
        topComments: p.topComments,
        hashtags: p.hashtags,
      })),
    });

    const totalViews = topPosts.reduce((sum, p) => sum + p.metrics.views, 0);
    const maxViews = topPosts.reduce(
      (max, p) => Math.max(max, p.metrics.views),
      0,
    );
    const topShareCount = topPosts.reduce(
      (max, p) => Math.max(max, p.metrics.shares),
      0,
    );
    const samplePosts = topPosts.slice(0, 5).map((p) => ({
      url: p.url,
      author: p.author,
      snippet: p.text.slice(0, 140),
      views: p.metrics.views,
      likes: p.metrics.likes,
      shares: p.metrics.shares,
    }));

    const createdTrends = [];
    for (const item of synthesis.result.trends) {
      const created = await this.prisma.viralTrendBrief.create({
        data: {
          sourceId: source.id,
          apifyRunId: params.runId,
          platform,
          topicTitle: item.topicTitle,
          emotionalCore: item.emotionalCore,
          hookTemplates: item.hookTemplates as any,
          visualMotifs: item.visualMotifs as any,
          recommendedVisualMode: item.recommendedVisualMode,
          hashtags: item.hashtags as any,
          viralMetrics: {
            sampleCount: topPosts.length,
            avgViews: Math.round(totalViews / topPosts.length),
            maxViews,
            topShareCount,
            samplePosts,
            aiModel: synthesis.telemetry.model,
          } as any,
          status: "NEW",
        },
      });
      createdTrends.push(created);
    }

    await this.prisma.discoverySource.update({
      where: { id: source.id },
      data: {
        lastFetchedAt: new Date(),
        lastError: null,
        totalCollected: { increment: createdTrends.length },
        config: {
          ...config,
          apifyRunStatus: "SUCCEEDED",
          lastProcessedRunId: params.runId,
          lastDatasetId: params.datasetId,
        } as any,
      },
    });

    return {
      sourceId: source.id,
      runId: params.runId,
      status: "SUCCEEDED",
      mode: "TREND_RADAR",
      rawCount: rawItems.length,
      viralCount: viralPosts.length,
      collectedCount: 0,
      trendsCreated: createdTrends.length,
      trends: createdTrends,
    };
  }

  async listTrends(query?: { platform?: string; status?: string }) {
    const status = query?.status?.trim().toUpperCase();
    const platform = query?.platform?.trim().toUpperCase();

    return this.prisma.viralTrendBrief.findMany({
      where: {
        ...(status && status !== "ALL"
          ? { status }
          : { status: { not: "ARCHIVED" } }),
        ...(platform && platform !== "ALL" ? { platform } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
  }

  async updateTrendStatus(id: string, status: "NEW" | "USED" | "ARCHIVED") {
    const existing = await this.prisma.viralTrendBrief.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`ViralTrendBrief "${id}" not found`);
    }
    return this.prisma.viralTrendBrief.update({
      where: { id },
      data: { status },
    });
  }

  async buildTrendRemixPrompt(
    id: string,
    options?: { customNote?: string },
  ) {
    const trend = await this.prisma.viralTrendBrief.findUnique({
      where: { id },
    });
    if (!trend) {
      throw new NotFoundException(`ViralTrendBrief "${id}" not found`);
    }

    const prompt = this.aiService.buildManualTrendRemixPrompt({
      platform: trend.platform,
      topicTitle: trend.topicTitle,
      emotionalCore: trend.emotionalCore,
      hookTemplates: Array.isArray(trend.hookTemplates)
        ? (trend.hookTemplates as string[])
        : [],
      visualMotifs: Array.isArray(trend.visualMotifs)
        ? (trend.visualMotifs as string[])
        : [],
      recommendedVisualMode: trend.recommendedVisualMode,
      customNote: options?.customNote,
    });

    return { trendId: trend.id, topicTitle: trend.topicTitle, prompt };
  }

  async generateStoryFromTrend(
    id: string,
    options?: { customNote?: string; autoScore?: boolean },
  ) {
    const trend = await this.prisma.viralTrendBrief.findUnique({
      where: { id },
    });
    if (!trend) {
      throw new NotFoundException(`ViralTrendBrief "${id}" not found`);
    }

    const remix = await this.aiService.remixTrendIntoStory({
      platform: trend.platform,
      topicTitle: trend.topicTitle,
      emotionalCore: trend.emotionalCore,
      hookTemplates: Array.isArray(trend.hookTemplates)
        ? (trend.hookTemplates as string[])
        : [],
      visualMotifs: Array.isArray(trend.visualMotifs)
        ? (trend.visualMotifs as string[])
        : [],
      recommendedVisualMode: trend.recommendedVisualMode,
      customNote: options?.customNote,
    });

    const item: CollectedItem = {
      title: remix.result.title,
      originalText: remix.result.storyText,
      sourceUrl: null,
      cleanUrl: null,
      sourceName: `Trend Remix · ${trend.platform}`,
      sourceType: "APIFY_TREND_RADAR",
      language: "vi",
      category: "tinh-yeu",
      metadata: {
        extractor: "apify-trend-remix",
        trendBriefId: trend.id,
        trendTopic: trend.topicTitle,
        suggestedHook: remix.result.suggestedHook,
        recommendedVisualMode: trend.recommendedVisualMode,
        aiModel: remix.telemetry.model,
      },
    };

    const ingestResult = await this.ingestService.ingestCollectedItems([item], {
      autoScore: options?.autoScore ?? true,
      skipSavedSettings: true,
    });

    await this.prisma.viralTrendBrief.update({
      where: { id: trend.id },
      data: {
        status: "USED",
        generatedCount: { increment: ingestResult.collectedCount || 1 },
      },
    });

    return {
      trendId: trend.id,
      collectedCount: ingestResult.collectedCount,
      story: ingestResult.items[0] ?? null,
      suggestedHook: remix.result.suggestedHook,
    };
  }
}
