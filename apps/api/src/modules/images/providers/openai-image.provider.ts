import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  ImageGenerationProvider,
} from "../image-provider.interface.js";

@Injectable()
export class OpenAiImageProvider implements ImageGenerationProvider {
  readonly name = "openai" as const;

  private getApiKey(): string {
    return (process.env.OPENAI_API_KEY ?? "").trim();
  }

  private getModel(): string {
    return (process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-1").trim();
  }

  isConfigured(): boolean {
    return (
      this.getApiKey().length > 0 &&
      (process.env.ENABLE_REAL_IMAGE_API ?? "true").toLowerCase() !== "false"
    );
  }

  async generateImage(
    request: GenerateImageRequest,
  ): Promise<GenerateImageResponse> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is not configured");
    }

    const modelName = this.getModel();
    const baseUrl = (
      process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"
    ).replace(/\/$/, "");

    const response = await fetch(`${baseUrl}/images/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        prompt: request.prompt,
        n: 1,
        size: "1024x1024",
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `OpenAI Image API error (${response.status}): ${errText || response.statusText}`,
      );
    }

    const data = (await response.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };

    const item = data.data?.[0];
    let buffer: Buffer;
    if (item?.b64_json) {
      buffer = Buffer.from(item.b64_json, "base64");
    } else if (item?.url) {
      const imgRes = await fetch(item.url);
      buffer = Buffer.from(await imgRes.arrayBuffer());
    } else {
      throw new Error("OpenAI Image API returned no image");
    }

    return {
      buffer,
      mimeType: "image/png",
      width: 1024,
      height: 1024,
      provider: this.name,
      modelName,
      estimatedCost: 0.04,
      actualCost: 0.04,
      providerRequestId: `openai-img-${randomUUID()}`,
    };
  }
}
