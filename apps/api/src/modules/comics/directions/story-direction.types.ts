import { z } from "zod";

export const StoryDirectionEnum = z.enum([
  "CHARACTER_COMIC",
  "SYMBOLIC_ABSTRACT",
  "POV_FIRST_PERSON",
  "SINGLE_OBJECT_TIMELINE",
  "TEXT_MESSAGE_DIARY",
  "LISTICLE_HEALING",
]);

export type StoryDirectionId = z.infer<typeof StoryDirectionEnum>;

export const DirectionRecommendationItemSchema = z.object({
  direction: StoryDirectionEnum,
  fitScore: z.coerce.number().int().min(0).max(100),
  recommendedPanels: z.coerce.number().int().min(4).max(20).optional(),
  reason: z.string().min(1).max(260),
});

export type DirectionRecommendationItemDto = z.infer<
  typeof DirectionRecommendationItemSchema
>;

export type PanelSlotMode =
  | "CAMERA_ANGLE"
  | "TEXT_PLACEMENT"
  | "POV_FRAMING"
  | "DIARY_SLIDE_TYPE";

export interface StoryDirectionPublicDto {
  id: StoryDirectionId;
  name: string;
  shortLabel: string;
  tagline: string;
  description: string;
  bestFor: string;
  requiresCharacters: boolean;
  panelSlotMode: PanelSlotMode;
  slotOptions: Array<{ value: string; label: string }>;
  defaultSlotValue: string;
  defaultRenderRules: {
    borderStyle?: "sketchy-ink" | "clean-solid" | "none";
    boxStyle?:
      | "sketchy-rect"
      | "clean-double"
      | "rounded-card"
      | "subtitle-bar"
      | "none";
    preserveWhitespace?: boolean;
    fontSize?: number;
  };
}

export interface DirectionPanelPromptContext {
  panelNumber: number;
  cameraAngle?: string | null;
  sceneDescription?: string | null;
  actionDescription?: string | null;
  expressionDescription?: string | null;
  background?: string | null;
}

export interface StoryDirectionDefinition extends StoryDirectionPublicDto {
  buildAdaptationInstruction(): string;
  buildStoryboardSystemPrompt(params: {
    targetPanelCount: number;
    language: string;
    accentColorName: string;
  }): string;
  buildPanelImageGuidance(panel: DirectionPanelPromptContext): string;
}
