import { Injectable } from "@nestjs/common";
import { normalizeStoryDirection } from "../../comics/directions/index.js";
import { findAgentPersona } from "../agent-personas.catalog.js";
import type { CompiledExecutionPlan } from "../tools/agent-tool.interface.js";

export interface CompileIntentInput {
  rawUserInstruction?: string | null;
  goalType: string;
  storyId?: string | null;
  personaId?: string | null;
  brandKit: {
    defaultDirection: string;
    defaultPanelCount: number;
    name?: string;
  };
}

/**
 * Layer 1 Deterministic Intent Compiler (0ms latency, 100% deterministic priority):
 * Priority order: Explicit User Instruction > Persona Preset > Brand Kit Default.
 */
@Injectable()
export class AgentIntentCompiler {
  extractPanelCount(rawText: string): number | null {
    if (!rawText) return null;
    const match = rawText.match(
      /(?:^|[^\d])(\d{1,2})\s*(?:khung\s*tranh|khung|ô\s*tranh|ô|slide|trang|panel)/i,
    );
    if (!match?.[1]) return null;
    const n = Number(match[1]);
    if (Number.isInteger(n) && n >= 3 && n <= 16) {
      return n;
    }
    return null;
  }

  extractDirection(rawText: string): string | null {
    if (!rawText) return null;
    const lower = rawText.toLowerCase();

    if (
      lower.includes("symbolic_abstract") ||
      lower.includes("trừu tượng") ||
      lower.includes("doodle") ||
      lower.includes("ẩn dụ")
    ) {
      return "SYMBOLIC_ABSTRACT";
    }
    if (
      lower.includes("pov_first_person") ||
      lower.includes("góc nhìn thứ nhất") ||
      /\bpov\b/.test(lower)
    ) {
      return "POV_FIRST_PERSON";
    }
    if (
      lower.includes("listicle_healing") ||
      lower.includes("listicle") ||
      lower.includes("gạch đầu dòng") ||
      lower.includes("bài học")
    ) {
      return "LISTICLE_HEALING";
    }
    if (
      lower.includes("character_comic") ||
      lower.includes("classic_character") ||
      lower.includes("bám sát nhân vật") ||
      lower.includes("nhân vật xuyên suốt")
    ) {
      return "CHARACTER_COMIC";
    }
    return null;
  }

  extractSourceMode(
    rawText: string,
    storyId?: string | null,
  ): CompiledExecutionPlan["sourceMode"] {
    if (storyId) return "ATTACHED_STORY";
    const clean = rawText.trim();
    const lower = clean.toLowerCase();

    const mentionsApify = lower.includes("apify");
    const wantsFreshScan =
      /(cào|quét|scrape|trigger|thu thập|lấy dữ liệu mới)/i.test(lower);

    if (mentionsApify && wantsFreshScan) {
      return "APIFY_FRESH_SCAN";
    }
    if (mentionsApify || /(viral\s*trend|trend\s*radar)/i.test(lower)) {
      return "APIFY_EXISTING_TREND";
    }
    if (clean.length >= 350) {
      return "RAW_PASTED_TEXT";
    }
    return "BEST_INBOX_CANDIDATE";
  }

  compile(input: CompileIntentInput): CompiledExecutionPlan {
    const rawUser = (input.rawUserInstruction ?? "").trim();
    const persona = findAgentPersona(input.personaId);

    const userPanelCount = this.extractPanelCount(rawUser);
    const targetPanelCount =
      userPanelCount ??
      persona?.defaultPanelCount ??
      input.brandKit.defaultPanelCount ??
      8;

    const userDirection = this.extractDirection(rawUser);
    const direction = normalizeStoryDirection(
      userDirection ??
        persona?.recommendedDirection ??
        input.brandKit.defaultDirection ??
        "SYMBOLIC_ABSTRACT",
    );

    const sourceMode = this.extractSourceMode(rawUser, input.storyId);
    const includeTextInImage =
      /(chữ trong ảnh|viết chữ trực tiếp|in text|text in image)/i.test(rawUser);

    const editorialNotes = [
      persona ? `[Persona: ${persona.name}] ${persona.instructionPreset}` : "",
      rawUser,
    ]
      .filter(Boolean)
      .join("\n");

    const selectionQuery =
      sourceMode === "BEST_INBOX_CANDIDATE" && rawUser.length > 0 && rawUser.length < 350
        ? rawUser
        : undefined;

    return {
      intent:
        input.goalType === "DISCOVERY_TRIAGE"
          ? "DISCOVERY_TRIAGE"
          : "PRODUCE_COMIC",
      sourceMode,
      targetPanelCount,
      direction,
      includeTextInImage,
      editorialNotes,
      selectionQuery,
    };
  }
}
