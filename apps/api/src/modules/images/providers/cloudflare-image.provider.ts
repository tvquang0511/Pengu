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

@Injectable()
export class CloudflareImageProvider implements ImageGenerationProvider {
  readonly name = "cloudflare" as const;
  private readonly logger = new Logger(CloudflareImageProvider.name);

  constructor(
    @Optional() private readonly credentials?: AiCredentialsService,
  ) {}

  private get accountId(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    const routedExtraId =
      routed?.provider === "cloudflare"
        ? String(routed.extraConfig?.accountId ?? "").trim()
        : "";
    if (routedExtraId) return routedExtraId;
    const byok = this.credentials?.getCachedCredential("IMAGE", "cloudflare");
    const extraId = String(byok?.extraConfig?.accountId ?? "").trim();
    if (extraId) return extraId;
    return (process.env.CLOUDFLARE_ACCOUNT_ID ?? "").trim();
  }

  private get apiToken(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    if (routed?.provider === "cloudflare" && routed.apiKey) {
      return routed.apiKey;
    }
    const byok = this.credentials?.getCachedCredential("IMAGE", "cloudflare");
    if (byok?.apiKey) return byok.apiKey;
    return (process.env.CLOUDFLARE_API_TOKEN ?? "").trim();
  }

  private get modelName(): string {
    const routed = getAiExecutionContext().resolvedRoute;
    if (routed?.provider === "cloudflare" && routed.modelOverride) {
      return routed.modelOverride;
    }
    const byok = this.credentials?.getCachedCredential("IMAGE", "cloudflare");
    if (byok?.model) return byok.model;
    return (
      process.env.CLOUDFLARE_IMAGE_MODEL ??
      "@cf/black-forest-labs/flux-1-schnell"
    ).trim();
  }

  isConfigured(): boolean {
    return this.accountId.length > 0 && this.apiToken.length > 0;
  }

  async generateImage(
    request: GenerateImageRequest,
  ): Promise<GenerateImageResponse> {
    if (!this.isConfigured()) {
      throw new Error(
        "CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required",
      );
    }

    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(this.accountId)}/ai/run/${this.modelName}`;
    const numSteps = Math.max(
      1,
      Math.min(8, Number(process.env.CLOUDFLARE_FLUX_STEPS ?? 6) || 6),
    );

    this.logger.log(
      `Calling Cloudflare Workers AI (${this.modelName}, steps=${numSteps})`,
    );

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: request.prompt.slice(0, 2000),
        steps: numSteps,
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(
        `Cloudflare Workers AI error (${response.status}): ${errText.slice(0, 300)}`,
      );
    }

    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    let rawBuffer: Buffer;

    if (contentType.includes("application/json")) {
      const payload = (await response.json()) as {
        success?: boolean;
        result?: { image?: string };
        errors?: Array<{ message?: string }>;
      };

      const base64Image = payload?.result?.image;
      if (!base64Image) {
        const reason =
          payload?.errors?.[0]?.message ?? "No base64 image in Cloudflare response";
        throw new Error(`Cloudflare Flux failed: ${reason}`);
      }
      rawBuffer = Buffer.from(base64Image, "base64");
    } else {
      const arrayBuf = await response.arrayBuffer();
      rawBuffer = Buffer.from(arrayBuf);
    }

    const pngBuffer = await sharp(rawBuffer).png().toBuffer();
    const meta = await sharp(pngBuffer).metadata();

    return {
      buffer: pngBuffer,
      mimeType: "image/png",
      width: meta.width ?? request.width ?? 1024,
      height: meta.height ?? request.height ?? 1024,
      provider: "cloudflare",
      modelName: this.modelName,
      estimatedCost: 0,
      actualCost: 0,
      providerRequestId: `cf-${randomUUID()}`,
    };
  }
}
