import {
  getStoryDirection,
  resolveEffectiveDirection,
  type StoryDirectionId,
} from "../comics/directions/index.js";

export type RenderLayoutMode = "CAROUSEL" | "GRID" | "VERTICAL";

export interface DialogueBubble {
  speaker?: string;
  text: string;
  position?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
}

export type VisualMode = "CHARACTER_COMIC" | "SYMBOLIC_ABSTRACT";

export interface ResolvedRenderStyle {
  direction: StoryDirectionId;
  visualMode: VisualMode;
  canvasBg: string;
  borderColor: string;
  boxFill: string;
  boxStroke: string;
  textColor: string;
  borderStyle: "sketchy-ink" | "clean-solid" | "none";
  boxStyle:
    | "sketchy-rect"
    | "clean-double"
    | "rounded-card"
    | "subtitle-bar"
    | "none";
  narrationPosition: "top-center" | "top-left" | "bottom-center";
  showFooter: boolean;
  fontSize: number;
  fontFamily: string;
  artworkFit: "contain" | "cover";
  topReserveRatio: number;
  preserveWhitespace: boolean;
  accentColorName: string;
}

export function hexToRgba(hex: string): {
  r: number;
  g: number;
  b: number;
  alpha: number;
} {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b, alpha: 1 };
    }
  }
  return { r: 255, g: 255, b: 255, alpha: 1 };
}

export function resolveStyleFromArtStyle(
  artStyle?: {
    colorPalette?: unknown;
    visualRules?: unknown;
  } | null,
  comicDirection?: string | null,
): ResolvedRenderStyle {
  const palette = (artStyle?.colorPalette as Record<string, any> | null) ?? {};
  const rules = (artStyle?.visualRules as Record<string, any> | null) ?? {};
  const direction = resolveEffectiveDirection({
    comicDirection,
    artStyleVisualRules: rules,
  });
  const directionDef = getStoryDirection(direction);
  const dirDefaults = directionDef.defaultRenderRules;

  const visualMode: VisualMode =
    direction === "SYMBOLIC_ABSTRACT" ||
    directionDef.panelSlotMode === "TEXT_PLACEMENT" ||
    directionDef.panelSlotMode === "DIARY_SLIDE_TYPE"
      ? "SYMBOLIC_ABSTRACT"
      : "CHARACTER_COMIC";

  const isSymbolicDirection = direction === "SYMBOLIC_ABSTRACT";
  const artStyleIsSymbolic =
    rules.visualMode === "SYMBOLIC_ABSTRACT" ||
    rules.direction === "SYMBOLIC_ABSTRACT";

  return {
    direction,
    visualMode,
    canvasBg: palette.canvasBg ?? palette.background ?? "#FFFFFF",
    borderColor: palette.borderColor ?? palette.outline ?? "#111111",
    boxFill: palette.boxFill ?? "#FFFFFF",
    boxStroke: palette.boxStroke ?? palette.outline ?? "#111111",
    textColor: palette.textColor ?? "#111111",
    borderStyle:
      isSymbolicDirection && !artStyleIsSymbolic
        ? (dirDefaults.borderStyle ?? "none")
        : (rules.borderStyle ?? dirDefaults.borderStyle ?? "sketchy-ink"),
    boxStyle:
      isSymbolicDirection && !artStyleIsSymbolic
        ? (dirDefaults.boxStyle ?? "none")
        : (rules.boxStyle ?? dirDefaults.boxStyle ?? "sketchy-rect"),
    narrationPosition: rules.narrationPosition ?? "top-center",
    showFooter: rules.showFooter === true,
    fontSize:
      typeof rules.fontSize === "number"
        ? rules.fontSize
        : (dirDefaults.fontSize ?? 32),
    fontFamily:
      typeof rules.fontFamily === "string" && rules.fontFamily.trim().length > 0
        ? rules.fontFamily
        : rules.borderStyle === "clean-solid"
          ? "Segoe UI, Noto Sans, DejaVu Sans, Arial, sans-serif"
          : "Patrick Hand, Mali, Segoe Print, Comic Sans MS, Segoe UI, sans-serif",
    artworkFit: rules.artworkFit === "cover" ? "cover" : "contain",
    topReserveRatio:
      typeof rules.topReserveRatio === "number" ? rules.topReserveRatio : 0.22,
    preserveWhitespace:
      rules.preserveWhitespace === true ||
      dirDefaults.preserveWhitespace === true ||
      visualMode === "SYMBOLIC_ABSTRACT",
    accentColorName:
      typeof rules.accentColorName === "string" &&
      rules.accentColorName.trim().length > 0
        ? rules.accentColorName.trim()
        : "crimson red marker",
  };
}
