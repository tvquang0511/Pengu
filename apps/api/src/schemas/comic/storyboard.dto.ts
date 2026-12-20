import { z } from "zod";

export const CameraAngleEnum = z.enum([
  "WIDE_SHOT",
  "MEDIUM_SHOT",
  "CLOSE_UP",
  "OVER_SHOULDER",
  "TOP_DOWN",
  "TEXT_TOP",
  "TEXT_CENTER",
  "TEXT_BOTTOM",
  "POV_HANDS",
  "POV_ACROSS_TABLE",
  "POV_WINDOW",
  "POV_WALKING",
  "POV_CLOSE_OBJECT",
  "CHAT_SCREEN",
  "UNSENT_NOTE",
  "MOOD_ARTWORK",
]);

export const DialogueLineSchema = z.object({
  speaker: z.string().min(1).max(100),
  text: z.string().min(1).max(220),
  position: z
    .enum(["top-left", "top-right", "bottom-left", "bottom-right"])
    .optional()
    .default("top-right"),
});

export type DialogueLineDto = z.infer<typeof DialogueLineSchema>;

export const PanelCharacterInputSchema = z.object({
  characterId: z.string().uuid().optional(),
  characterName: z.string().min(1).max(255).optional(),
  action: z.string().max(300).optional().nullable(),
  expression: z.string().max(300).optional().nullable(),
});

export type PanelCharacterInputDto = z.infer<typeof PanelCharacterInputSchema>;

export const StoryboardPanelDraftSchema = z.object({
  panelNumber: z.number().int().min(1),
  sceneDescription: z.string().min(1),
  actionDescription: z.string().optional().default(""),
  expressionDescription: z.string().optional().default(""),
  cameraAngle: z.string().max(100).optional().default("MEDIUM_SHOT"),
  textPlacement: z.enum(["top", "center", "bottom"]).optional(),
  background: z.string().optional().default(""),
  narration: z.string().max(260).optional().nullable(),
  dialogue: z.array(DialogueLineSchema).max(4).optional().default([]),
  characters: z.array(PanelCharacterInputSchema).optional().default([]),
});

export type StoryboardPanelDraftDto = z.infer<
  typeof StoryboardPanelDraftSchema
>;

export const StoryboardResultSchema = z.object({
  layoutType: z.enum(["VERTICAL", "GRID", "CAROUSEL"]).optional().default("VERTICAL"),
  panels: z.array(StoryboardPanelDraftSchema).min(1).max(30),
});

export type StoryboardResultDto = z.infer<typeof StoryboardResultSchema>;

export const UpdateStoryboardPanelsSchema = z.object({
  layoutType: z.enum(["VERTICAL", "GRID", "CAROUSEL"]).optional(),
  panels: z.array(StoryboardPanelDraftSchema).min(1).max(30),
});

export type UpdateStoryboardPanelsDto = z.infer<
  typeof UpdateStoryboardPanelsSchema
>;
