"use client";

import { useCallback, useEffect, useState } from "react";
import { request } from "@/shared/api/client";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface RoutingCredentialItem {
  id: string;
  label: string;
  category: "LLM" | "IMAGE";
  provider: string;
  model: string | null;
  isDefault: boolean;
}

interface TaskRoutingRow {
  taskKey: string;
  category: "LLM" | "IMAGE";
  label: string;
  description: string;
  recommendedHint: string;
  savedRoute: {
    id: string;
    credentialId: string | null;
    provider: string | null;
    modelOverride: string | null;
    isEnabled: boolean;
  } | null;
  effective: {
    tier: string;
    provider: string;
    credentialId: string | null;
    credentialLabel: string | null;
    model: string | null;
  };
}

interface RoutingOverviewResponse {
  ownerId: string;
  nonStrictFallback: boolean;
  tasks: TaskRoutingRow[];
  credentials: RoutingCredentialItem[];
}

interface DraftRouteValue {
  target: string; // "AUTO" | "cred:<uuid>" | "sys:<provider>"
  modelOverride: string;
}

const SYSTEM_LLM_PROVIDERS = [
  { value: "sys:openai", label: "Hệ thống · OpenAI / FIT-AI (.env)" },
  { value: "sys:gemini", label: "Hệ thống · Google Gemini (.env)" },
];

const SYSTEM_IMAGE_PROVIDERS = [
  { value: "sys:cloudflare", label: "Hệ thống · Cloudflare Flux" },
  { value: "sys:huggingface", label: "Hệ thống · HuggingFace Flux" },
  { value: "sys:together", label: "Hệ thống · Together Flux" },
  { value: "sys:pollinations", label: "Hệ thống · Pollinations" },
  { value: "sys:gemini", label: "Hệ thống · Gemini Image" },
];

export function AiTaskRoutingPanel() {
  const toast = useToast();
  const [overview, setOverview] = useState<RoutingOverviewResponse | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftRouteValue>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const hydrateDrafts = (data: RoutingOverviewResponse) => {
    const next: Record<string, DraftRouteValue> = {};
    for (const row of data.tasks) {
      let target = "AUTO";
      if (row.savedRoute?.credentialId) {
        target = `cred:${row.savedRoute.credentialId}`;
      } else if (row.savedRoute?.provider) {
        target = `sys:${row.savedRoute.provider}`;
      }
      next[row.taskKey] = {
        target,
        modelOverride: row.savedRoute?.modelOverride ?? "",
      };
    }
    setDrafts(next);
  };

  const loadRouting = useCallback(async () => {
    setLoading(true);
    try {
      const data = await request<RoutingOverviewResponse>("/ai/routing");
      setOverview(data);
      hydrateDrafts(data);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không tải được bảng phân công API theo công đoạn.",
      );
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadRouting();
  }, [loadRouting]);

  const handleSaveAll = async () => {
    if (!overview) return;
    setSaving(true);
    try {
      const routes = overview.tasks.map((row) => {
        const draft = drafts[row.taskKey] ?? {
          target: "AUTO",
          modelOverride: "",
        };
        let credentialId: string | null = null;
        let provider: string | null = null;

        if (draft.target.startsWith("cred:")) {
          credentialId = draft.target.slice(5);
        } else if (draft.target.startsWith("sys:")) {
          provider = draft.target.slice(4);
        }

        return {
          taskKey: row.taskKey,
          credentialId,
          provider,
          modelOverride: draft.modelOverride.trim() || null,
          isEnabled: true,
        };
      });

      const updated = await request<RoutingOverviewResponse>("/ai/routing", {
        method: "PUT",
        body: JSON.stringify({ routes }),
      });
      setOverview(updated);
      hydrateDrafts(updated);
      toast.success("Đã lưu bảng phân công API mặc định theo công đoạn.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Lưu phân công API thất bại.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetRow = async (taskKey: string) => {
    try {
      const updated = await request<RoutingOverviewResponse>(
        `/ai/routing/${encodeURIComponent(taskKey)}`,
        { method: "DELETE" },
      );
      setOverview(updated);
      hydrateDrafts(updated);
      toast.success(`Đã đặt lại ${taskKey} về mặc định chung.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể đặt lại công đoạn này.",
      );
    }
  };

  return (
    <section className="sc-panel p-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-4">
        <div>
          <EyebrowLabel index="TASK ROUTING">
            PHÂN CÔNG API MẶC ĐỊNH THEO CÔNG ĐOẠN (NON-STRICT)
          </EyebrowLabel>
          <h2 className="mt-1 text-[22px] font-bold tracking-[-0.045em] text-ink">
            Chọn API &amp; Model mặc định cho từng hoạt động
          </h2>
          <p className="mt-1 max-w-3xl text-xs text-ink-secondary">
            Áp dụng chung cho cả thao tác thủ công lẫn Pengu Agent. Cơ chế mềm
            (non-strict): bạn vẫn có thể ghi đè riêng trong từng phiên chạy Agent,
            và hệ thống tự động fallback sang key dự phòng nếu API mặc định gặp lỗi
            hoặc chạm hạn mức.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StudioButton
            variant="secondary"
            size="sm"
            disabled={loading || saving}
            onClick={() => void loadRouting()}
          >
            Làm mới
          </StudioButton>
          <StudioButton
            variant="primary"
            size="sm"
            disabled={loading || saving}
            onClick={() => void handleSaveAll()}
          >
            {saving ? "Đang lưu..." : "Lưu phân công mặc định"}
          </StudioButton>
        </div>
      </div>

      {loading || !overview ? (
        <p className="py-6 text-sm text-ink-secondary">
          Đang tải bảng phân công công đoạn AI...
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-hairline font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                <th className="py-2 pr-3 font-medium">Công đoạn</th>
                <th className="py-2 px-3 font-medium">Nguồn API / Key mặc định</th>
                <th className="py-2 px-3 font-medium">Model ghi đè (tùy chọn)</th>
                <th className="py-2 px-3 font-medium">Đang hiệu lực</th>
                <th className="py-2 pl-3 text-right font-medium">Đặt lại</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {overview.tasks.map((row) => {
                const draft = drafts[row.taskKey] ?? {
                  target: "AUTO",
                  modelOverride: "",
                };
                const matchingCreds = overview.credentials.filter(
                  (c) => c.category === row.category,
                );
                const sysOptions =
                  row.category === "LLM"
                    ? SYSTEM_LLM_PROVIDERS
                    : SYSTEM_IMAGE_PROVIDERS;

                return (
                  <tr key={row.taskKey} className="align-top">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                          {row.category}
                        </span>
                        <strong className="font-semibold text-ink">
                          {row.label}
                        </strong>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {row.description}
                      </p>
                      <span className="mt-0.5 block font-mono text-[10px] text-ink-muted">
                        {row.taskKey} · Gợi ý: {row.recommendedHint}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <select
                        aria-label={`Nguồn API cho ${row.label}`}
                        value={draft.target}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [row.taskKey]: {
                              ...draft,
                              target: e.target.value,
                            },
                          }))
                        }
                        className="sc-input w-full min-w-[210px] text-xs"
                      >
                        <option value="AUTO">
                          Theo Key mặc định chung (Auto)
                        </option>
                        {matchingCreds.length > 0 && (
                          <optgroup label="API Key cá nhân đã lưu">
                            {matchingCreds.map((c) => (
                              <option key={c.id} value={`cred:${c.id}`}>
                                {c.label} ({c.provider}
                                {c.model ? ` · ${c.model}` : ""})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Provider hệ thống">
                          {sysOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </td>

                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={draft.modelOverride}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [row.taskKey]: {
                              ...draft,
                              modelOverride: e.target.value,
                            },
                          }))
                        }
                        placeholder="Để trống = dùng model của Key"
                        className="sc-input w-full min-w-[170px] font-mono text-xs"
                      />
                    </td>

                    <td className="py-3 px-3 font-mono text-xs">
                      <div className="text-ink">
                        {row.effective.credentialLabel ??
                          row.effective.provider.toUpperCase()}
                      </div>
                      {row.effective.model && (
                        <div className="text-[11px] text-ink-secondary">
                          {row.effective.model}
                        </div>
                      )}
                      <div className="mt-0.5 text-[10px] text-ink-muted">
                        {row.effective.tier} · Tự động fallback
                      </div>
                    </td>

                    <td className="py-3 pl-3 text-right">
                      {row.savedRoute ? (
                        <button
                          type="button"
                          onClick={() => void handleResetRow(row.taskKey)}
                          className="border border-hairline px-2 py-1 font-mono text-[11px] text-ink-secondary transition hover:border-line-strong hover:text-ink"
                        >
                          Đặt lại
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-ink-muted">
                          Mặc định
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
