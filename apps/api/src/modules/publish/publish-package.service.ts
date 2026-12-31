import { Injectable, Logger, NotFoundException, Optional } from "@nestjs/common";
import { StorageService } from "../../core/storage/storage.service.js";
import { PrismaService } from "../../database/prisma.service.js";
import { AiCredentialsService } from "../ai/ai-credentials.service.js";
import { AiTaskRoutingService } from "../ai/ai-task-routing.service.js";
import { AiUsageGuardService } from "../ai/ai-usage-guard.service.js";
import {
  buildFallbackSmartCaption,
  buildSmartCaptionPrompt,
  type CaptionPlatform,
  type SmartCaptionPromptInput,
  type SmartCaptionResult,
} from "../ai/prompts/social-caption.prompt.js";
import { BrandKitsService } from "../brand-kits/brand-kits.service.js";
import { buildZipBuffer } from "./zip-builder.util.js";

function slugifyFileName(raw: string, maxLen = 45): string {
  const slug = raw
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
  return slug || "comic";
}

function formatTimestampCompact(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

@Injectable()
export class PublishPackageService {
  private readonly logger = new Logger(PublishPackageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    @Optional() private readonly brandKits?: BrandKitsService,
    @Optional() private readonly credentials?: AiCredentialsService,
    @Optional() private readonly usageGuard?: AiUsageGuardService,
    @Optional() private readonly taskRouting?: AiTaskRoutingService,
  ) {}

  async getPublishPackage(comicId: string, versionId?: string) {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
      include: {
        story: true,
        versions: {
          orderBy: { versionNumber: "desc" },
          include: {
            panels: {
              orderBy: { panelNumber: "asc" },
              include: {
                assets: {
                  where: { type: "COMIC_PAGE" },
                  orderBy: { createdAt: "desc" },
                },
              },
            },
          },
        },
      },
    });

    if (!comic) {
      throw new NotFoundException(`Comic "${comicId}" not found`);
    }

    const targetVersion = versionId
      ? comic.versions.find((v) => v.id === versionId)
      : (comic.versions.find((v) =>
          v.panels.some((p) => p.assets.length > 0),
        ) ?? comic.versions[0]);

    if (!targetVersion) {
      throw new NotFoundException(
        `No ComicVersion found for Comic "${comicId}"`,
      );
    }

    const pageMap = new Map<number, any>();
    for (const panel of targetVersion.panels) {
      for (const asset of panel.assets) {
        const meta = (asset.metadata as Record<string, any> | null) ?? {};
        if (meta.comicVersionId && meta.comicVersionId !== targetVersion.id) {
          continue;
        }
        const pageNum = Number(meta.pageNumber ?? panel.panelNumber);
        if (!pageMap.has(pageNum)) {
          pageMap.set(pageNum, {
            id: asset.id,
            pageNumber: pageNum,
            storageKey: asset.storageKey,
            width: asset.width,
            height: asset.height,
            mimeType: asset.mimeType,
          });
        }
      }
    }

    const pages = Array.from(pageMap.values()).sort(
      (a, b) => a.pageNumber - b.pageNumber,
    );

    const storyMeta =
      (comic.story?.metadata as Record<string, any> | null) ?? {};
    const openingHook: string =
      storyMeta?.adaptation?.openingHook ?? comic.story?.summary ?? "";
    const aiTags: string[] = Array.isArray(storyMeta?.discovery?.score?.tags)
      ? storyMeta.discovery.score.tags
      : [];

    const defaultKit = await this.brandKits?.getDefault().catch(() => null);
    const brandHashtags = defaultKit?.hashtagBank ?? [];

    const hashtags = Array.from(
      new Set([
        ...brandHashtags,
        "#truyentranh",
        "#chuyentinhbuon",
        "#tamsu",
        "#truyenngan",
        "#tiktokcomic",
        ...aiTags.map(
          (t) =>
            `#${t
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-z0-9]/g, "")}`,
        ),
      ]),
    )
      .filter((h) => h.length > 1)
      .slice(0, 10);

    const captionParts = [
      openingHook || comic.title,
      "",
      "Bạn nghĩ sao về câu chuyện này? Để lại bình luận nhé...",
      "",
      hashtags.join(" "),
    ];

    return {
      comicId: comic.id,
      comicVersionId: targetVersion.id,
      versionNumber: targetVersion.versionNumber,
      title: comic.title,
      caption: captionParts.join("\n").trim(),
      hashtags,
      totalPages: pages.length,
      publishable: pages.length > 0,
      pages,
    };
  }

  async exportVersionZip(comicId: string, versionId: string) {
    const pkg = await this.getPublishPackage(comicId, versionId);
    if (pkg.pages.length === 0) {
      throw new NotFoundException(
        "Chưa có trang PNG nào được render. Hãy bấm 'Render Comic PNG' trước.",
      );
    }

    const zipEntries: Array<{ name: string; data: Buffer }> = [];

    for (const page of pkg.pages) {
      const buf = await this.storage.readFileBuffer(page.storageKey);
      const padded = String(page.pageNumber).padStart(2, "0");
      zipEntries.push({
        name: `slide-${padded}.png`,
        data: buf,
      });
    }

    zipEntries.push({
      name: "caption-tiktok.txt",
      data: Buffer.from(`${pkg.title}\n\n${pkg.caption}\n`, "utf8"),
    });

    const stamp = formatTimestampCompact();
    const titleSlug = slugifyFileName(pkg.title, 45);
    const shortId = pkg.comicId.replace(/-/g, "").slice(0, 6);

    return {
      fileName: `${stamp}_${titleSlug}_v${pkg.versionNumber}_${shortId}.zip`,
      buffer: buildZipBuffer(zipEntries),
    };
  }

  private async buildCaptionContext(
    comicId: string,
    options: {
      platform?: CaptionPlatform;
      versionId?: string;
      brandKitId?: string;
      customNote?: string;
    },
  ): Promise<{
    input: SmartCaptionPromptInput;
    brandKitName: string;
  }> {
    const comic = await this.prisma.comic.findUnique({
      where: { id: comicId },
      include: {
        story: true,
        versions: {
          orderBy: { versionNumber: "desc" },
          include: {
            panels: { orderBy: { panelNumber: "asc" } },
          },
        },
      },
    });
    if (!comic) {
      throw new NotFoundException(`Comic "${comicId}" not found`);
    }

    const version = options.versionId
      ? comic.versions.find((v) => v.id === options.versionId) ?? comic.versions[0]
      : comic.versions[0];

    const brandKit = await this.brandKits
      ?.findByIdOrDefault(options.brandKitId)
      .catch(() => null);

    const rawPlat = String(options.platform ?? "FACEBOOK").toUpperCase();
    const platform: CaptionPlatform =
      rawPlat === "INSTAGRAM" || rawPlat === "TIKTOK" ? rawPlat : "FACEBOOK";

    const storyMeta =
      (comic.story?.metadata as Record<string, any> | null) ?? {};
    const openingHook: string | undefined =
      storyMeta?.adaptation?.openingHook ?? comic.story?.summary ?? undefined;

    const panelLines = (version?.panels ?? [])
      .map((p) => {
        const text = (p.narration ?? "").trim();
        return text ? `Khung ${p.panelNumber}: ${text}` : "";
      })
      .filter(Boolean);

    return {
      brandKitName: brandKit?.name ?? "Pengu Truyện Tranh",
      input: {
        platform,
        comicTitle: comic.title,
        direction: comic.direction,
        openingHook,
        panelLines,
        brandName: brandKit?.name,
        toneOfVoice: brandKit?.toneOfVoice,
        targetAudience: brandKit?.targetAudience ?? undefined,
        hashtagBank: brandKit?.hashtagBank,
        watermarkText: brandKit?.watermarkText ?? null,
        customNote: options.customNote,
      },
    };
  }

  async getCaptionPrompt(
    comicId: string,
    options: {
      platform?: CaptionPlatform;
      versionId?: string;
      brandKitId?: string;
      customNote?: string;
    },
  ) {
    const { input, brandKitName } = await this.buildCaptionContext(
      comicId,
      options,
    );
    const { systemInstruction, userPrompt } = buildSmartCaptionPrompt(input);
    return {
      comicId,
      platform: input.platform,
      brandKitName,
      prompt: `${systemInstruction}\n\n---\n\n${userPrompt}`,
    };
  }

  async generateSmartCaption(
    comicId: string,
    options: {
      platform?: CaptionPlatform;
      versionId?: string;
      brandKitId?: string;
      customNote?: string;
    },
  ): Promise<SmartCaptionResult & { brandKitName: string; provider: string }> {
    const { input, brandKitName } = await this.buildCaptionContext(
      comicId,
      options,
    );
    const { systemInstruction, userPrompt } = buildSmartCaptionPrompt(input);

    const routed = this.taskRouting?.resolveRoute("SOCIAL_CAPTION");
    const byokOpenAi =
      routed?.provider === "openai" && routed.apiKey
        ? {
            apiKey: routed.apiKey,
            baseUrl: routed.baseUrl,
            model: routed.modelOverride,
          }
        : this.credentials?.getCachedCredential("LLM", "openai");
    const openAiKey =
      byokOpenAi?.apiKey ||
      (process.env.OPENAI_API_KEY ?? process.env.FITAI_API_KEY ?? "").trim();

    if (openAiKey) {
      await this.usageGuard?.assertWithinBudget({
        category: "LLM",
        provider: "openai",
        operation: "SOCIAL_CAPTION",
      });

      const baseUrl = (
        byokOpenAi?.baseUrl ||
        process.env.OPENAI_BASE_URL ||
        "https://api.openai.com/v1"
      )
        .trim()
        .replace(/\/$/, "");
      const model = (
        (routed?.provider === "openai" ? routed.modelOverride : undefined) ||
        byokOpenAi?.model ||
        process.env.OPENAI_MODEL ||
        "gpt-4o-mini"
      ).trim();

      const startedAt = Date.now();
      try {
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openAiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: systemInstruction },
              { role: "user", content: userPrompt },
            ],
            temperature: 0.65,
            max_tokens: 700,
          }),
          signal: AbortSignal.timeout(25_000),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        const rawText = (json?.choices?.[0]?.message?.content ?? "")
          .replace(/<think>[\s\S]*?<\/think>/gi, "")
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/i, "")
          .trim();

        await this.usageGuard?.recordUsage({
          category: "LLM",
          provider: "openai",
          model,
          operation: "caption",
          keySource: byokOpenAi ? "BYOK" : "SYSTEM_ENV",
          inputTokens:
            json?.usage?.prompt_tokens ??
            Math.ceil((systemInstruction.length + userPrompt.length) / 3.8),
          outputTokens:
            json?.usage?.completion_tokens ?? Math.ceil(rawText.length / 3.8),
          durationMs: Date.now() - startedAt,
          status: "OK",
          comicId,
        });

        const start = rawText.indexOf("{");
        const end = rawText.lastIndexOf("}");
        if (start !== -1 && end > start) {
          const parsed = JSON.parse(rawText.slice(start, end + 1)) as Record<
            string,
            unknown
          >;
          const hook = String(parsed.hook ?? "").trim() || input.comicTitle;
          const body = String(parsed.body ?? "").trim();
          const cta = String(parsed.cta ?? "").trim();
          const hashtags = Array.isArray(parsed.hashtags)
            ? (parsed.hashtags as unknown[])
                .map((h) => String(h ?? "").trim())
                .filter(Boolean)
                .map((h) => (h.startsWith("#") ? h : `#${h}`))
            : [];
          const fullCaption = [hook, body, cta, hashtags.join(" ")]
            .filter(Boolean)
            .join("\n\n");

          return {
            platform: input.platform,
            brandKitName,
            provider: `openai:${model}`,
            hook,
            body,
            cta,
            hashtags,
            fullCaption,
          };
        }
      } catch (err) {
        await this.usageGuard?.recordUsage({
          category: "LLM",
          provider: "openai",
          model,
          operation: "caption",
          durationMs: Date.now() - startedAt,
          status: "FAILED",
          errorMessage: err instanceof Error ? err.message : String(err),
          comicId,
        });
        this.logger.warn(
          `generateSmartCaption LLM fallback: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const fallback = buildFallbackSmartCaption(input);
    return {
      ...fallback,
      brandKitName,
      provider: "fallback",
    };
  }
}
