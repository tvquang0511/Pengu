import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  ImageGenerationProvider,
} from "../image-provider.interface.js";

@Injectable()
export class GeminiImageProvider implements ImageGenerationProvider {
  readonly name = "gemini" as const;

  private getApiKey(): string {
    return (process.env.GEMINI_API_KEY ?? "").trim();
  }

  private getModel(): string {
    return (
      process.env.GEMINI_IMAGE_MODEL ?? "imagen-3.0-generate-002"
    ).trim();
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
      throw new Error("GEMINI_API_KEY is not configured");
    }

    const modelName = this.getModel();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:predict?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        instances: [
          {
            prompt: request.negativePrompt
              ? `${request.prompt}. Avoid: ${request.negativePrompt}`
              : request.prompt,
          },
        ],
        parameters: {
          sampleCount: 1,
          aspectRatio: "1:1",
        },
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `Gemini Image API error (${response.status}): ${errText || response.statusText}`,
      );
    }

    const data = (await response.json()) as {
      predictions?: Array<{
        bytesBase64Encoded?: string;
        mimeType?: string;
      }>;
    };

    const prediction = data.predictions?.[0];
    if (!prediction?.bytesBase64Encoded) {
      throw new Error("Gemini Image API returned no image bytes");
    }

    const buffer = Buffer.from(prediction.bytesBase64Encoded, "base64");
    return {
      buffer,
      mimeType: prediction.mimeType ?? "image/png",
      width: request.width ?? 1024,
      height: request.height ?? 1024,
      provider: this.name,
      modelName,
      estimatedCost: 0.03,
      actualCost: 0.03,
      providerRequestId: `gemini-img-${randomUUID()}`,
    };
  }
}
