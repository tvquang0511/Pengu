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
 * HuggingFace Inference Router free-tier provider (default: FLUX.1-schnell).
 * Requires free HUGGINGFACE_API_TOKEN from https://huggingface.co/settings/tokens
 */
@Injectable()
export class HuggingFaceImageProvider implements ImageGenerationProvider {
  readonly name = "huggingface" as const;
  private readonly logger = new Logger(HuggingFaceImageProvider.name);

  constructor(
    @Optional() private readonly credentials?: AiCredentialsService,
  ) {}

  private get apiToken(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    if (routed?.provider === "huggingface" && routed.apiKey) {
      return routed.apiKey;
    }
    const byok = this.credentials?.getCachedCredential("IMAGE", "huggingface");
    if (byok?.apiKey) return byok.apiKey;
    return (process.env.HUGGINGFACE_API_TOKEN ?? "").trim();
  }

  private get modelName(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    if (routed?.provider === "huggingface" && routed.modelOverride) {
      return routed.modelOverride;
    }
    const byok = this.credentials?.getCachedCredential("IMAGE", "huggingface");
    if (byok?.model) return byok.model;
    return (
      process.env.HUGGINGFACE_IMAGE_MODEL ?? "black-forest-labs/FLUX.1-schnell"
    ).trim();
  }

  isConfigured(): boolean {
    return this.apiToken.length > 0;
  }

  async generateImage(
    request: GenerateImageRequest,
  ): Promise<GenerateImageResponse> {
    if (!this.isConfigured()) {
      throw new Error("HUGGINGFACE_API_TOKEN is required");
    }

    const endpoint = `https://router.huggingface.co/hf-inference/models/${this.modelName}`;
    this.logger.log(`Calling HuggingFace Inference (${this.modelName})`);

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiToken}`,
        "Content-Type": "application/json",
        Accept: "image/png",
      },
      body: JSON.stringify({
        inputs: request.prompt.slice(0, 2000),
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(
        `HuggingFace Inference error (${response.status}): ${errText.slice(0, 300)}`,
      );
    }

    const rawBuffer = Buffer.from(await response.arrayBuffer());
    const pngBuffer = await sharp(rawBuffer).png().toBuffer();
    const meta = await sharp(pngBuffer).metadata();

    return {
      buffer: pngBuffer,
      mimeType: "image/png",
      width: meta.width ?? request.width ?? 1024,
      height: meta.height ?? request.height ?? 1024,
      provider: "huggingface",
      modelName: this.modelName,
      estimatedCost: 0,
      actualCost: 0,
      providerRequestId: `hf-${randomUUID()}`,
    };
  }
}
