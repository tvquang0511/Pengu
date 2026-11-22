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
    return (process.env.GEMINI_IMAGE_MODEL ?? "gemini-2.5-flash-image").trim();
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
    const fullPrompt = request.negativePrompt
      ? `${request.prompt}. Avoid: ${request.negativePrompt}`
      : request.prompt;

    // Support legacy Imagen :predict models if explicitly configured
    if (modelName.startsWith("imagen-")) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:predict?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt: fullPrompt }],
          parameters: { sampleCount: 1, aspectRatio: "1:1" },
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

      return {
        buffer: Buffer.from(prediction.bytesBase64Encoded, "base64"),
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

    // Gemini native image generation (:generateContent)
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const parts: Array<Record<string, unknown>> = [];

    if (request.referenceImageBuffers?.length) {
      for (const buf of request.referenceImageBuffers) {
        parts.push({
          inlineData: {
            mimeType: "image/png",
            data: buf.toString("base64"),
          },
        });
      }
    }
    parts.push({ text: fullPrompt });

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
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
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { mimeType?: string; data?: string };
          }>;
        };
      }>;
    };

    const imagePart = data.candidates?.[0]?.content?.parts?.find(
      (p) => p.inlineData?.data,
    );

    if (!imagePart?.inlineData?.data) {
      throw new Error("Gemini Image API returned no inlineData image");
    }

    return {
      buffer: Buffer.from(imagePart.inlineData.data, "base64"),
      mimeType: imagePart.inlineData.mimeType ?? "image/png",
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
