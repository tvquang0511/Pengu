"use client";

import { useState } from "react";
import type { AgentRunDto, AgentStepDto } from "@/features/agent/api/agent.api";
import { EyebrowLabel } from "@/shared/ui/primitives";

interface AgentDebugDrawerProps {
  open: boolean;
  run: AgentRunDto & { creditsUsed: number; steps: AgentStepDto[] };
  onClose: () => void;
}

export function AgentDebugDrawer({
  open,
  run,
  onClose,
}: AgentDebugDrawerProps) {
  const [expanded, setExpanded] = useState<number | null>(null);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-line-strong bg-canvas p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-hairline pb-4">
          <div>
            <EyebrowLabel index="DEBUG LOG">NHẬT KÝ KỸ THUẬT (ADMIN)</EyebrowLabel>
            <h3 className="mt-1 font-mono text-sm font-semibold text-ink">
              Run ID: {run.id}
            </h3>
            <p className="mt-0.5 font-mono text-xs text-ink-secondary">
              {run.stepCount}/{run.maxSteps} bước ·{" "}
              {run.totalTokens.toLocaleString("vi-VN")} tokens · $
              {run.estimatedUsd.toFixed(5)} (~{run.creditsUsed} Credits)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-hairline px-2.5 py-1 font-mono text-xs text-ink-secondary hover:text-ink"
          >
            Đóng
          </button>
        </div>

        <div className="mt-4 flex-1 divide-y divide-hairline overflow-y-auto border border-hairline">
          {run.steps.length === 0 ? (
            <p className="p-4 font-mono text-xs text-ink-secondary">
              Chưa có bước thực thi nào.
            </p>
          ) : (
            run.steps.map((step) => {
              const isOpen = expanded === step.stepNumber;
              return (
                <div key={step.id}>
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded(isOpen ? null : step.stepNumber)
                    }
                    className="grid w-full grid-cols-[36px_1fr_auto] items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-muted/40"
                  >
                    <span className="font-mono text-xs text-ink-muted">
                      {String(step.stepNumber).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="font-mono text-xs font-semibold text-ink">
                          {step.toolName}
                        </code>
                        {step.model && (
                          <span className="border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                            {step.provider}/{step.model}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-ink-secondary">
                        {step.thought || "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="text-ink-muted">
                        {step.durationMs}ms
                      </span>
                      <span
                        className={
                          step.status === "OK"
                            ? "text-[var(--status-ok)]"
                            : step.status === "YIELD"
                              ? "text-vermilion"
                              : "text-[var(--status-warn)]"
                        }
                      >
                        {step.status}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="space-y-3 border-t border-hairline bg-surface-muted/30 p-3 font-mono text-[11px]">
                      <div>
                        <span className="text-ink-muted">INPUT:</span>
                        <pre className="mt-1 max-h-44 overflow-auto border border-hairline bg-canvas p-2 text-ink">
                          {JSON.stringify(step.toolInput, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <span className="text-ink-muted">OUTPUT:</span>
                        <pre className="mt-1 max-h-52 overflow-auto border border-hairline bg-canvas p-2 text-ink">
                          {JSON.stringify(step.toolOutput, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
