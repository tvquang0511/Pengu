import { Injectable, Logger } from "@nestjs/common";
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  ImageGenerationProvider,
} from "./image-provider.interface.js";
import { CloudflareImageProvider } from "./providers/cloudflare-image.provider.js";
import { FallbackSvgImageProvider } from "./providers/fallback-svg-image.provider.js";
import { GeminiImageProvider } from "./providers/gemini-image.provider.js";
import { OpenAiImageProvider } from "./providers/openai-image.provider.js";

export type RequestedImageProvider =
  | "auto"
  | "gemini"
  | "openai"
  | "cloudflare"
  | "fallback";

@Injectable()
export class ImageGenerationService {
  private readonly logger = new Logger(ImageGenerationService.name);

  constructor(
    private readonly geminiProvider: GeminiImageProvider,
    private readonly openAiProvider: OpenAiImageProvider,
    private readonly cloudflareProvider: CloudflareImageProvider,
    private readonly fallbackProvider: FallbackSvgImageProvider,
  ) {}

  getProviderStatus() {
    return {
      defaultPriority: ["cloudflare", "gemini", "openai", "fallback"],
      configured: {
        cloudflare: this.cloudflareProvider.isConfigured(),
        gemini: this.geminiProvider.isConfigured(),
        openai: this.openAiProvider.isConfigured(),
        fallback: true,
      },
    };
  }

  resolveProvider(
    requested: RequestedImageProvider = "auto",
  ): ImageGenerationProvider {
    const envPreferred = (process.env.IMAGE_PROVIDER ?? "").trim().toLowerCase();
    const target =
      requested !== "auto"
        ? requested
        : envPreferred === "gemini" ||
            envPreferred === "openai" ||
            envPreferred === "cloudflare" ||
            envPreferred === "fallback"
          ? envPreferred
          : "auto";

    if (target === "cloudflare") {
      return this.cloudflareProvider.isConfigured()
        ? this.cloudflareProvider
        : this.fallbackProvider;
    }

    if (target === "gemini") {
      return this.geminiProvider.isConfigured()
        ? this.geminiProvider
        : this.fallbackProvider;
    }

    if (target === "openai") {
      return this.openAiProvider.isConfigured()
        ? this.openAiProvider
        : this.fallbackProvider;
    }

    if (target === "fallback") {
      return this.fallbackProvider;
    }

    if (this.cloudflareProvider.isConfigured()) {
      return this.cloudflareProvider;
    }
    if (this.geminiProvider.isConfigured()) {
      return this.geminiProvider;
    }
    if (this.openAiProvider.isConfigured()) {
      return this.openAiProvider;
    }
    return this.fallbackProvider;
  }

  async generate(
    request: GenerateImageRequest,
    requestedProvider: RequestedImageProvider = "auto",
  ): Promise<GenerateImageResponse> {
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
