export interface ArtStyleResponseDto {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  basePrompt?: string;
  negativePrompt?: string | null;
  isDefault: boolean;
  colorPalette?: Record<string, unknown> | null;
  visualRules?: {
    styleReferenceStorageKey?: string;
    styleReferenceUpdatedAt?: string;
    borderStyle?: string;
    boxStyle?: string;
    narrationPosition?: string;
    fontSize?: number;
    fontFamily?: string;
    [key: string]: unknown;
  } | null;
}
