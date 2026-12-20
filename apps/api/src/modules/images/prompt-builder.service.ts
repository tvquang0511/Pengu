import { Injectable } from "@nestjs/common";
import {
  getStoryDirection,
  resolveEffectiveDirection,
} from "../comics/directions/direction-registry.js";

@Injectable()
export class PromptBuilderService {
  buildCharacterSheetPrompt(params: {
    character: {
      name: string;
      description?: string | null;
      appearance: Record<string, unknown>;
      clothing: Record<string, unknown>;
      personality: Record<string, unknown>;
    };
    artStyle?: {
      basePrompt: string;
      negativePrompt?: string | null;
    } | null;
  }): { prompt: string; negativePrompt: string } {
    const baseStyle =
      params.artStyle?.basePrompt ??
      "Simple hand-drawn 2D webcomic illustration, minimalist expressive characters, clean ink outlines, soft pastel colors, white background";
    const appearance = JSON.stringify(params.character.appearance ?? {});
    const clothing = JSON.stringify(params.character.clothing ?? {});

    const prompt = [
      baseStyle,
      `Character reference sheet for "${params.character.name}" (${params.character.description ?? "main character"}).`,
      `Front view and side expression pose on clean white background.`,
      `Appearance details: ${appearance}.`,
      `Clothing details: ${clothing}.`,
      `Consistent proportions, minimalist dot eyes, clean sketchy ink lines, no text, no letters, no speech bubbles.`,
    ].join(" ");

    const negativePrompt =
      params.artStyle?.negativePrompt ??
      "text, letters, speech bubbles, watermark, photorealistic, 3d render, complex background";

    return { prompt, negativePrompt };
  }

  buildPanelPrompt(params: {
    direction?: string | null;
    artStyle: {
      basePrompt: string;
      negativePrompt?: string | null;
      visualRules?: unknown;
    };
    panel: {
      panelNumber: number;
      sceneDescription?: string | null;
      actionDescription?: string | null;
      expressionDescription?: string | null;
      cameraAngle?: string | null;
      background?: string | null;
    };
    characters: Array<{
      name: string;
      appearance: Record<string, unknown>;
      clothing: Record<string, unknown>;
      action?: string | null;
      expression?: string | null;
    }>;
  }): { prompt: string; negativePrompt: string } {
    const visualRules =
      (params.artStyle.visualRules as Record<string, unknown> | null) ?? {};
    const effectiveDirection = resolveEffectiveDirection({
      comicDirection: params.direction,
      artStyleVisualRules: visualRules,
    });
    const directionDef = getStoryDirection(effectiveDirection);

    if (!directionDef.requiresCharacters) {
      const guidance = directionDef.buildPanelImageGuidance(params.panel);
      const isPureWhiteSymbolic = effectiveDirection === "SYMBOLIC_ABSTRACT";

      const prompt = [
        params.artStyle.basePrompt,
        `${directionDef.id} illustration for Panel #${params.panel.panelNumber}: ${params.panel.sceneDescription ?? "Minimalist emotional visual"}.`,
        params.panel.actionDescription
          ? `Visual detail: ${params.panel.actionDescription}.`
          : "",
        guidance,
        isPureWhiteSymbolic
          ? "Pure solid white (#FFFFFF) background with 60-70% negative space. NO panel borders, NO frames, NO room or street scenery. IMPORTANT: Strictly NO text, NO speech bubbles, NO captions, NO letters, NO watermark."
          : "IMPORTANT: Draw artwork ONLY. Strictly NO text, NO speech bubbles, NO captions, NO letters, NO watermark.",
      ]
        .filter(Boolean)
        .join(" ");

      const negativePrompt =
        params.artStyle.negativePrompt ??
        "multiple colors, colorful background, complex scenery, border, frame, text, speech bubble, caption, letters, watermark, photorealistic, 3d";

      return { prompt, negativePrompt };
    }

    const charDescriptions =
      params.characters.length > 0
        ? params.characters
            .map((c) => {
              const app = c.appearance as Record<string, string>;
              const cloth = c.clothing as Record<string, string>;
              return `${c.name} (hair: ${app.hairStyle ?? "messy black"}, features: ${app.distinctiveFeatures ?? "minimalist dot eyes"}, outfit: ${cloth.top ?? "casual shirt"} in ${cloth.colors ?? "pastel"}, action: ${c.action ?? "standing"}, expression: ${c.expression ?? "natural"})`;
            })
            .join("; ")
        : "Minimalist expressive comic character";

    const prompt = [
      params.artStyle.basePrompt,
      `Camera angle: ${params.panel.cameraAngle ?? "MEDIUM_SHOT"}.`,
      `Scene: ${params.panel.sceneDescription ?? "Daily life scene"}.`,
      params.panel.actionDescription
        ? `Action: ${params.panel.actionDescription}.`
        : "",
      params.panel.expressionDescription
        ? `Expression: ${params.panel.expressionDescription}.`
        : "",
      params.panel.background
        ? `Background: ${params.panel.background}.`
        : "Clean minimal white background.",
      `Characters present (keep appearance identical across panels): ${charDescriptions}.`,
      "IMPORTANT: Draw artwork ONLY. Strictly NO text, NO speech bubbles, NO captions, NO letters, NO watermark.",
    ]
      .filter(Boolean)
      .join(" ");

    const negativePrompt =
      params.artStyle.negativePrompt ??
      "text, speech bubble, caption, letters, Vietnamese text, watermark, signature, photorealistic, 3d";

    return { prompt, negativePrompt };
  }
}
