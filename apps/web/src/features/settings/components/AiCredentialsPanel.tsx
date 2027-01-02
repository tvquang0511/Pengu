"use client";

import { useCallback, useEffect, useState } from "react";
import type { AiCredentialDto } from "@/features/settings/api/settings.api";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface AiCredentialsPanelProps {
  onChanged?: () => void | Promise<void>;
}

interface ProviderPreset {
  id: string;
  label: string;
  category: "LLM" | "IMAGE";
  provider: string;
  baseUrl?: string;
  model: string;
  needsAccountId?: boolean;
}

const PRESETS: ProviderPreset[] = [
  {
    id: "fitai",
    label: "FIT-AI (Qwen-27B)",
    category: "LLM",
    provider: "openai",
    baseUrl: "https://api-fit.hcmus.edu.vn/v1",
    model: "Qwen-27B",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    category: "LLM",
    provider: "gemini",
    model: "gemini-2.5-flash",
  },
  {
    id: "openai",
    label: "OpenAI",
    category: "LLM",
    provider: "openai",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    category: "LLM",
    provider: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "google/gemini-2.5-flash",
  },
  {
    id: "groq",
    label: "Groq (Llama)",
    category: "LLM",
    provider: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
  },
  {
    id: "cloudflare",
    label: "Cloudflare Flux",
    category: "IMAGE",
    provider: "cloudflare",
    model: "@cf/black-forest-labs/flux-1-schnell",
    needsAccountId: true,
  },
  {
    id: "huggingface",
    label: "HuggingFace Flux",
    category: "IMAGE",
    provider: "huggingface",
    model: "black-forest-labs/FLUX.1-schnell",
  },
  {
    id: "together",
    label: "Together AI Flux",
    category: "IMAGE",
    provider: "together",
    model: "black-forest-labs/FLUX.1-schnell-Free",
  },
];

export function AiCredentialsPanel({ onChanged }: AiCredentialsPanelProps) {
  const toast = useToast();
  const [credentials, setCredentials] = useState<AiCredentialDto[]>([]);
  const [activeKeySource, setActiveKeySource] = useState<"BYOK" | "SYSTEM_ENV">(
    "SYSTEM_ENV",
  );
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<"LLM" | "IMAGE">("LLM");
  const [provider, setProvider] = useState("openai");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [accountId, setAccountId] = useState("");
  const [isDefault, setIsDefault] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.getAiCredentials();
      setCredentials(res.credentials);
      setActiveKeySource(res.llmStatus?.activeKeySource ?? "SYSTEM_ENV");
      setActiveLabel(res.llmStatus?.activeCredentialLabel ?? null);
    } catch (err) {
      toast.fromError(err, "Không thể tải danh sách API Key AI");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyPreset = (p: ProviderPreset) => {
    setLabel(p.label);
    setCategory(p.category);
    setProvider(p.provider);
    setBaseUrl(p.baseUrl ?? "");
    setModel(p.model);
    setShowForm(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !apiKey.trim()) return;
    setSaving(true);
    try {
      await apiClient.createAiCredential({
        label: label.trim(),
        category,
        provider,
        apiKey: apiKey.trim(),
        baseUrl: baseUrl.trim() || undefined,
        model: model.trim() || undefined,
        extraConfig:
          provider === "cloudflare" && accountId.trim()
            ? { accountId: accountId.trim() }
            : undefined,
        isDefault,
      });
      toast.success(
        `Đã mã hóa & lưu API Key "${label.trim()}"`,
        "Key đã có hiệu lực ngay, không cần khởi động lại server.",
      );
      setLabel("");
      setApiKey("");
      setAccountId("");
      setShowForm(false);
      await load();
      await onChanged?.();
    } catch (err) {
      toast.fromError(err, "Lưu API Key thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (cred: AiCredentialDto) => {
    setTestingId(cred.id);
    try {
      const res = await apiClient.testAiCredential(cred.id);
      if (res.ok) {
        toast.success(
          `Kết nối OK (${res.latencyMs}ms)`,
          res.detail ?? cred.label,
        );
      } else {
        toast.error(`Kết nối thất bại (${res.latencyMs}ms)`, res.detail ?? "");
      }
      await load();
    } catch (err) {
      toast.fromError(err, "Kiểm tra kết nối thất bại");
    } finally {
      setTestingId(null);
    }
  };

  const handleSetDefault = async (cred: AiCredentialDto) => {
    try {
      await apiClient.updateAiCredential(cred.id, {
        isDefault: true,
        isEnabled: true,
      });
      toast.success(`Đã đặt "${cred.label}" làm key mặc định cho ${cred.category}`);
      await load();
      await onChanged?.();
    } catch (err) {
      toast.fromError(err, "Đặt mặc định thất bại");
    }
  };

  const handleToggle = async (cred: AiCredentialDto) => {
    try {
      await apiClient.updateAiCredential(cred.id, {
        isEnabled: !cred.isEnabled,
      });
      await load();
      await onChanged?.();
    } catch (err) {
      toast.fromError(err, "Đổi trạng thái thất bại");
    }
  };

  const handleDelete = async (cred: AiCredentialDto) => {
    try {
      await apiClient.deleteAiCredential(cred.id);
      toast.success(`Đã xóa key "${cred.label}"`);
      await load();
      await onChanged?.();
    } catch (err) {
      toast.fromError(err, "Xóa key thất bại");
    }
  };

  return (
    <section className="space-y-4 border border-hairline bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <EyebrowLabel index="API KEY VAULT">
            QUẢN LÝ API KEY CÁ NHÂN (MÃ HÓA AES-256-GCM)
          </EyebrowLabel>
          <h2 className="mt-1 text-lg font-bold text-ink">
            Tự thêm API Key AI của bạn (LLM &amp; Vẽ tranh)
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Thứ tự ưu tiên: <strong>Key cá nhân mặc định</strong> → Key
            cá nhân khác đang bật → <strong>Key hệ thống (.env)</strong>. Toàn
            bộ API Key được mã hóa AES-256-GCM trước khi lưu vào database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`border px-2.5 py-1 font-mono text-[11px] font-semibold ${
              activeKeySource === "BYOK"
                ? "border-vermilion/50 bg-vermilion-soft text-vermilion"
                : "border-hairline bg-canvas text-ink-secondary"
            }`}
          >
            {activeKeySource === "BYOK"
              ? `ĐANG DÙNG KEY CÁ NHÂN: ${activeLabel ?? "Mặc định"}`
              : "ĐANG DÙNG KEY HỆ THỐNG (.ENV)"}
          </span>
          <StudioButton size="sm" onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Đóng form" : "+ Thêm API Key"}
          </StudioButton>
        </div>
      </div>

      {/* ADD FORM */}
      {showForm && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-3 border border-hairline bg-canvas p-4"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[10px] uppercase text-ink-muted">
              Điền nhanh theo mẫu:
            </span>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className="border border-hairline bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-secondary hover:border-vermilion hover:text-vermilion"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Tên gợi nhớ
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="VD: FIT-AI Qwen-27B / Gemini cá nhân"
                className="w-full border border-hairline bg-surface px-3 py-2 text-xs text-ink"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Nhóm
              </label>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as "LLM" | "IMAGE";
                  setCategory(nextCat);
                  setProvider(nextCat === "LLM" ? "openai" : "cloudflare");
                }}
                className="w-full border border-hairline bg-surface px-2.5 py-2 font-mono text-xs text-ink"
              >
                <option value="LLM">LLM (Văn bản)</option>
                <option value="IMAGE">IMAGE (Vẽ tranh)</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Chuẩn Provider
              </label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full border border-hairline bg-surface px-2.5 py-2 font-mono text-xs text-ink"
              >
                {category === "LLM" ? (
                  <>
                    <option value="openai">OpenAI-Compatible (FIT-AI, OpenRouter, Groq...)</option>
                    <option value="gemini">Google Gemini</option>
                  </>
                ) : (
                  <>
                    <option value="cloudflare">Cloudflare Workers AI</option>
                    <option value="huggingface">HuggingFace Inference</option>
                    <option value="together">Together AI</option>
                  </>
                )}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Model
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="VD: Qwen-27B / gemini-2.5-flash"
                className="w-full border border-hairline bg-surface px-3 py-2 font-mono text-xs text-ink"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-12">
            <div className="md:col-span-6">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                API Key (được mã hóa trước khi lưu)
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-... hoặc AIza..."
                className="w-full border border-hairline bg-surface px-3 py-2 font-mono text-xs text-ink"
              />
            </div>

            {provider === "openai" && (
              <div className="md:col-span-6">
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                  Base URL (OpenAI-compatible endpoint)
                </label>
                <input
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api-fit.hcmus.edu.vn/v1"
                  className="w-full border border-hairline bg-surface px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
            )}

            {provider === "cloudflare" && (
              <div className="md:col-span-6">
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                  Cloudflare Account ID
                </label>
                <input
                  type="text"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  placeholder="32-char Cloudflare Account ID"
                  className="w-full border border-hairline bg-surface px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="accent-vermilion"
              />
              Đặt làm key ưu tiên mặc định cho nhóm {category}
            </label>
            <StudioButton
              type="submit"
              size="sm"
              disabled={saving || !label.trim() || apiKey.trim().length < 6}
            >
              {saving ? "Đang mã hóa & lưu..." : "Lưu API Key"}
            </StudioButton>
          </div>
        </form>
      )}

      {/* CREDENTIALS TABLE */}
      {loading ? (
        <div className="h-24 animate-pulse border border-hairline bg-canvas" />
      ) : credentials.length === 0 ? (
        <div className="border border-hairline bg-canvas/60 px-5 py-6 text-center text-xs text-ink-secondary">
          Chưa có API Key cá nhân nào — hệ thống đang dùng key mặc định trong{" "}
          <code>.env</code>. Bấm <strong>+ Thêm API Key</strong> để dùng key riêng
          của bạn (FIT-AI, Gemini, OpenRouter, Groq, Cloudflare...).
        </div>
      ) : (
        <div className="overflow-x-auto border border-hairline bg-canvas/40">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-hairline bg-elevated/50 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-secondary">
                <th className="w-14 px-3 py-2.5">Bật</th>
                <th className="px-3 py-2.5">Tên &amp; Model</th>
                <th className="w-32 px-3 py-2.5">API Key</th>
                <th className="w-36 px-3 py-2.5">Kết nối</th>
                <th className="w-56 px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline bg-surface">
              {credentials.map((cred) => (
                <tr
                  key={cred.id}
                  className={!cred.isEnabled ? "opacity-60" : ""}
                >
                  <td className="px-3 py-2.5 align-middle">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cred.isEnabled}
                      onClick={() => void handleToggle(cred)}
                      className="inline-flex items-center"
                    >
                      <span
                        className="sc-switch"
                        data-checked={cred.isEnabled ? "true" : "false"}
                      />
                    </button>
                  </td>
                  <td className="px-3 py-2.5 align-middle">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm text-ink">{cred.label}</strong>
                      <span className="border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-secondary">
                        {cred.category} · {cred.provider}
                      </span>
                      {cred.isDefault && (
                        <span className="border border-vermilion/50 bg-vermilion-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-vermilion">
                          MẶC ĐỊNH
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-ink-secondary">
                      {cred.model || "default-model"}
                      {cred.baseUrl ? ` · ${cred.baseUrl}` : ""}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 align-middle font-mono text-[11px] text-ink-secondary">
                    {cred.maskedKey}
                  </td>
                  <td className="px-3 py-2.5 align-middle font-mono text-[11px]">
                    {cred.lastTestStatus === "OK" ? (
                      <span className="text-[var(--status-ok)]">OK</span>
                    ) : cred.lastTestStatus === "FAILED" ? (
                      <span
                        className="text-[var(--status-danger)]"
                        title={cred.lastTestError ?? ""}
                      >
                        LỖI
                      </span>
                    ) : (
                      <span className="text-ink-muted">Chưa test</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right align-middle">
                    <div className="inline-flex items-center gap-1.5">
                      <StudioButton
                        size="sm"
                        variant="secondary"
                        disabled={testingId === cred.id}
                        onClick={() => void handleTest(cred)}
                      >
                        {testingId === cred.id ? "Đang test..." : "Test"}
                      </StudioButton>
                      {!cred.isDefault && (
                        <button
                          type="button"
                          onClick={() => void handleSetDefault(cred)}
                          className="inline-flex h-8 items-center border border-hairline px-2 font-mono text-[11px] text-ink-secondary hover:border-vermilion hover:text-vermilion"
                        >
                          Mặc định
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDelete(cred)}
                        className="inline-flex h-8 items-center border border-hairline px-2 font-mono text-[11px] text-ink-secondary hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                      >
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
