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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const DialogueLineSchema = z.object({
  speaker: z.string().min(1).max(100),
  text: z.string().min(1).max(260),
  position: z
    .enum(["top-left", "top-right", "bottom-left", "bottom-right"])
    .optional()
    .default("top-right"),
});

export type DialogueLineDto = z.infer<typeof DialogueLineSchema>;

export const PanelCharacterInputSchema = z.object({
  characterId: z.preprocess(
    (v) => (typeof v === "string" && UUID_REGEX.test(v) ? v : undefined),
    z.string().uuid().optional(),
  ),
  characterName: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined),
    z.string().min(1).max(255).optional(),
  ),
  action: z.preprocess(
    (v) => (typeof v === "string" ? v : null),
    z.string().max(300).optional().nullable(),
  ),
  expression: z.preprocess(
    (v) => (typeof v === "string" ? v : null),
    z.string().max(300).optional().nullable(),
  ),
});

export type PanelCharacterInputDto = z.infer<typeof PanelCharacterInputSchema>;

export const StoryboardPanelDraftSchema = z.object({
  panelNumber: z.coerce.number().int().min(1),
  sceneDescription: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "Minimalist scene"),
    z.string().min(1),
  ),
  actionDescription: z.preprocess(
    (v) => (typeof v === "string" ? v : ""),
    z.string().optional().default(""),
  ),
  expressionDescription: z.preprocess(
    (v) => (typeof v === "string" ? v : ""),
    z.string().optional().default(""),
  ),
  cameraAngle: z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : "MEDIUM_SHOT"),
    z.string().max(100).optional().default("MEDIUM_SHOT"),
  ),
  textPlacement: z.preprocess(
    (v) => {
      if (typeof v !== "string") return undefined;
      const lower = v.trim().toLowerCase();
      return lower === "top" || lower === "center" || lower === "bottom"
        ? lower
        : undefined;
    },
    z.enum(["top", "center", "bottom"]).optional(),
  ),
  background: z.preprocess(
    (v) => (typeof v === "string" ? v : ""),
    z.string().optional().default(""),
  ),
  narration: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().slice(0, 400) : null),
    z.string().max(400).optional().nullable(),
  ),
  dialogue: z.preprocess(
    (v) => (Array.isArray(v) ? v : []),
    z.array(DialogueLineSchema).max(4).optional().default([]),
  ),
  characters: z.preprocess(
    (v) => (Array.isArray(v) ? v : []),
    z.array(PanelCharacterInputSchema).optional().default([]),
  ),
});

export type StoryboardPanelDraftDto = z.infer<
  typeof StoryboardPanelDraftSchema
>;

function normalizeLayoutType(raw: unknown): "VERTICAL" | "GRID" | "CAROUSEL" {
  const upper = String(raw ?? "")
    .trim()
    .toUpperCase();
  if (upper === "VERTICAL" || upper === "GRID" || upper === "CAROUSEL") {
    return upper;
  }
  return "CAROUSEL";
}

export const StoryboardResultSchema = z.object({
  layoutType: z.preprocess(
    normalizeLayoutType,
    z.enum(["VERTICAL", "GRID", "CAROUSEL"]).default("CAROUSEL"),
  ),
  panels: z.array(StoryboardPanelDraftSchema).min(1).max(30),
});

export type StoryboardResultDto = z.infer<typeof StoryboardResultSchema>;

export const UpdateStoryboardPanelsSchema = z.object({
  layoutType: z.preprocess(
    (v) => (v === undefined || v === null ? undefined : normalizeLayoutType(v)),
    z.enum(["VERTICAL", "GRID", "CAROUSEL"]).optional(),
  ),
  panels: z.array(StoryboardPanelDraftSchema).min(1).max(30),
});

export type UpdateStoryboardPanelsDto = z.infer<
  typeof UpdateStoryboardPanelsSchema
>;
