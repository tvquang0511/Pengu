import {
  getStoryDirection,
  normalizeStoryDirection,
  type StoryDirectionId,
} from "../directions/index.js";

export type LintSeverity = "INFO" | "WARNING" | "ERROR";

export interface StoryboardLintIssue {
  panelNumber: number; // 0 = comic-level issue
  code: string;
  severity: LintSeverity;
  message: string;
  fixSuggestion: string;
  source: "RULE" | "LLM";
}

export interface StoryboardLintReport {
  overallScore: number;
  passed: boolean;
  mode: "rules" | "full";
  direction: StoryDirectionId;
  totalPanels: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  issues: StoryboardLintIssue[];
  lintedAt: string;
}

export interface LintablePanelInput {
  panelNumber: number;
  narration?: string | null;
  dialogue?: unknown;
  sceneDescription?: string | null;
  actionDescription?: string | null;
  expressionDescription?: string | null;
  cameraAngle?: string | null;
  background?: string | null;
  imagePrompt?: string | null;
  characterCount?: number;
}

export function extractDialogueTexts(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const texts: string[] = [];
  for (const entry of raw) {
    if (typeof entry === "string" && entry.trim()) {
      texts.push(entry.trim());
    } else if (entry && typeof entry === "object") {
      const obj = entry as Record<string, unknown>;
      const t =
        typeof obj.text === "string"
          ? obj.text.trim()
          : typeof obj.line === "string"
            ? obj.line.trim()
            : "";
      if (t) texts.push(t);
    }
  }
  return texts;
}

export function runDeterministicStoryboardRules(params: {
  direction: string;
  panels: LintablePanelInput[];
}): StoryboardLintReport {
  const directionId = normalizeStoryDirection(params.direction);
  const dirDef = getStoryDirection(directionId);
  const validSlots = new Set(dirDef.slotOptions.map((s) => s.value));
  const panels = [...params.panels].sort(
    (a, b) => a.panelNumber - b.panelNumber,
  );
  const issues: StoryboardLintIssue[] = [];

  // 1. Panel count check
  if (panels.length < 4 || panels.length > 20) {
    issues.push({
      panelNumber: 0,
      code: "PANEL_COUNT_OUT_OF_RANGE",
      severity: "ERROR",
      message: `Số khung tranh (${panels.length}) nằm ngoài khoảng chuẩn 4–20 khung.`,
      fixSuggestion:
        panels.length < 4
          ? "Bổ sung thêm khung diễn tiến để câu chuyện có mở đầu, cao trào và kết thúc."
          : "Gộp các khung trùng nhịp để giữ bộ truyện gọn trong 8–16 khung.",
      source: "RULE",
    });
  }

  let consecutiveSlot = "";
  let consecutiveSlotCount = 0;
  let totalCharacterAnchors = 0;

  for (const panel of panels) {
    const narration = (panel.narration ?? "").trim();
    const dialogues = extractDialogueTexts(panel.dialogue);
    const totalDialogueChars = dialogues.reduce((sum, d) => sum + d.length, 0);
    const scene = (panel.sceneDescription ?? "").trim();
    const prompt = (panel.imagePrompt ?? "").trim();
    const slot = (panel.cameraAngle ?? "").trim();

    if ((panel.characterCount ?? 0) > 0) {
      totalCharacterAnchors++;
    }

    // 2. Narration length aligned with StoryboardPage (95 warn / 135 error)
    if (narration.length > 135) {
      issues.push({
        panelNumber: panel.panelNumber,
        code: "NARRATION_TOO_LONG",
        severity: "ERROR",
        message: `Khung #${panel.panelNumber} có lời dẫn quá dài (${narration.length} ký tự > 135), sẽ làm chật khung 1080×1350.`,
        fixSuggestion:
          "Rút gọn lời dẫn xuống còn 1–2 câu súc tích (dưới 90 ký tự).",
        source: "RULE",
      });
    } else if (narration.length > 95) {
      issues.push({
        panelNumber: panel.panelNumber,
        code: "NARRATION_TOO_LONG",
        severity: "WARNING",
        message: `Khung #${panel.panelNumber} có lời dẫn hơi dài (${narration.length} ký tự > 95).`,
        fixSuggestion: "Nên tinh gọn dưới 90 ký tự để chữ nổi bật trên slide.",
        source: "RULE",
      });
    }

    // 3. Dialogue overload
    if (totalDialogueChars > 160) {
      issues.push({
        panelNumber: panel.panelNumber,
        code: "DIALOGUE_OVERLOAD",
        severity: "ERROR",
        message: `Khung #${panel.panelNumber} có tổng lời thoại quá dài (${totalDialogueChars} ký tự).`,
        fixSuggestion: "Tách bớt thoại sang khung kế hoặc cắt câu thừa.",
        source: "RULE",
      });
    } else if (dialogues.length > 2 || dialogues.some((d) => d.length > 90)) {
      issues.push({
        panelNumber: panel.panelNumber,
        code: "DIALOGUE_OVERLOAD",
        severity: "WARNING",
        message: `Khung #${panel.panelNumber} có ${dialogues.length} bóng thoại hoặc câu thoại vượt 90 ký tự.`,
        fixSuggestion:
          "Giữ tối đa 1–2 bóng thoại ngắn mỗi khung để người đọc lướt mượt.",
        source: "RULE",
      });
    }

    // 4. Direction dialogue mismatch (Symbolic / Single-Object shouldn't use multi-bubble speech)
    if (
      (directionId === "SYMBOLIC_ABSTRACT" ||
        directionId === "SINGLE_OBJECT_TIMELINE") &&
      dialogues.length >= 2
    ) {
      issues.push({
        panelNumber: panel.panelNumber,
        code: "DIRECTION_DIALOGUE_MISMATCH",
        severity: "WARNING",
        message: `Hướng ${dirDef.shortLabel} không nên dùng nhiều bóng thoại nhân vật ở khung #${panel.panelNumber}.`,
        fixSuggestion:
          "Gộp ý chính vào ô lời dẫn (narration) để giữ bố cục khoảng trắng tối giản.",
        source: "RULE",
      });
    }

    // 5. Invalid slot value for current Direction
    if (slot && validSlots.size > 0 && !validSlots.has(slot)) {
      issues.push({
        panelNumber: panel.panelNumber,
        code: "INVALID_SLOT_VALUE",
        severity: "WARNING",
        message: `Góc máy/vị trí chữ "${slot}" ở khung #${panel.panelNumber} không khớp với hướng ${dirDef.shortLabel}.`,
        fixSuggestion: `Đổi sang một trong các giá trị chuẩn: ${Array.from(validSlots).join(", ")}.`,
        source: "RULE",
      });
    }

    // 6. Monotonous shot / placement sequence (3+ identical in a row)
    if (slot) {
      if (slot === consecutiveSlot) {
        consecutiveSlotCount++;
        if (consecutiveSlotCount === 3) {
          issues.push({
            panelNumber: panel.panelNumber,
            code: "MONOTONOUS_SHOT_SEQUENCE",
            severity: "WARNING",
            message: `3 khung liên tiếp (kết thúc ở khung #${panel.panelNumber}) lặp cùng bố cục "${slot}".`,
            fixSuggestion:
              "Đổi góc máy hoặc vị trí đặt chữ để tạo nhịp thị giác sinh động hơn.",
            source: "RULE",
          });
        }
      } else {
        consecutiveSlot = slot;
        consecutiveSlotCount = 1;
      }
    }

    // 7. Missing visual description
    if (scene.length < 20 && prompt.length < 20) {
      issues.push({
        panelNumber: panel.panelNumber,
        code: "MISSING_VISUAL_DESCRIPTION",
        severity: "ERROR",
        message: `Khung #${panel.panelNumber} thiếu mô tả cảnh (sceneDescription) và imagePrompt.`,
        fixSuggestion:
          "Mô tả rõ chủ thể, hành động, ánh sáng và bối cảnh để AI vẽ chính xác.",
        source: "RULE",
      });
    }
  }

  // 8. Weak opening / closing
  if (panels.length >= 2) {
    const first = panels[0];
    const last = panels[panels.length - 1];
    const firstHasText =
      Boolean((first.narration ?? "").trim()) ||
      extractDialogueTexts(first.dialogue).length > 0;
    const lastHasText =
      Boolean((last.narration ?? "").trim()) ||
      extractDialogueTexts(last.dialogue).length > 0;

    if (!firstHasText) {
      issues.push({
        panelNumber: first.panelNumber,
        code: "WEAK_OPENING_HOOK",
        severity: "WARNING",
        message: "Khung #1 chưa có lời dẫn hoặc thoại mở đầu (Hook Slide 1).",
        fixSuggestion:
          "Thêm 1 câu hook ngắn gây tò mò hoặc chạm cảm xúc ngay ở khung đầu.",
        source: "RULE",
      });
    }
    if (!lastHasText) {
      issues.push({
        panelNumber: last.panelNumber,
        code: "WEAK_CLOSING_PUNCH",
        severity: "WARNING",
        message: `Khung cuối (#${last.panelNumber}) chưa có câu chốt đọng cảm xúc.`,
        fixSuggestion:
          "Thêm 1 câu kết ngắn tạo dư âm hoặc cú twist nhẹ ở slide cuối.",
        source: "RULE",
      });
    }
  }

  // 9. Character anchor check for CHARACTER_COMIC
  if (
    dirDef.requiresCharacters &&
    panels.length >= 4 &&
    totalCharacterAnchors === 0
  ) {
    issues.push({
      panelNumber: 0,
      code: "MISSING_CHARACTER_ANCHOR",
      severity: "INFO",
      message:
        "Hướng Khóa nhân vật chưa liên kết CharacterProfile nào vào các khung tranh.",
      fixSuggestion:
        "Gắn nhân vật vào khung hoặc mô tả cố định trang phục trong từng prompt để tăng độ đồng nhất.",
      source: "RULE",
    });
  }

  return buildLintReportSummary(directionId, panels.length, "rules", issues);
}

export function buildLintReportSummary(
  direction: StoryDirectionId,
  totalPanels: number,
  mode: "rules" | "full",
  issues: StoryboardLintIssue[],
): StoryboardLintReport {
  let errorCount = 0;
  let warningCount = 0;
  let infoCount = 0;
  let penalty = 0;

  for (const issue of issues) {
    if (issue.severity === "ERROR") {
      errorCount++;
      penalty += 18;
    } else if (issue.severity === "WARNING") {
      warningCount++;
      penalty += 7;
    } else {
      infoCount++;
      penalty += 2;
    }
  }

  const overallScore = Math.max(0, Math.min(100, 100 - penalty));
  const passed = overallScore >= 75 && errorCount === 0;

  return {
    overallScore,
    passed,
    mode,
    direction,
    totalPanels,
    errorCount,
    warningCount,
    infoCount,
    issues,
    lintedAt: new Date().toISOString(),
  };
}
