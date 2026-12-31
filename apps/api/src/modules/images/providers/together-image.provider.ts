import { Injectable, Logger, Optional } from "@nestjs/common";
import { AiCredentialsService } from "../../ai/ai-credentials.service.js";
import { getAiExecutionContext } from "../../ai/ai-execution-context.js";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  ImageGenerationProvider,
} from "../image-provider.interface.js";

/**
 * Together AI free-tier image provider (default: black-forest-labs/FLUX.1-schnell-Free).
 * Requires TOGETHER_API_KEY from https://api.together.xyz/settings/api-keys
 */
@Injectable()
export class TogetherImageProvider implements ImageGenerationProvider {
  readonly name = "together" as const;
  private readonly logger = new Logger(TogetherImageProvider.name);

  constructor(
    @Optional() private readonly credentials?: AiCredentialsService,
  ) {}

  private get apiKey(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    if (routed?.provider === "together" && routed.apiKey) {
      return routed.apiKey;
    }
    const byok = this.credentials?.getCachedCredential("IMAGE", "together");
    if (byok?.apiKey) return byok.apiKey;
    return (process.env.TOGETHER_API_KEY ?? "").trim();
  }

  private get modelName(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    if (routed?.provider === "together" && routed.modelOverride) {
      return routed.modelOverride;
    }
    const byok = this.credentials?.getCachedCredential("IMAGE", "together");
    if (byok?.model) return byok.model;
    return (
      process.env.TOGETHER_IMAGE_MODEL ??
      "black-forest-labs/FLUX.1-schnell-Free"
    ).trim();
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async generateImage(
    request: GenerateImageRequest,
  ): Promise<GenerateImageResponse> {
    if (!this.isConfigured()) {
      throw new Error("TOGETHER_API_KEY is required");
    }

    const width = request.width ?? 768;
    const height = request.height ?? 960;
    const steps = Math.max(
      1,
      Math.min(4, Number(process.env.TOGETHER_FLUX_STEPS ?? 4) || 4),
    );

    this.logger.log(
      `Calling Together AI (${this.modelName}, ${width}x${height}, steps=${steps})`,
    );

    const response = await fetch(
      "https://api.together.xyz/v1/images/generations",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.modelName,
          prompt: request.prompt.slice(0, 2000),
          width,
          height,
          steps,
          n: 1,
          response_format: "b64_json",
        }),
        signal: AbortSignal.timeout(60000),
      },
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(
        `Together AI error (${response.status}): ${errText.slice(0, 300)}`,
      );
    }

    const payload = (await response.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };

    const first = payload?.data?.[0];
    let rawBuffer: Buffer;
    if (first?.b64_json) {
      rawBuffer = Buffer.from(first.b64_json, "base64");
    } else if (first?.url) {
      const imgRes = await fetch(first.url, {
        signal: AbortSignal.timeout(30000),
      });
      rawBuffer = Buffer.from(await imgRes.arrayBuffer());
    } else {
      throw new Error("Together AI returned no image data");
    }

    const pngBuffer = await sharp(rawBuffer).png().toBuffer();
    const meta = await sharp(pngBuffer).metadata();

    return {
      buffer: pngBuffer,
      mimeType: "image/png",
      width: meta.width ?? width,
      height: meta.height ?? height,
      provider: "together",
      modelName: this.modelName,
      estimatedCost: 0,
      actualCost: 0,
      providerRequestId: `tg-${randomUUID()}`,
    };
  }
}
