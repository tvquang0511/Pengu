"use client";

import { useState } from "react";
import type { AgentWorkspaceDto } from "@/features/agent/api/agent.api";
import { AgentArtifactCanvas } from "@/features/agent/components/AgentArtifactCanvas";
import { AgentDebugDrawer } from "@/features/agent/components/AgentDebugDrawer";
import { StudioButton } from "@/shared/ui/primitives";

interface AgentStudioWorkspaceProps {
  workspace: AgentWorkspaceDto;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onNewTask: () => void;
  onRefresh: () => Promise<void>;
  onSendMessage: (message: string) => Promise<void>;
  onApprove: (payload: {
    decision: "APPROVE" | "REJECT";
    note?: string;
    scheduledAt?: string;
    accountIds?: string[];
  }) => Promise<void>;
  onResume: () => Promise<void>;
  onCancel: () => Promise<void>;
  busy: boolean;
}

const FRIENDLY_STATUS: Record<string, string> = {
  QUEUED: "Đang khởi động...",
  RUNNING: "Agent đang làm việc",
  WAITING_ASYNC: "Đang chờ vẽ tranh...",
  WAITING_APPROVAL: "Chờ bạn duyệt",
  COMPLETED: "Đã hoàn thành",
  FAILED: "Tạm dừng do lỗi",
  CANCELLED: "Đã hủy",
};

const CHECKPOINT_TITLES: Record<string, { title: string; approveBtn: string }> =
  {
    STORYBOARD: {
      title: "Cần bạn duyệt Kịch bản Storyboard",
      approveBtn: "Duyệt kịch bản & Bắt đầu vẽ",
    },
    ARTWORK_EXTENSION: {
      title: "Chờ đẩy ảnh từ Gemini Web / Upload",
      approveBtn: "Đã có đủ ảnh · Tiếp tục dàn slide",
    },
    PUBLISH: {
      title: "Cần bạn xác nhận trước khi đăng MXH",
      approveBtn: "Duyệt & Lên lịch đăng",
    },
  };

export function AgentStudioWorkspace({
  workspace,
  sidebarOpen,
  onToggleSidebar,
  onNewTask,
  onRefresh,
  onSendMessage,
  onApprove,
  onResume,
  onCancel,
  busy,
}: AgentStudioWorkspaceProps) {
  const { run, progressStages, story, comic } = workspace;
  const [chatInput, setChatInput] = useState("");
  const [showDebug, setShowDebug] = useState(false);

  const isRunning =
    run.status === "QUEUED" ||
    run.status === "RUNNING" ||
    run.status === "WAITING_ASYNC";

  const checkpointMeta =
    CHECKPOINT_TITLES[run.pendingCheckpoint ?? "PUBLISH"] ??
    CHECKPOINT_TITLES.PUBLISH;

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || busy) return;
    setChatInput("");
    await onSendMessage(trimmed);
  };

  return (
    <div className="space-y-4">
      {/* Compact Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="border border-hairline px-2.5 py-1.5 font-mono text-xs text-ink-secondary hover:border-line-strong hover:text-ink"
          >
            {sidebarOpen ? "Ẩn lịch sử" : "Lịch sử"}
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-bold tracking-[-0.03em] text-ink">
                {comic?.title ?? story?.title ?? "Nhiệm vụ Pengu Agent"}
              </h1>
              <span
                className={`border px-2 py-0.5 font-mono text-[11px] ${
                  run.status === "COMPLETED"
                    ? "border-[var(--status-ok)] text-[var(--status-ok)]"
                    : run.status === "WAITING_APPROVAL"
                      ? "border-vermilion text-vermilion"
                      : run.status === "FAILED"
                        ? "border-[var(--status-warn)] text-[var(--status-warn)]"
                        : "border-hairline text-ink-secondary"
                }`}
              >
                {FRIENDLY_STATUS[run.status] ?? run.status}
              </span>
            </div>
            <p className="font-mono text-[11px] text-ink-muted">
              Đã dùng {run.creditsUsed} Pengu Credits ·{" "}
              {isRunning ? "Tự động cập nhật mỗi 3 giây" : "Sẵn sàng nhận chỉ đạo"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDebug(true)}
            className="border border-hairline px-2.5 py-1.5 font-mono text-xs text-ink-secondary hover:border-line-strong hover:text-ink"
          >
            Nhật ký Kỹ thuật
          </button>
          {isRunning && (
            <StudioButton
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void onCancel()}
            >
              Dừng lại
            </StudioButton>
          )}
          {run.status === "FAILED" && (
            <StudioButton
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void onResume()}
            >
              Thử chạy tiếp
            </StudioButton>
          )}
          <StudioButton variant="primary" size="sm" onClick={onNewTask}>
            + Nhiệm vụ mới
          </StudioButton>
        </div>
      </div>

      {/* 6-Stage Human Progress Bar */}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {progressStages.map((stage) => (
          <div
            key={stage.key}
            className={`border px-2.5 py-2 font-mono text-[11px] ${
              stage.status === "done"
                ? "border-[var(--status-ok)]/50 bg-[var(--status-ok)]/5 text-ink"
                : stage.status === "active"
                  ? "border-vermilion bg-vermilion/5 font-semibold text-vermilion"
                  : "border-hairline text-ink-muted"
            }`}
          >
            <span className="mr-1.5 opacity-70">{stage.num}</span>
            <span>{stage.label}</span>
          </div>
        ))}
      </div>

      {/* 2-Column Split Studio */}
      <div className="grid gap-5 lg:grid-cols-[420px_1fr]">
        {/* Left: Conversational Feed & Steering */}
        <section className="flex h-[680px] flex-col border border-hairline bg-surface">
          <div className="border-b border-hairline px-4 py-3 font-mono text-xs uppercase text-ink-secondary">
            Hội thoại &amp; Tiến độ làm việc
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {/* Initial user instruction bubble */}
            {run.userInstruction && (
              <div className="ml-6 border border-line-strong bg-canvas p-3 text-sm text-ink">
                <span className="block font-mono text-[10px] uppercase text-ink-muted">
                  Yêu cầu ban đầu của bạn
                </span>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                  {run.userInstruction}
                </p>
              </div>
            )}

            {/* Humanized Steps & Chat Messages */}
            {run.steps.length === 0 ? (
              <p className="text-sm text-ink-secondary">
                Pengu Agent đang tiếp nhận nhiệm vụ và bắt đầu bước đầu tiên...
              </p>
            ) : (
              run.steps.map((step) => {
                const pres = step.presentation;
                const isUser = pres?.isUserMessage || step.toolName === "user_message";

                if (isUser) {
                  return (
                    <div
                      key={step.id}
                      className="ml-6 border border-vermilion/50 bg-vermilion/5 p-3 text-sm text-ink"
                    >
                      <span className="block font-mono text-[10px] uppercase text-vermilion">
                        Chỉ đạo của bạn
                      </span>
                      <p className="mt-1 whitespace-pre-wrap">
                        {pres?.friendlySummary ?? step.thought}
                      </p>
                    </div>
                  );
                }

                return (
                  <div
                    key={step.id}
                    className="border-l-2 border-hairline pl-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="font-medium text-ink">
                        {pres?.friendlyLabel ?? step.toolName}
                      </strong>
                      {pres && pres.creditsUsed > 0 && (
                        <span className="font-mono text-[10px] text-ink-muted">
                          -{pres.creditsUsed} Cr
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 leading-relaxed text-ink-secondary">
                      {pres?.friendlySummary ?? step.thought}
                    </p>
                  </div>
                );
              })
            )}

            {/* Inline Checkpoint Action Card */}
            {run.status === "WAITING_APPROVAL" && (
              <div className="border-2 border-vermilion bg-vermilion/5 p-4">
                <strong className="block text-sm text-ink">
                  {checkpointMeta.title}
                </strong>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {run.checkpointSummary ??
                    "Bạn hãy xem trước sản phẩm ở cột bên phải. Nếu đã ưng ý, bấm Duyệt để Agent làm tiếp; hoặc nhắn yêu cầu sửa ở ô bên dưới."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <StudioButton
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void onApprove({ decision: "APPROVE" })}
                  >
                    {checkpointMeta.approveBtn}
                  </StudioButton>
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void onApprove({ decision: "REJECT" })}
                  >
                    Dừng nhiệm vụ
                  </StudioButton>
                </div>
              </div>
            )}

            {run.finalSummary && run.status === "COMPLETED" && (
              <div className="border border-[var(--status-ok)]/50 bg-[var(--status-ok)]/5 p-3.5 text-sm text-ink">
                <span className="block font-mono text-[10px] uppercase text-[var(--status-ok)]">
                  BÁO CÁO HOÀN TẤT
                </span>
                <p className="mt-1 leading-relaxed">{run.finalSummary}</p>
              </div>
            )}

            {run.errorMessage && (
              <div className="border border-[var(--status-warn)] bg-[var(--status-warn)]/5 p-3 text-xs text-ink">
                <strong className="font-mono uppercase text-[var(--status-warn)]">
                  Gặp sự cố:
                </strong>{" "}
                {run.errorMessage}
              </div>
            )}
          </div>

          {/* Conversational Steering Input */}
          <form
            onSubmit={handleChatSubmit}
            className="border-t border-hairline bg-canvas p-3"
          >
            <div className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                disabled={busy || isRunning}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  isRunning
                    ? "Đang xử lý... bạn có thể nhắn sửa khi Agent hoàn tất hoặc dừng duyệt"
                    : "Nhắn Agent sửa (VD: Đổi kết khung 8 ấm hơn, vẽ lại khung 4...)"
                }
                className="sc-input flex-1 text-xs"
              />
              <StudioButton
                type="submit"
                variant="primary"
                size="sm"
                disabled={busy || isRunning || !chatInput.trim()}
              >
                Gửi
              </StudioButton>
            </div>
          </form>
        </section>

        {/* Right: Live Visual Artifact Canvas */}
        <AgentArtifactCanvas
          workspace={workspace}
          onRefresh={onRefresh}
          onSendQuickCommand={onSendMessage}
          onApprovePublish={(opts) =>
            onApprove({
              decision: "APPROVE",
              scheduledAt: opts.scheduledAt,
              accountIds: opts.accountIds,
            })
          }
          busy={busy || isRunning}
        />
      </div>

      <AgentDebugDrawer
        open={showDebug}
        run={run}
        onClose={() => setShowDebug(false)}
      />
    </div>
  );
}
