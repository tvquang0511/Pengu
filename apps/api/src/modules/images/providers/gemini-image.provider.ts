import { Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  ImageGenerationProvider,
} from "../image-provider.interface.js";

@Injectable()
export class GeminiImageProvider implements ImageGenerationProvider {
  readonly name = "gemini" as const;
  private readonly logger = new Logger(GeminiImageProvider.name);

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
          parameters: { sampleCount: 1, aspectRatio: "3:4" },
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

    const labeledRefs =
      request.referenceImages && request.referenceImages.length > 0
        ? request.referenceImages
        : (request.referenceImageBuffers ?? []).map((buffer) => ({
            role: "anchor_panel" as const,
            buffer,
          }));

    labeledRefs.forEach((ref, idx) => {
      const num = idx + 1;
      if (ref.role === "style") {
        parts.push({
          text: `IMAGE ${num} (STYLE REFERENCE ONLY): Match ONLY the drawing style, ink line weight, shading, and minimalist aesthetic of this reference image. Do NOT copy the characters, pose, or scene from this image.`,
        });
      } else if (ref.role === "character_sheet") {
        parts.push({
          text: `IMAGE ${num} (CHARACTER DESIGN REFERENCE${ref.label ? ` — ${ref.label}` : ""}): Keep this character's exact face, hairstyle, body proportions, and outfit.`,
        });
      } else {
        parts.push({
          text: `IMAGE ${num} (CHARACTER & CONTINUITY ANCHOR FROM PANEL #1): Keep the exact same character faces, hairstyles, proportions, outfits, and visual continuity from this panel while drawing a brand-new scene.`,
        });
      }

      parts.push({
        inlineData: {
          mimeType: "image/png",
          data: ref.buffer.toString("base64"),
        },
      });
    });

    parts.push({
      text: [
        "GENERATION RULES:",
        "- Draw a brand-new vertical 4:5 portrait comic illustration matching the scene description below.",
        "- Fill the entire frame edge-to-edge with the illustration (do NOT add extra blank white borders or empty top margin — captions will be rendered separately).",
        "- STRICTLY NO text, NO letters, NO speech bubbles, NO captions, NO watermarks.",
        "",
        fullPrompt,
      ].join("\n"),
    });

    this.logger.log(
      `Calling Gemini Image API (${modelName}, refs=[${labeledRefs.map((r) => r.role).join(",")}])`,
    );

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

    const rawBuffer = Buffer.from(imagePart.inlineData.data, "base64");
    const pngBuffer = await sharp(rawBuffer).png().toBuffer();
    const meta = await sharp(pngBuffer).metadata();

    return {
      buffer: pngBuffer,
      mimeType: "image/png",
      width: meta.width ?? request.width ?? 1024,
      height: meta.height ?? request.height ?? 1280,
      provider: this.name,
      modelName,
      estimatedCost: 0.03,
      actualCost: 0.03,
      providerRequestId: `gemini-img-${randomUUID()}`,
    };
  }
}
