"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  agentApi,
  type AgentPersonaDto,
  type AgentRunDto,
  type AgentScheduleDto,
  type AgentWorkspaceDto,
  type PickerStoryItem,
} from "@/features/agent/api/agent.api";
import { AgentCommandCenter } from "@/features/agent/components/AgentCommandCenter";
import { AgentStudioWorkspace } from "@/features/agent/components/AgentStudioWorkspace";
import { VisualScheduleDrawer } from "@/features/agent/components/VisualScheduleDrawer";
import { useToast } from "@/providers/ToastProvider";
import { request } from "@/shared/api/client";
import { EyebrowLabel } from "@/shared/ui/primitives";

interface AgentConsolePageProps {
  initialStoryId?: string;
  initialRunId?: string;
}

interface BrandKitOption {
  id: string;
  name: string;
  isDefault: boolean;
}

interface RoutingCredentialOption {
  id: string;
  label: string;
  category: "LLM" | "IMAGE";
  provider: string;
  model: string | null;
}

const SIDEBAR_STATUS_LABEL: Record<string, string> = {
  QUEUED: "Khởi động",
  RUNNING: "Đang làm",
  WAITING_ASYNC: "Đang vẽ",
  WAITING_APPROVAL: "Chờ duyệt",
  COMPLETED: "Hoàn thành",
  FAILED: "Gặp lỗi",
  CANCELLED: "Đã hủy",
};

function isActiveStatus(status: string): boolean {
  return (
    status === "QUEUED" || status === "RUNNING" || status === "WAITING_ASYNC"
  );
}

export default function AgentConsolePage({
  initialStoryId,
  initialRunId,
}: AgentConsolePageProps) {
  const toast = useToast();

  const [runs, setRuns] = useState<AgentRunDto[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    initialRunId ?? null,
  );
  const [workspace, setWorkspace] = useState<AgentWorkspaceDto | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [busy, setBusy] = useState(false);

  // Meta options
  const [personas, setPersonas] = useState<AgentPersonaDto[]>([]);
  const [brandKits, setBrandKits] = useState<BrandKitOption[]>([]);
  const [credentials, setCredentials] = useState<RoutingCredentialOption[]>([]);
  const [schedules, setSchedules] = useState<AgentScheduleDto[]>([]);
  const [initialStory, setInitialStory] = useState<PickerStoryItem | null>(
    null,
  );
  const [showScheduleDrawer, setShowScheduleDrawer] = useState(false);

  const loadRuns = useCallback(async () => {
    try {
      const res = await agentApi.listRuns();
      setRuns(res.items);
    } catch {
      // silent
    }
  }, []);

  const loadWorkspace = useCallback(async (runId: string) => {
    try {
      const data = await agentApi.getWorkspace(runId);
      setWorkspace(data);
    } catch {
      // silent
    }
  }, []);

  const loadSchedules = useCallback(async () => {
    try {
      const res = await agentApi.listSchedules();
      setSchedules(res.items ?? []);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    void loadRuns();
    void loadSchedules();
    Promise.all([
      agentApi.listPersonas().catch(() => ({ items: [] })),
      request<BrandKitOption[] | { items?: BrandKitOption[] }>(
        "/brand-kits",
      ).catch(() => []),
      request<{ credentials?: RoutingCredentialOption[] }>("/ai/routing").catch(
        () => ({ credentials: [] }),
      ),
    ]).then(([personaRes, kitsRes, routingRes]) => {
      setPersonas(personaRes.items ?? []);
      setBrandKits(
        Array.isArray(kitsRes)
          ? kitsRes
          : Array.isArray(kitsRes?.items)
            ? kitsRes.items
            : [],
      );
      setCredentials(routingRes.credentials ?? []);
    });
  }, [loadRuns, loadSchedules]);

  // If navigated from Inbox via /agent?storyId=..., resolve story title cleanly
  useEffect(() => {
    if (!initialStoryId) return;
    request<{ id: string; title: string; language?: string }>(
      `/stories/${encodeURIComponent(initialStoryId)}`,
    )
      .then((s) =>
        setInitialStory({
          id: s.id,
          title: s.title,
          language: s.language ?? "vi",
        }),
      )
      .catch(() =>
        setInitialStory({
          id: initialStoryId,
          title: "Truyện đã chọn từ Hộp duyệt",
          language: "vi",
        }),
      );
  }, [initialStoryId]);

  useEffect(() => {
    if (!selectedRunId) {
      setWorkspace(null);
      return;
    }
    void loadWorkspace(selectedRunId);
  }, [selectedRunId, loadWorkspace]);

  const hasActiveRun = useMemo(
    () =>
      runs.some((r) => isActiveStatus(r.status)) ||
      (workspace
        ? isActiveStatus(workspace.run.status) ||
          (workspace.run.status === "WAITING_APPROVAL" &&
            workspace.run.pendingCheckpoint === "ARTWORK_EXTENSION")
        : false),
    [runs, workspace],
  );

  useEffect(() => {
    if (!hasActiveRun) return;
    const timer = window.setInterval(() => {
      void loadRuns();
      if (selectedRunId) void loadWorkspace(selectedRunId);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [hasActiveRun, loadRuns, loadWorkspace, selectedRunId]);

  const handleLaunch = async (payload: {
    goalType: "FULL_PIPELINE" | "FROM_STORY" | "DISCOVERY_TRIAGE";
    storyId: string | null;
    personaId: string | null;
    brandKitId: string | null;
    autonomyMode: string;
    artworkStrategy: string;
    userInstruction: string;
    routingOverrides: Record<
      string,
      { credentialId?: string; provider?: string; model?: string }
    >;
  }) => {
    setBusy(true);
    try {
      const created = await agentApi.startRun(payload);
      toast.success("Pengu Agent đã nhận nhiệm vụ và bắt đầu làm việc.");
      setSelectedRunId(created.id);
      await loadRuns();
      await loadWorkspace(created.id);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể khởi chạy nhiệm vụ.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (message: string) => {
    if (!selectedRunId) return;
    setBusy(true);
    try {
      await agentApi.sendMessage(selectedRunId, message);
      toast.success("Đã gửi chỉ đạo chỉnh sửa cho Pengu Agent.");
      await loadRuns();
      await loadWorkspace(selectedRunId);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không gửi được chỉ đạo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (payload: {
    decision: "APPROVE" | "REJECT";
    note?: string;
    scheduledAt?: string;
    accountIds?: string[];
  }) => {
    if (!selectedRunId) return;
    setBusy(true);
    try {
      await agentApi.approveCheckpoint(selectedRunId, payload);
      toast.success(
        payload.decision === "APPROVE"
          ? "Đã duyệt! Pengu Agent đang tiếp tục bước kế tiếp."
          : "Đã dừng nhiệm vụ.",
      );
      await loadRuns();
      await loadWorkspace(selectedRunId);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể xử lý yêu cầu duyệt.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResume = async (
    routingOverrides?: Record<
      string,
      { credentialId?: string | null; provider?: string | null; model?: string | null }
    >,
  ) => {
    if (!selectedRunId) return;
    setBusy(true);
    try {
      await agentApi.resumeRun(selectedRunId, undefined, routingOverrides);
      toast.success(
        routingOverrides
          ? "Đã đổi API Provider và chạy tiếp đúng tại chặng bị dừng."
          : "Đang chạy tiếp nhiệm vụ.",
      );
      await loadRuns();
      await loadWorkspace(selectedRunId);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể chạy tiếp.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDispatchExtension = async () => {
    if (!selectedRunId) return;
    setBusy(true);
    try {
      const res = await agentApi.dispatchExtension(selectedRunId);
      if (res.dispatched) {
        toast.success(
          `Đã gửi lại gói ${res.panelCount} khung tranh sang Chrome Extension.`,
        );
      } else {
        toast.info("Tất cả khung tranh đã có ảnh hoặc chưa có khung cần vẽ.");
      }
      await loadWorkspace(selectedRunId);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không gửi được sang Extension.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!selectedRunId) return;
    setBusy(true);
    try {
      await agentApi.cancelRun(selectedRunId);
      toast.success("Đã dừng nhiệm vụ.");
      await loadRuns();
      await loadWorkspace(selectedRunId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không dừng được.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pb-14">
      <div
        className={`grid gap-6 ${
          sidebarOpen ? "lg:grid-cols-[260px_1fr]" : "grid-cols-1"
        }`}
      >
        {/* Collapsible Left History Rail */}
        {sidebarOpen && (
          <aside className="flex max-h-[780px] flex-col border border-hairline bg-surface">
            <div className="border-b border-hairline p-3">
              <button
                type="button"
                onClick={() => setSelectedRunId(null)}
                className="w-full border border-vermilion bg-vermilion px-3 py-2 font-mono text-xs font-semibold text-white transition hover:opacity-90"
              >
                + Nhiệm vụ mới
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
              <EyebrowLabel index="HISTORY">
                NHIỆM VỤ GẦN ĐÂY ({runs.length})
              </EyebrowLabel>
            </div>

            <div className="flex-1 divide-y divide-hairline overflow-y-auto">
              {runs.length === 0 ? (
                <p className="p-4 text-xs text-ink-secondary">
                  Chưa có nhiệm vụ nào.
                </p>
              ) : (
                runs.map((r) => {
                  const active = r.id === selectedRunId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRunId(r.id)}
                      className={`w-full border-l-2 px-3 py-2.5 text-left transition ${
                        active
                          ? "border-l-vermilion bg-surface-muted/60"
                          : "border-l-transparent hover:bg-surface-muted/30"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span
                          className={
                            r.status === "WAITING_APPROVAL"
                              ? "text-vermilion"
                              : r.status === "COMPLETED"
                                ? "text-[var(--status-ok)]"
                                : "text-ink-muted"
                          }
                        >
                          {SIDEBAR_STATUS_LABEL[r.status] ?? r.status}
                        </span>
                        <span className="text-ink-muted">
                          {new Date(r.createdAt).toLocaleDateString("vi-VN", {
                            day: "2-digit",
                            month: "2-digit",
                          })}
                        </span>
                      </div>
                      <div className="mt-1 line-clamp-2 text-xs font-medium text-ink">
                        {r.finalSummary ||
                          r.userInstruction?.replace(/^\[Persona:[^\]]+\]\s*/, "") ||
                          `Nhiệm vụ ${r.goalType}`}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="border-t border-hairline p-3">
              <button
                type="button"
                onClick={() => setShowScheduleDrawer(true)}
                className="flex w-full items-center justify-between border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink transition hover:border-line-strong"
              >
                <span>Lịch hàng ngày</span>
                <span className="text-vermilion">
                  {schedules.filter((s) => s.isEnabled).length} bật
                </span>
              </button>
            </div>
          </aside>
        )}

        {/* Main Content Area: Command Center OR 2-Column Split Studio */}
        <main className="min-w-0">
          {!selectedRunId || !workspace ? (
            <AgentCommandCenter
              personas={personas}
              brandKits={brandKits}
              credentials={credentials}
              initialStory={initialStory}
              submitting={busy}
              onLaunch={handleLaunch}
              onOpenSchedules={() => setShowScheduleDrawer(true)}
            />
          ) : (
            <AgentStudioWorkspace
              workspace={workspace}
              credentials={credentials}
              sidebarOpen={sidebarOpen}
              onToggleSidebar={() => setSidebarOpen((v) => !v)}
              onNewTask={() => setSelectedRunId(null)}
              onRefresh={() => loadWorkspace(workspace.run.id)}
              onSendMessage={handleSendMessage}
              onApprove={handleApprove}
              onResume={handleResume}
              onDispatchExtension={handleDispatchExtension}
              onCancel={handleCancel}
              busy={busy}
            />
          )}
        </main>
      </div>

      <VisualScheduleDrawer
        open={showScheduleDrawer}
        schedules={schedules}
        onClose={() => setShowScheduleDrawer(false)}
        onRefresh={loadSchedules}
        onTriggeredRun={(runId) => {
          setSelectedRunId(runId);
          void loadRuns();
          void loadWorkspace(runId);
        }}
      />
    </div>
  );
}
