import { Injectable, Logger, Optional } from "@nestjs/common";
import { AiCredentialsService } from "../ai/ai-credentials.service.js";
import { AiUsageGuardService } from "../ai/ai-usage-guard.service.js";
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  ImageGenerationProvider,
  ImageProviderName,
} from "./image-provider.interface.js";
import { CloudflareImageProvider } from "./providers/cloudflare-image.provider.js";
import { FallbackSvgImageProvider } from "./providers/fallback-svg-image.provider.js";
import { GeminiImageProvider } from "./providers/gemini-image.provider.js";
import { HuggingFaceImageProvider } from "./providers/huggingface-image.provider.js";
import { OpenAiImageProvider } from "./providers/openai-image.provider.js";
import { PollinationsImageProvider } from "./providers/pollinations-image.provider.js";
import { TogetherImageProvider } from "./providers/together-image.provider.js";

export type RequestedImageProvider = "auto" | ImageProviderName;

const VALID_EXPLICIT_PROVIDERS = new Set<ImageProviderName>([
  "cloudflare",
  "huggingface",
  "together",
  "pollinations",
  "gemini",
  "openai",
  "fallback",
]);

@Injectable()
export class ImageGenerationService {
  private readonly logger = new Logger(ImageGenerationService.name);

  constructor(
    private readonly geminiProvider: GeminiImageProvider,
    private readonly openAiProvider: OpenAiImageProvider,
    private readonly cloudflareProvider: CloudflareImageProvider,
    private readonly fallbackProvider: FallbackSvgImageProvider,
    @Optional() private readonly pollinationsProvider?: PollinationsImageProvider,
    @Optional() private readonly huggingFaceProvider?: HuggingFaceImageProvider,
    @Optional() private readonly togetherProvider?: TogetherImageProvider,
    @Optional() private readonly usageGuard?: AiUsageGuardService,
    @Optional() private readonly credentials?: AiCredentialsService,
  ) {}

  private getProviderMap(): Record<
    ImageProviderName,
    ImageGenerationProvider | undefined
  > {
    return {
      cloudflare: this.cloudflareProvider,
      huggingface: this.huggingFaceProvider,
      together: this.togetherProvider,
      pollinations: this.pollinationsProvider,
      gemini: this.geminiProvider,
      openai: this.openAiProvider,
      fallback: this.fallbackProvider,
    };
  }

  getProviderStatus() {
    return {
      defaultPriority: [
        "cloudflare",
        "huggingface",
        "together",
        "pollinations",
        "gemini",
        "openai",
        "fallback",
      ],
      configured: {
        cloudflare: this.cloudflareProvider.isConfigured(),
        huggingface: this.huggingFaceProvider?.isConfigured() ?? false,
        together: this.togetherProvider?.isConfigured() ?? false,
        pollinations: this.pollinationsProvider?.isConfigured() ?? false,
        gemini: this.geminiProvider.isConfigured(),
        openai: this.openAiProvider.isConfigured(),
        fallback: true,
      },
    };
  }

  private getAutoCascadeChain(): ImageGenerationProvider[] {
    const order: Array<ImageGenerationProvider | undefined> = [
      this.cloudflareProvider,
      this.huggingFaceProvider,
      this.togetherProvider,
      this.pollinationsProvider,
      this.geminiProvider,
      this.openAiProvider,
      this.fallbackProvider,
    ];
    return order.filter(
      (p): p is ImageGenerationProvider => Boolean(p && p.isConfigured()),
    );
  }

  resolveProvider(
    requested: RequestedImageProvider = "auto",
  ): ImageGenerationProvider {
    const envPreferred = (process.env.IMAGE_PROVIDER ?? "").trim().toLowerCase();
    const target: RequestedImageProvider =
      requested !== "auto"
        ? requested
        : VALID_EXPLICIT_PROVIDERS.has(envPreferred as ImageProviderName)
          ? (envPreferred as ImageProviderName)
          : "auto";

    if (target !== "auto") {
      const explicit = this.getProviderMap()[target];
      if (explicit && explicit.isConfigured()) {
        return explicit;
      }
      return this.fallbackProvider;
    }

    return this.getAutoCascadeChain()[0] ?? this.fallbackProvider;
  }

  async generate(
    request: GenerateImageRequest,
    requestedProvider: RequestedImageProvider = "auto",
  ): Promise<GenerateImageResponse> {
    const envPreferred = (process.env.IMAGE_PROVIDER ?? "").trim().toLowerCase();
    const isAutoMode =
      requestedProvider === "auto" &&
      !VALID_EXPLICIT_PROVIDERS.has(envPreferred as ImageProviderName);

    await this.usageGuard?.assertWithinBudget({
      category: "IMAGE",
      provider: requestedProvider,
      operation: "image_gen",
    });

    const recordAttempt = async (
      providerName: string,
      startedAt: number,
      ok: boolean,
      model?: string,
      error?: unknown,
    ) => {
      const keySource =
        (providerName === "cloudflare" ||
          providerName === "huggingface" ||
          providerName === "together") &&
        this.credentials?.getCachedCredential("IMAGE", providerName)
          ? "BYOK"
          : "SYSTEM_ENV";
      await this.usageGuard?.recordUsage({
        category: "IMAGE",
        provider: providerName,
        model: model ?? providerName,
        operation: "image_gen",
        keySource,
        imageCount: ok ? 1 : 0,
        durationMs: Date.now() - startedAt,
        status: ok ? "OK" : "FAILED",
        errorMessage: error instanceof Error ? error.message : error ? String(error) : null,
      });
    };

    if (isAutoMode) {
      const chain = this.getAutoCascadeChain();
      for (const provider of chain) {
        const startedAt = Date.now();
        this.logger.log(`Generating image via provider "${provider.name}"`);
        try {
          const out = await provider.generateImage(request);
          await recordAttempt(
            provider.name,
            startedAt,
            true,
            (out as { modelName?: string }).modelName ?? provider.name,
          );
          return out;
        } catch (error) {
          await recordAttempt(provider.name, startedAt, false, undefined, error);
          this.logger.warn(
            `Image provider "${provider.name}" failed (${(error as Error).message}). Trying next available provider...`,
          );
        }
      }
      return this.fallbackProvider.generateImage(request);
    }

    const provider = this.resolveProvider(requestedProvider);
    this.logger.log(`Generating image via provider "${provider.name}"`);

    try {
      return await provider.generateImage(request);
    } catch (error) {
      if (provider.name !== "fallback") {
        this.logger.warn(
          `Image provider "${provider.name}" failed (${(error as Error).message}). Falling back to local doodle SVG renderer.`,
        );
        return this.fallbackProvider.generateImage(request);
      }
      throw error;
    }
  }
}
