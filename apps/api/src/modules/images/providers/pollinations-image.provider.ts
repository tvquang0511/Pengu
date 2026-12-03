import { Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  ImageGenerationProvider,
} from "../image-provider.interface.js";

/**
 * Pollinations.ai free Flux image provider (0đ, no API key required).
 * Optional POLLINATIONS_API_KEY & POLLINATIONS_MODEL supported.
 */
@Injectable()
export class PollinationsImageProvider implements ImageGenerationProvider {
  readonly name = "pollinations" as const;
  private readonly logger = new Logger(PollinationsImageProvider.name);

  private get modelName(): string {
    return (process.env.POLLINATIONS_MODEL ?? "flux").trim() || "flux";
  }

  private get apiKey(): string {
    return (process.env.POLLINATIONS_API_KEY ?? "").trim();
  }

  isConfigured(): boolean {
    return (process.env.POLLINATIONS_DISABLED ?? "").toLowerCase() !== "true";
  }

  async generateImage(
    request: GenerateImageRequest,
  ): Promise<GenerateImageResponse> {
    const width = request.width ?? 768;
    const height = request.height ?? 960;
    const seed = Math.floor(Math.random() * 1_000_000_000);
    const trimmedPrompt = request.prompt.slice(0, 1200);

    const params = new URLSearchParams({
      model: this.modelName,
      width: String(width),
      height: String(height),
      nologo: "true",
      seed: String(seed),
    });

    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(trimmedPrompt)}?${params.toString()}`;
    this.logger.log(
      `Calling Pollinations.ai (${this.modelName}, ${width}x${height})`,
    );

    const headers: Record<string, string> = {};
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }

    const response = await fetch(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(
        `Pollinations.ai error (${response.status}): ${errText.slice(0, 300)}`,
      );
    }

    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    if (!contentType.startsWith("image/")) {
      const bodyPreview = await response.text().catch(() => "");
      throw new Error(
        `Pollinations.ai returned non-image (${contentType}): ${bodyPreview.slice(0, 200)}`,
      );
    }

    const rawBuffer = Buffer.from(await response.arrayBuffer());
    const pngBuffer = await sharp(rawBuffer).png().toBuffer();
    const meta = await sharp(pngBuffer).metadata();

    return {
      buffer: pngBuffer,
      mimeType: "image/png",
      width: meta.width ?? width,
      height: meta.height ?? height,
      provider: "pollinations",
      modelName: `pollinations/${this.modelName}`,
      estimatedCost: 0,
      actualCost: 0,
      providerRequestId: `poll-${randomUUID()}`,
    };
  }
}
