import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type {
  GenerateImageRequest,
  GenerateImageResponse,
  ImageGenerationProvider,
} from "../image-provider.interface.js";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

@Injectable()
export class FallbackSvgImageProvider implements ImageGenerationProvider {
  readonly name = "fallback" as const;

  isConfigured(): boolean {
    return true;
  }

  async generateImage(
    request: GenerateImageRequest,
  ): Promise<GenerateImageResponse> {
    const width = request.width ?? 768;
    const height = request.height ?? 768;
    const shirtColor = request.accentColors?.[0] ?? "#93C5FD";
    const secondColor = request.accentColors?.[1] ?? "#FDA4AF";
    const label = escapeXml((request.title ?? "StoryCanvas Panel").slice(0, 42));
    const sub = escapeXml((request.subtitle ?? "Hand-drawn minimalist draft").slice(0, 60));

    // Minimalist hand-drawn doodle style SVG converted to PNG via Sharp
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="100%" height="100%" fill="#FFFDF9"/>
      <rect x="18" y="18" width="${width - 36}" height="${height - 36}" fill="none" stroke="#1E1E1E" stroke-width="4" rx="8"/>
      <!-- Simple floor line -->
      <path d="M 60 ${height - 140} Q ${width / 2} ${height - 135} ${width - 60} ${height - 142}" stroke="#CBD5E1" stroke-width="3" fill="none"/>
      <!-- Character 1 (minimalist hand-drawn style) -->
      <g transform="translate(${width * 0.34}, ${height * 0.45})">
        <circle cx="0" cy="-65" r="46" fill="#FFFFFF" stroke="#1E1E1E" stroke-width="4"/>
        <path d="M -38 -95 Q -10 -128 28 -102 Q 46 -80 42 -68" fill="none" stroke="#1E1E1E" stroke-width="5" stroke-linecap="round"/>
        <circle cx="-14" cy="-68" r="3.5" fill="#1E1E1E"/>
        <circle cx="14" cy="-68" r="3.5" fill="#1E1E1E"/>
        <path d="M -12 -45 Q 0 -42 12 -46" stroke="#1E1E1E" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M -22 -18 L 22 -18 L 32 72 L -32 72 Z" fill="${shirtColor}" stroke="#1E1E1E" stroke-width="4" stroke-linejoin="round"/>
        <line x1="-14" y1="72" x2="-20" y2="145" stroke="#1E1E1E" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="14" y1="72" x2="22" y2="145" stroke="#1E1E1E" stroke-width="4.5" stroke-linecap="round"/>
      </g>
      <!-- Character 2 -->
      <g transform="translate(${width * 0.66}, ${height * 0.48})">
        <circle cx="0" cy="-60" r="40" fill="#FFFFFF" stroke="#1E1E1E" stroke-width="4"/>
        <path d="M -32 -88 Q 0 -116 32 -86" fill="none" stroke="#1E1E1E" stroke-width="5" stroke-linecap="round"/>
        <circle cx="-12" cy="-62" r="3.5" fill="#1E1E1E"/>
        <circle cx="12" cy="-62" r="3.5" fill="#1E1E1E"/>
        <line x1="-10" y1="-42" x2="10" y2="-42" stroke="#1E1E1E" stroke-width="3" stroke-linecap="round"/>
        <path d="M -20 -18 L 20 -18 L 28 65 L -28 65 Z" fill="${secondColor}" stroke="#1E1E1E" stroke-width="4" stroke-linejoin="round"/>
        <line x1="-12" y1="65" x2="-16" y2="132" stroke="#1E1E1E" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="12" y1="65" x2="16" y2="132" stroke="#1E1E1E" stroke-width="4.5" stroke-linecap="round"/>
      </g>
      <!-- Subtle draft tag at bottom -->
      <text x="${width / 2}" y="${height - 72}" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#475569">${label}</text>
      <text x="${width / 2}" y="${height - 46}" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#94A3B8">${sub}</text>
    </svg>`;

    const buffer = await sharp(Buffer.from(svg)).png().toBuffer();

    return {
      buffer,
      mimeType: "image/png",
      width,
      height,
      provider: this.name,
      modelName: "local-doodle-svg-v1",
      estimatedCost: 0,
      actualCost: 0,
      providerRequestId: `local-svg-${randomUUID()}`,
    };
  }
}
