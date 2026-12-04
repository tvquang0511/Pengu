export type ImageProviderName =
  | "gemini"
  | "openai"
  | "cloudflare"
  | "pollinations"
  | "huggingface"
  | "together"
  | "fallback";

export type ReferenceImageRole = "style" | "anchor_panel" | "character_sheet";

export interface ReferenceImageInput {
  role: ReferenceImageRole;
  label?: string;
  buffer: Buffer;
}

export interface GenerateImageRequest {
  prompt: string;
  negativePrompt?: string | null;
  width?: number;
  height?: number;
  title?: string;
  subtitle?: string;
  accentColors?: string[];
  referenceImageBuffers?: Buffer[];
  referenceImages?: ReferenceImageInput[];
}

export interface GenerateImageResponse {
  buffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
  provider: ImageProviderName;
  modelName: string;
  estimatedCost: number;
  actualCost: number;
  providerRequestId: string;
}

export interface ImageGenerationProvider {
  readonly name: ImageProviderName;
  isConfigured(): boolean;
  generateImage(request: GenerateImageRequest): Promise<GenerateImageResponse>;
}
