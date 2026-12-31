import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { PrismaService } from "../../../database/prisma.service.js";
import { AiCredentialsService } from "../../ai/ai-credentials.service.js";
import { AiTaskRoutingService } from "../../ai/ai-task-routing.service.js";
import { AiUsageGuardService } from "../../ai/ai-usage-guard.service.js";
import { getStoryDirection, normalizeStoryDirection } from "../directions/index.js";
import {
  buildLintReportSummary,
  extractDialogueTexts,
  runDeterministicStoryboardRules,
  type StoryboardLintIssue,
  type StoryboardLintReport,
} from "./storyboard-rules.util.js";

export const MAX_AUTO_FIX_ROUNDS = 2;

function trimSentenceClean(text: string, maxLen: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen - 1);
  const lastBreak = Math.max(
    sliced.lastIndexOf("."),
    sliced.lastIndexOf("!"),
    sliced.lastIndexOf("?"),
    sliced.lastIndexOf(","),
    sliced.lastIndexOf(" "),
  );
  const cut = lastBreak > maxLen * 0.55 ? sliced.slice(0, lastBreak) : sliced;
  return `${cut.replace(/[,;:\s]+$/, "")}…`;
}

function parseJsonLoose(raw: string): Record<string, any> | null {
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, any>;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, any>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

@Injectable()
export class StoryboardLinterService {
  private readonly logger = new Logger(StoryboardLinterService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly credentials?: AiCredentialsService,
    @Optional() private readonly usageGuard?: AiUsageGuardService,
    @Optional() private readonly taskRouting?: AiTaskRoutingService,
  ) {}

  private async callCompactJsonLlm(
    operation: "lint" | "auto_fix",
    systemPrompt: string,
    userPrompt: string,
    comicId: string,
  ): Promise<Record<string, any> | null> {
    const routed = this.taskRouting?.resolveRoute("STORYBOARD_LINT_FIX");
    const byokOpenAi =
      routed?.provider === "openai" && routed.apiKey
        ? {
            apiKey: routed.apiKey,
            baseUrl: routed.baseUrl,
            model: routed.modelOverride,
          }
        : this.credentials?.getCachedCredential("LLM", "openai");
    const openAiKey =
      byokOpenAi?.apiKey ||
      (process.env.OPENAI_API_KEY ?? process.env.FITAI_API_KEY ?? "").trim();

    if (!openAiKey) return null;

    await this.usageGuard?.assertWithinBudget({
      category: "LLM",
      provider: "openai",
      operation: `STORYBOARD_LINT_FIX:${operation}`,
    });

    const baseUrl = (
      byokOpenAi?.baseUrl ||
      process.env.OPENAI_BASE_URL ||
      "https://api.openai.com/v1"
    )
      .trim()
      .replace(/\/$/, "");
    const model = (
      byokOpenAi?.model ||
      process.env.OPENAI_MODEL ||
      "gpt-4o-mini"
    ).trim();

    const startedAt = Date.now();
    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: 0.25,
          max_tokens: 1400,
        }),
        signal: AbortSignal.timeout(30_000),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => res.statusText);
        throw new Error(`HTTP ${res.status}: ${errText.slice(0, 180)}`);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const rawContent = json?.choices?.[0]?.message?.content ?? "";
      await this.usageGuard?.recordUsage({
        category: "LLM",
        provider: "openai",
        model,
        operation,
        keySource: byokOpenAi ? "BYOK" : "SYSTEM_ENV",
        inputTokens:
          json?.usage?.prompt_tokens ??
          Math.ceil((systemPrompt.length + userPrompt.length) / 3.8),
        outputTokens:
          json?.usage?.completion_tokens ?? Math.ceil(rawContent.length / 3.8),
        durationMs: Date.now() - startedAt,
        status: "OK",
        comicId,
      });

      return parseJsonLoose(rawContent);
    } catch (err) {
      await this.usageGuard?.recordUsage({
        category: "LLM",
        provider: "openai",
        model,
        operation,
        durationMs: Date.now() - startedAt,
        status: "FAILED",
        errorMessage: err instanceof Error ? err.message : String(err),
        comicId,
      });
      this.logger.warn(
        `StoryboardLinter LLM (${operation}) fallback to rules: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return null;
    }
  }

  async lintVersion(
    comicId: string,
    versionId: string,
    options?: { mode?: "rules" | "full" },
  ): Promise<StoryboardLintReport & { autoFixCount: number; remainingRounds: number }> {
    const version = await this.prisma.comicVersion.findUnique({
      where: { id: versionId },
      include: {
        comic: true,
        panels: {
          orderBy: { panelNumber: "asc" },
          include: { characters: true },
        },
      },
    });

    if (!version || version.comicId !== comicId) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${comicId}"`,
      );
    }

    const mode = options?.mode === "full" ? "full" : "rules";
    const direction = normalizeStoryDirection(version.comic.direction);

    const ruleReport = runDeterministicStoryboardRules({
      direction,
      panels: version.panels.map((p) => ({
        panelNumber: p.panelNumber,
        narration: p.narration,
        dialogue: p.dialogue,
        sceneDescription: p.sceneDescription,
        actionDescription: p.actionDescription,
        expressionDescription: p.expressionDescription,
        cameraAngle: p.cameraAngle,
        background: p.background,
        imagePrompt: p.imagePrompt,
        characterCount: p.characters.length,
      })),
    });

    const mergedIssues: StoryboardLintIssue[] = [...ruleReport.issues];

    if (mode === "full" && version.panels.length > 0) {
      const compactPanels = version.panels.map((p) => ({
        panelNumber: p.panelNumber,
        slot: p.cameraAngle,
        narration: p.narration ?? "",
        dialogue: extractDialogueTexts(p.dialogue),
        scene: (p.sceneDescription ?? "").slice(0, 160),
      }));

      const llmJson = await this.callCompactJsonLlm(
        "lint",
        `Bạn là Biên tập viên Storyboard chuyên nghiệp cho truyện tranh ngắn 1080x1350 tại Việt Nam.
Nhiệm vụ: Kiểm tra mạch cảm xúc (Narrative Flow, Emotional Arc, Hook Slide 1, Dư âm Slide cuối) và trả về JSON thuần:
{"issues":[{"panelNumber":1,"code":"WEAK_HOOK|ABRUPT_TRANSITION|CLICHE_DIALOGUE|WEAK_ENDING","severity":"WARNING|INFO|ERROR","message":"...","fixSuggestion":"..."}]}
Chỉ báo tối đa 4 vấn đề quan trọng nhất. Nếu kịch bản đã tốt, trả {"issues":[]}.`,
        `Tiêu đề: ${version.comic.title}\nHướng kể chuyện: ${direction}\nDanh sách khung:\n${JSON.stringify(compactPanels)}`,
        comicId,
      );

      if (llmJson && Array.isArray(llmJson.issues)) {
        for (const raw of llmJson.issues.slice(0, 4)) {
          const panelNumber = Number(raw?.panelNumber ?? 0);
          const code = String(raw?.code ?? "NARRATIVE_NOTE").slice(0, 40);
          const severity =
            raw?.severity === "ERROR" || raw?.severity === "WARNING"
              ? raw.severity
              : "INFO";
          const message = String(raw?.message ?? "").trim();
          const fixSuggestion = String(raw?.fixSuggestion ?? "").trim();
          if (!message) continue;

          const duplicate = mergedIssues.some(
            (i) => i.panelNumber === panelNumber && i.code === code,
          );
          if (!duplicate) {
            mergedIssues.push({
              panelNumber,
              code,
              severity,
              message,
              fixSuggestion: fixSuggestion || "Tinh chỉnh lại lời dẫn/nhịp cảnh.",
              source: "LLM",
            });
          }
        }
      }
    }

    const finalReport = buildLintReportSummary(
      direction,
      version.panels.length,
      mode,
      mergedIssues,
    );

    const meta = (version.metadata as Record<string, unknown> | null) ?? {};
    const autoFixCount = Number(meta.autoFixCount ?? 0);

    await this.prisma.comicVersion.update({
      where: { id: version.id },
      data: {
        metadata: {
          ...meta,
          lintReport: finalReport,
          autoFixCount,
        } as any,
      },
    });

    return {
      ...finalReport,
      autoFixCount,
      remainingRounds: Math.max(0, MAX_AUTO_FIX_ROUNDS - autoFixCount),
    };
  }

  async autoFixVersion(
    comicId: string,
    versionId: string,
    options?: { scope?: "auto" | "text_only" | "full" },
  ) {
    const version = await this.prisma.comicVersion.findUnique({
      where: { id: versionId },
      include: {
        comic: true,
        panels: {
          orderBy: { panelNumber: "asc" },
          include: {
            characters: true,
            assets: { where: { type: "PANEL_IMAGE" } },
          },
        },
      },
    });

    if (!version || version.comicId !== comicId) {
      throw new NotFoundException(
        `ComicVersion "${versionId}" not found for Comic "${comicId}"`,
      );
    }

    const meta = (version.metadata as Record<string, unknown> | null) ?? {};
    const autoFixCount = Number(meta.autoFixCount ?? 0);
    if (autoFixCount >= MAX_AUTO_FIX_ROUNDS) {
      throw new BadRequestException({
        errorCode: "MAX_AUTO_FIX_ROUNDS_REACHED",
        retryable: false,
        message: `Phiên bản này đã đạt giới hạn tối đa ${MAX_AUTO_FIX_ROUNDS} vòng tự sửa bằng AI. Hãy chỉnh tay hoặc tạo phiên bản mới.`,
      });
    }

    const direction = normalizeStoryDirection(version.comic.direction);
    const dirDef = getStoryDirection(direction);
    const validSlots = dirDef.slotOptions.map((s) => s.value);

    const beforeReport =
      (meta.lintReport as StoryboardLintReport | undefined) ??
      runDeterministicStoryboardRules({
        direction,
        panels: version.panels.map((p) => ({
          panelNumber: p.panelNumber,
          narration: p.narration,
          dialogue: p.dialogue,
          sceneDescription: p.sceneDescription,
          cameraAngle: p.cameraAngle,
          imagePrompt: p.imagePrompt,
          characterCount: p.characters.length,
        })),
      });

    const hasGeneratedImages = version.panels.some((p) => p.assets.length > 0);
    const scopeUsed: "text_only" | "full" =
      options?.scope === "text_only" ||
      (options?.scope !== "full" && hasGeneratedImages)
        ? "text_only"
        : "full";

    const actionableIssues = beforeReport.issues.filter(
      (i) => i.severity === "ERROR" || i.severity === "WARNING",
    );
    const targetPanelNums = new Set(
      actionableIssues
        .map((i) => i.panelNumber)
        .filter((n) => n > 0),
    );

    const panelsToFix = version.panels.filter((p) =>
      targetPanelNums.has(p.panelNumber),
    );
    const fixedPanelNumbers: number[] = [];

    if (panelsToFix.length > 0) {
      // Attempt LLM repair first
      const llmRepair = await this.callCompactJsonLlm(
        "auto_fix",
        `Bạn là biên kịch sửa lỗi Storyboard truyện tranh 1080x1350.
Chế độ sửa: ${scopeUsed === "text_only" ? "CHỈ SỬA CHỮ (narration dưới 88 ký tự, giữ nguyên cảnh)" : "SỬA CHỮ + SLOT GÓC MÁY + MÔ TẢ CẢNH"}.
Slot hợp lệ: ${validSlots.join(", ")}.
Trả về JSON thuần: {"panels":[{"panelNumber":1,"narration":"...","cameraAngle":"...","sceneDescription":"..."}]}`,
        `Lỗi cần sửa:\n${JSON.stringify(actionableIssues)}\n\nCác khung cần sửa:\n${JSON.stringify(
          panelsToFix.map((p) => ({
            panelNumber: p.panelNumber,
            narration: p.narration ?? "",
            cameraAngle: p.cameraAngle ?? dirDef.defaultSlotValue,
            sceneDescription: p.sceneDescription ?? "",
          })),
        )}`,
        comicId,
      );

      const llmPatchMap = new Map<number, Record<string, any>>();
      if (llmRepair && Array.isArray(llmRepair.panels)) {
        for (const item of llmRepair.panels) {
          const num = Number(item?.panelNumber);
          if (Number.isInteger(num) && num > 0) {
            llmPatchMap.set(num, item);
          }
        }
      }

      for (const panel of panelsToFix) {
        const patch = llmPatchMap.get(panel.panelNumber);
        const updateData: Record<string, unknown> = {};

        const nextNarration =
          typeof patch?.narration === "string" && patch.narration.trim()
            ? trimSentenceClean(patch.narration.trim(), 92)
            : (panel.narration ?? "").length > 95
              ? trimSentenceClean(panel.narration ?? "", 88)
              : panel.narration;

        if (nextNarration !== panel.narration) {
          updateData.narration = nextNarration;
        }

        if (scopeUsed === "full") {
          const candidateSlot =
            typeof patch?.cameraAngle === "string" &&
            validSlots.includes(patch.cameraAngle.trim())
              ? patch.cameraAngle.trim()
              : !validSlots.includes(panel.cameraAngle ?? "")
                ? dirDef.defaultSlotValue
                : undefined;
          if (candidateSlot && candidateSlot !== panel.cameraAngle) {
            updateData.cameraAngle = candidateSlot;
          }

          if (
            typeof patch?.sceneDescription === "string" &&
            patch.sceneDescription.trim().length >= 20
          ) {
            updateData.sceneDescription = patch.sceneDescription.trim();
          } else if (
            (panel.sceneDescription ?? "").trim().length < 20 &&
            (panel.imagePrompt ?? "").trim().length < 20
          ) {
            updateData.sceneDescription = `Khung tranh minh họa cảm xúc cho lời dẫn: "${(nextNarration ?? version.comic.title).slice(0, 80)}"`;
          }
        }

        if (Object.keys(updateData).length > 0) {
          await this.prisma.panel.update({
            where: { id: panel.id },
            data: updateData as any,
          });
          fixedPanelNumbers.push(panel.panelNumber);
        }
      }
    }

    // Re-lint deterministically after repair
    const refreshedPanels = await this.prisma.panel.findMany({
      where: { comicVersionId: version.id },
      orderBy: { panelNumber: "asc" },
      include: { characters: true },
    });

    const afterReport = runDeterministicStoryboardRules({
      direction,
      panels: refreshedPanels.map((p) => ({
        panelNumber: p.panelNumber,
        narration: p.narration,
        dialogue: p.dialogue,
        sceneDescription: p.sceneDescription,
        cameraAngle: p.cameraAngle,
        imagePrompt: p.imagePrompt,
        characterCount: p.characters.length,
      })),
    });

    const nextAutoFixCount = autoFixCount + 1;
    await this.prisma.comicVersion.update({
      where: { id: version.id },
      data: {
        metadata: {
          ...meta,
          lintReport: afterReport,
          autoFixCount: nextAutoFixCount,
        } as any,
      },
    });

    return {
      previousScore: beforeReport.overallScore,
      newScore: afterReport.overallScore,
      passed: afterReport.passed,
      scopeUsed,
      autoFixCount: nextAutoFixCount,
      remainingRounds: Math.max(0, MAX_AUTO_FIX_ROUNDS - nextAutoFixCount),
      fixedPanelNumbers,
      lintReport: afterReport,
    };
  }
}
