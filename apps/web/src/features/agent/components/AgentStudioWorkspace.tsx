"use client";

import { useEffect, useState } from "react";
import type { AgentWorkspaceDto } from "@/features/agent/api/agent.api";
import { AgentArtifactCanvas } from "@/features/agent/components/AgentArtifactCanvas";
import { AgentDebugDrawer } from "@/features/agent/components/AgentDebugDrawer";
import { StudioButton } from "@/shared/ui/primitives";

interface RoutingCredentialOption {
  id: string;
  label: string;
  category: "LLM" | "IMAGE";
  provider: string;
  model: string | null;
}

interface AgentStudioWorkspaceProps {
  workspace: AgentWorkspaceDto;
  credentials?: RoutingCredentialOption[];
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
  onResume: (
    routingOverrides?: Record<
      string,
      { credentialId?: string | null; provider?: string | null; model?: string | null }
    >,
  ) => Promise<void>;
  onDispatchExtension: () => Promise<void>;
  onCancel: () => Promise<void>;
  busy: boolean;
}

const STAGE_DISPLAY_NAMES: Record<string, string> = {
  "01_RESOLVE_SOURCE": "Tìm nguồn truyện",
  "02_PREPARE_STORY": "Chuyển thể bản thảo",
  "03_WRITE_STORYBOARD": "Viết Storyboard",
  "04_LINT_AND_AUTOFIX": "Kiểm định kịch bản",
  "05_DISPATCH_ARTWORK": "Vẽ minh họa",
  "06_RENDER_SLIDES": "Chế bản slide",
  "07_WRITE_CAPTIONS": "Soạn lời dẫn",
  "08_PUBLISH_AND_FINISH": "Xuất bản & hoàn tất",
  REVISION: "Tinh chỉnh theo chỉ đạo",
};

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
  credentials = [],
  sidebarOpen,
  onToggleSidebar,
  onNewTask,
  onRefresh,
  onSendMessage,
  onApprove,
  onResume,
  onDispatchExtension,
  onCancel,
  busy,
}: AgentStudioWorkspaceProps) {
  const { run, progressStages, story, comic } = workspace;
  const [chatInput, setChatInput] = useState("");
  const [showDebug, setShowDebug] = useState(false);
  const [failoverTarget, setFailoverTarget] = useState<string>("sys:gemini");
  const [elapsedSec, setElapsedSec] = useState(0);

  const isRunning =
    run.status === "QUEUED" ||
    run.status === "RUNNING" ||
    run.status === "WAITING_ASYNC";

  useEffect(() => {
    if (!isRunning) {
      setElapsedSec(0);
      return;
    }
    const baseMs = workspace.activeTask?.startedAt
      ? new Date(workspace.activeTask.startedAt).getTime()
      : new Date(run.updatedAt).getTime();
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - baseMs) / 1000)));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, workspace.activeTask?.startedAt, run.updatedAt]);

  const panelsReadyCount = workspace.panels.filter((p) =>
    Boolean(p.panelImageAssetId),
  ).length;
  const panelsTotalCount = workspace.panels.length;

  const llmCredentials = credentials.filter((c) => c.category === "LLM");

  const handleFailoverResume = async () => {
    const override = failoverTarget.startsWith("cred:")
      ? { credentialId: failoverTarget.slice(5) }
      : { provider: failoverTarget.slice(4) };
    await onResume({
      AGENT_PLANNER: override,
      STORY_ADAPT: override,
      STORYBOARD_WRITE: override,
      STORY_LOCALIZE: override,
      CAPTION_WRITE: override,
    });
  };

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

            {/* Live Active Step Card with Real-Time Elapsed Timer */}
            {isRunning && (
              <div className="border border-vermilion/60 bg-vermilion/5 px-3 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-vermilion">
                  <span>
                    ĐANG THỰC THI
                    {workspace.activeTask?.stage
                      ? ` · ${STAGE_DISPLAY_NAMES[workspace.activeTask.stage] ?? workspace.activeTask.stage}`
                      : ""}
                  </span>
                  <span>{elapsedSec}s</span>
                </div>
                <p className="mt-1 text-ink">
                  {workspace.activeTask?.label ??
                    "Pengu Agent đang xử lý bước tiếp theo..."}
                </p>
              </div>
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
                {run.pendingCheckpoint === "ARTWORK_EXTENSION" && (
                  <div className="mt-2.5 space-y-2 border border-hairline bg-canvas p-2.5 font-mono text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        Tiến độ ảnh:{" "}
                        <strong>
                          {panelsReadyCount}/{panelsTotalCount}
                        </strong>{" "}
                        khung (tự cập nhật mỗi 3s)
                      </span>
                      <span
                        className={
                          workspace.extensionPresence?.online
                            ? "text-[var(--status-ok)]"
                            : "text-[var(--status-warn)]"
                        }
                      >
                        Extension:{" "}
                        {workspace.extensionPresence?.online
                          ? "ONLINE"
                          : "OFFLINE"}
                      </span>
                    </div>
                    {panelsReadyCount < panelsTotalCount && (
                      <StudioButton
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => void onDispatchExtension()}
                      >
                        Gửi vẽ nốt {panelsTotalCount - panelsReadyCount} khung
                        thiếu sang Extension
                      </StudioButton>
                    )}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <StudioButton
                    variant={
                      run.pendingCheckpoint === "ARTWORK_EXTENSION" &&
                      panelsReadyCount < panelsTotalCount
                        ? "secondary"
                        : "primary"
                    }
                    size="sm"
                    disabled={
                      busy ||
                      (run.pendingCheckpoint === "ARTWORK_EXTENSION" &&
                        panelsTotalCount > 0 &&
                        panelsReadyCount < panelsTotalCount)
                    }
                    onClick={() => void onApprove({ decision: "APPROVE" })}
                  >
                    {run.pendingCheckpoint === "ARTWORK_EXTENSION" &&
                    panelsReadyCount < panelsTotalCount
                      ? `Đang chờ đủ ảnh (${panelsReadyCount}/${panelsTotalCount})`
                      : checkpointMeta.approveBtn}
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
              <div className="space-y-2.5 border border-[var(--status-warn)] bg-[var(--status-warn)]/5 p-3 text-xs text-ink">
                <div>
                  <strong className="font-mono uppercase text-[var(--status-warn)]">
                    Gặp sự cố
                    {workspace.failedAtStage
                      ? ` (${STAGE_DISPLAY_NAMES[workspace.failedAtStage] ?? workspace.failedAtStage})`
                      : ""}
                    :
                  </strong>{" "}
                  {run.errorMessage}
                </div>
                {run.status === "FAILED" && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-2">
                    <select
                      value={failoverTarget}
                      onChange={(e) => setFailoverTarget(e.target.value)}
                      className="sc-input py-1 text-xs"
                    >
                      <option value="sys:gemini">Google Gemini (Hệ thống)</option>
                      <option value="sys:openai">OpenAI / FIT-AI (Hệ thống)</option>
                      {llmCredentials.map((c) => (
                        <option key={c.id} value={`cred:${c.id}`}>
                          {c.label} ({c.provider})
                        </option>
                      ))}
                    </select>
                    <StudioButton
                      variant="primary"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleFailoverResume()}
                    >
                      Đổi API &amp; Chạy tiếp chặng này
                    </StudioButton>
                  </div>
                )}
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
