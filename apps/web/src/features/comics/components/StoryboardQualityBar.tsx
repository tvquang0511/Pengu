"use client";

import { useState } from "react";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

export interface StoryboardLintIssueDto {
  panelNumber: number;
  code: string;
  severity: "INFO" | "WARNING" | "ERROR";
  message: string;
  fixSuggestion: string;
  source: "RULE" | "LLM";
}

export interface StoryboardLintReportDto {
  overallScore: number;
  passed: boolean;
  mode: "rules" | "full";
  direction: string;
  totalPanels: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  issues: StoryboardLintIssueDto[];
  lintedAt: string;
  autoFixCount?: number;
  remainingRounds?: number;
}

interface StoryboardQualityBarProps {
  comicId: string;
  versionId: string;
  initialReport?: StoryboardLintReportDto | null;
  initialAutoFixCount?: number;
  hasGeneratedImages: boolean;
  onAutoFixed: () => void | Promise<void>;
}

export function StoryboardQualityBar({
  comicId,
  versionId,
  initialReport,
  initialAutoFixCount = 0,
  hasGeneratedImages,
  onAutoFixed,
}: StoryboardQualityBarProps) {
  const toast = useToast();
  const [report, setReport] = useState<StoryboardLintReportDto | null>(
    initialReport ?? null,
  );
  const [autoFixCount, setAutoFixCount] = useState<number>(initialAutoFixCount);
  const [linting, setLinting] = useState<"rules" | "full" | null>(null);
  const [fixing, setFixing] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const handleLint = async (mode: "rules" | "full") => {
    setLinting(mode);
    try {
      const res = await apiClient.lintStoryboardVersion(comicId, versionId, {
        mode,
      });
      setReport(res);
      setAutoFixCount(res.autoFixCount ?? autoFixCount);
      setExpanded(true);
      if (res.passed) {
        toast.success(
          `Quality Gate ĐẠT (${res.overallScore}/100)`,
          `${res.warningCount} cảnh báo · ${res.infoCount} gợi ý`,
        );
      } else {
        toast.warning(
          `Quality Gate CẦN SỬA (${res.overallScore}/100)`,
          `${res.errorCount} lỗi nghiêm trọng · ${res.warningCount} cảnh báo`,
        );
      }
    } catch (err) {
      toast.fromError(err, "Kiểm định Storyboard thất bại");
    } finally {
      setLinting(null);
    }
  };

  const handleAutoFix = async () => {
    setFixing(true);
    try {
      const res = await apiClient.autoFixStoryboardVersion(comicId, versionId, {
        scope: hasGeneratedImages ? "text_only" : "auto",
      });
      setReport(res.lintReport);
      setAutoFixCount(res.autoFixCount);
      toast.success(
        `Đã tự sửa ${res.fixedPanelNumbers.length} khung (${res.previousScore} → ${res.newScore}/100)`,
        res.scopeUsed === "text_only"
          ? "Chế độ an toàn: chỉ sửa chữ để giữ nguyên tranh đã vẽ."
          : `Còn ${res.remainingRounds}/2 lượt tự sửa AI.`,
      );
      await onAutoFixed();
    } catch (err) {
      toast.fromError(err, "Tự sửa lỗi Storyboard thất bại");
    } finally {
      setFixing(false);
    }
  };

  const remainingRounds = Math.max(0, 2 - autoFixCount);
  const hasActionable = Boolean(
    report && report.issues.some((i) => i.severity === "ERROR" || i.severity === "WARNING"),
  );

  return (
    <section className="border border-hairline bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <EyebrowLabel index="QUALITY GATE">
            STORYBOARD LINTER (KIỂM ĐỊNH TRƯỚC KHI VẼ)
          </EyebrowLabel>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            {report ? (
              <>
                <strong
                  className={`font-mono text-lg font-bold tabular-nums ${
                    report.passed
                      ? "text-[var(--status-ok)]"
                      : "text-[var(--status-danger)]"
                  }`}
                >
                  {report.overallScore}/100 ·{" "}
                  {report.passed ? "ĐẠT CHUẨN" : "CẦN CHỈNH SỬA"}
                </strong>
                <span className="font-mono text-xs text-ink-secondary">
                  {report.errorCount} ERROR · {report.warningCount} WARNING ·{" "}
                  {report.infoCount} INFO
                </span>
                <span className="font-mono text-xs text-ink-muted">
                  Auto-Fix: {autoFixCount}/2
                </span>
              </>
            ) : (
              <p className="text-xs text-ink-secondary">
                Kiểm tra độ dài chữ (chuẩn 1080×1350), góc máy theo Direction, và
                mạch cảm xúc trước khi vẽ tranh.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StudioButton
            size="sm"
            variant="secondary"
            disabled={linting !== null || fixing}
            onClick={() => void handleLint("rules")}
          >
            {linting === "rules" ? "Đang kiểm..." : "Kiểm định nhanh (0ms)"}
          </StudioButton>
          <StudioButton
            size="sm"
            variant="secondary"
            disabled={linting !== null || fixing}
            onClick={() => void handleLint("full")}
          >
            {linting === "full" ? "Đang phân tích AI..." : "Kiểm định sâu AI"}
          </StudioButton>
          {hasActionable && remainingRounds > 0 && (
            <StudioButton
              size="sm"
              disabled={fixing || linting !== null}
              onClick={() => void handleAutoFix()}
            >
              {fixing
                ? "Đang tự sửa..."
                : hasGeneratedImages
                  ? "Tự sửa chữ AI"
                  : "Tự sửa lỗi AI"}
            </StudioButton>
          )}
          {report && report.issues.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex h-8 items-center border border-hairline px-2.5 font-mono text-[11px] text-ink-secondary hover:text-ink"
            >
              {expanded ? "Thu gọn" : `Xem ${report.issues.length} mục`}
            </button>
          )}
        </div>
      </div>

      {report && expanded && report.issues.length > 0 && (
        <ul className="mt-3 divide-y divide-hairline border border-hairline bg-canvas/50">
          {report.issues.map((issue, idx) => {
            const sevCls =
              issue.severity === "ERROR"
                ? "border-[var(--status-danger)]/50 bg-[var(--status-danger)]/10 text-[var(--status-danger)]"
                : issue.severity === "WARNING"
                  ? "border-[var(--status-warn)]/50 bg-[var(--status-warn)]/10 text-[var(--status-warn)]"
                  : "border-hairline bg-surface text-ink-secondary";
            return (
              <li
                key={`${issue.panelNumber}-${issue.code}-${idx}`}
                className="flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                    <span className={`border px-1.5 py-0.5 font-semibold ${sevCls}`}>
                      {issue.severity}
                    </span>
                    <span className="font-semibold text-ink">
                      {issue.panelNumber > 0
                        ? `Khung #${issue.panelNumber}`
                        : "Toàn bộ"}
                    </span>
                    <span className="text-ink-muted">{issue.code}</span>
                    <span className="text-ink-muted">[{issue.source}]</span>
                  </div>
                  <p className="text-ink">{issue.message}</p>
                  <p className="text-[11px] text-ink-secondary">
                    Gợi ý: {issue.fixSuggestion}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
