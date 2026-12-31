"use client";

import { useCallback, useEffect, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { CollectorSettingsPanel } from "@/features/discovery";
import { SocialAccountsPanel } from "@/features/social";
import { useToast } from "@/providers/ToastProvider";
import { AiToolsConfigPanel, useExternalAiTools } from "@/features/comics";
import { AiCredentialsPanel } from "@/features/settings/components/AiCredentialsPanel";
import { AiTaskRoutingPanel } from "@/features/settings/components/AiTaskRoutingPanel";
import { AiUsageMeterPanel } from "@/features/settings/components/AiUsageMeterPanel";
import { BrandKitsPanel } from "@/features/settings/components/BrandKitsPanel";
import { apiClient } from "@/lib/api";
import {
  EditorialHeader,
  EyebrowLabel,
  StudioButton,
} from "@/shared/ui/primitives";
import type {
  HealthDetailsResponseDto,
  MaintenanceQueuesResponseDto,
} from "@/shared/types/system";

type SettingsTab = "infra" | "ai" | "collector" | "social" | "brand-kit";

interface LlmStatus {
  activeProvider?: string;
  defaultPriority: string[];
  models?: {
    openai?: string;
    gemini?: string;
  };
  openaiBaseUrl?: string;
  configured: {
    gemini: boolean;
    openai: boolean;
    fallback: boolean;
  };
}

interface ImageProvidersStatus {
  defaultPriority: string[];
  configured: Record<string, boolean>;
}

const TABS: Array<{ id: SettingsTab; code: string; label: string }> = [
  { id: "infra", code: "01", label: "Hạ tầng & Hàng đợi" },
  { id: "ai", code: "02", label: "AI Providers & Extension" },
  { id: "collector", code: "03", label: "Bộ lọc thu thập" },
  { id: "social", code: "04", label: "Kênh mạng xã hội" },
  { id: "brand-kit", code: "05", label: "Brand Kit" },
];

interface SettingsPageProps {
  searchParams: {
    tab?: string;
    connected?: string;
    count?: string;
    socialError?: string;
  };
}

export default function SettingsPage({ searchParams }: SettingsPageProps) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<SettingsTab>("infra");
  const [health, setHealth] = useState<HealthDetailsResponseDto | null>(null);
  const [queues, setQueues] = useState<MaintenanceQueuesResponseDto | null>(
    null,
  );
  const [llmStatus, setLlmStatus] = useState<LlmStatus | null>(null);
  const [imageStatus, setImageStatus] = useState<ImageProvidersStatus | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [retryingQueue, setRetryingQueue] = useState<string | null>(null);
  const [cleaningStorage, setCleaningStorage] = useState(false);
  const [includeOldPanels, setIncludeOldPanels] = useState(false);
  const { tools, defaultCount, addTool, removeTool, resetDefaults } =
    useExternalAiTools();

  const loadSystemData = useCallback(async () => {
    setLoading(true);
    try {
      const [h, q, llm, img] = await Promise.all([
        apiClient.getHealthDetails().catch(() => null),
        apiClient.getMaintenanceQueues().catch(() => null),
        apiClient.getAiStatus().catch(() => null),
        apiClient.getImagesProviderStatus().catch(() => null),
      ]);
      setHealth(h);
      setQueues(q);
      setLlmStatus(llm);
      setImageStatus(img);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSystemData();
  }, [loadSystemData]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (searchParams.tab === "social") {
      setActiveTab("social");
    }
    if (searchParams.connected === "ok") {
      const count = searchParams.count ?? "0";
      toast.success(`Đã kết nối thành công ${count} kênh Facebook / Instagram.`);
      window.history.replaceState({}, "", "/settings?tab=social");
    } else if (searchParams.socialError) {
      toast.error("Kết nối Meta thất bại", searchParams.socialError);
      window.history.replaceState({}, "", "/settings?tab=social");
    }
  }, [searchParams, toast]);

  async function handleRetryQueue(queueName: string) {
    setRetryingQueue(queueName);
    try {
      const res = await apiClient.retryFailedQueueJobs(queueName);
      toast.success(
        `Đã thử lại ${res.retriedCount} job lỗi trong hàng đợi "${queueName}".`,
      );
      await loadSystemData();
    } catch (error) {
      toast.fromError(error, `Thử lại hàng đợi ${queueName} thất bại`);
    } finally {
      setRetryingQueue(null);
    }
  }

  async function handleCleanupStorage() {
    setCleaningStorage(true);
    try {
      const res = await apiClient.cleanupUnusedStorageAssets(includeOldPanels);
      if (res.deletedFiles === 0) {
        toast.info(
          "Storage đã sạch sẽ, không có ảnh rác cần dọn.",
          `Driver đang dùng: ${res.storageDriver}`,
        );
      } else {
        toast.success(
          `Đã dọn ${res.deletedFiles} file ảnh cũ (${res.freedMb} MB).`,
          `Đã xóa trên ${res.storageDriver} và database.`,
        );
        penguReact("STORAGE_CLEANED", {
          count: res.deletedFiles,
          mb: res.freedMb,
        });
      }
      await loadSystemData();
    } catch (error) {
      toast.fromError(error, "Dọn ảnh rác Storage thất bại");
    } finally {
      setCleaningStorage(false);
    }
  }

  const infraCells = [
    {
      name: "PostgreSQL",
      value: health ? `${health.checks.database.latencyMs} ms` : "--",
      ok:
        health?.checks.database.status === "ok" ||
        health?.checks.database.status === "up",
    },
    {
      name: "Redis",
      value: health ? `${health.checks.redis.latencyMs} ms` : "--",
      ok:
        health?.checks.redis.status === "ok" ||
        health?.checks.redis.status === "up",
    },
    {
      name: "Storage",
      value: health?.checks.storage.status ? "OK" : "--",
      ok:
        health?.checks.storage.status === "ok" ||
        health?.checks.storage.status === "up",
    },
    {
      name: "Uptime",
      value: health ? `${Math.floor(health.uptimeSeconds / 60)}m` : "--",
      ok: health?.status === "ok",
    },
  ];

  return (
    <div>
      <EditorialHeader
        eyebrow="HẠ TẦNG & CẤU HÌNH STUDIO"
        eyebrowIndex="06"
        title="Hệ thống"
        serifSubtitle="Mạch vận hành gọn gàng phía sau hậu trường."
        actions={
          <StudioButton
            variant="secondary"
            disabled={loading}
            onClick={() => void loadSystemData()}
          >
            {loading ? "Đang đồng bộ..." : "Làm mới ↻"}
          </StudioButton>
        }
      />

      {/* Editorial Underline Tabs */}
      <div
        aria-label="Mục cài đặt"
        className="mb-6 flex flex-wrap gap-x-6 border-b border-hairline"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 text-sm transition ${
                isActive
                  ? "border-vermilion text-ink"
                  : "border-transparent text-ink-secondary hover:text-ink"
              }`}
            >
              <span
                className={`font-mono text-xs ${
                  isActive ? "text-vermilion" : "text-ink-secondary"
                }`}
              >
                {tab.code}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 01: INFRASTRUCTURE & QUEUES */}
      {activeTab === "infra" && (
        <div className="space-y-7">
          <section
            aria-label="Tình trạng hạ tầng"
            className="grid grid-cols-2 border border-hairline bg-surface sm:grid-cols-4"
          >
            {infraCells.map((cell, i) => (
              <div
                key={cell.name}
                className={`px-5 py-4 ${
                  i > 0 ? "sm:border-l sm:border-hairline" : ""
                } ${i >= 2 ? "border-t border-hairline sm:border-t-0" : ""} ${
                  i % 2 === 1 ? "border-l border-hairline sm:border-l" : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-ink-secondary">{cell.name}</span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono text-xs ${
                      cell.ok
                        ? "text-[var(--status-ok)]"
                        : "text-[var(--status-warn)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-[5px] w-[5px] rounded-full ${
                        cell.ok
                          ? "bg-[var(--status-ok)]"
                          : "bg-[var(--status-warn)]"
                      }`}
                    />
                    {cell.ok ? "OK" : "N/A"}
                  </span>
                </div>
                <strong className="mt-1 block font-mono text-[38px] leading-tight font-medium tracking-[-0.06em] text-ink tabular-nums">
                  {cell.value}
                </strong>
              </div>
            ))}
          </section>

          <section className="sc-panel p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <EyebrowLabel index="STORAGE">DỌN DẸP LƯU TRỮ</EyebrowLabel>
                <h2 className="mt-1 text-[20px] font-bold tracking-[-0.04em] text-ink">
                  Giải phóng ảnh rác trên Storage (Supabase S3 / MinIO)
                </h2>
                <p className="mt-1 text-xs text-ink-secondary">
                  Xóa toàn bộ ảnh trang render cũ (COMIC_PAGE không còn dùng) và ảnh mồ côi từ các phiên bản đã xóa để tiết kiệm dung lượng.
                </p>
                <label className="mt-3 inline-flex items-center gap-2 text-xs text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={includeOldPanels}
                    onChange={(e) => setIncludeOldPanels(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>
                    Xóa luôn cả các ảnh vẽ lại cũ (PANEL_IMAGE không còn được chọn)
                  </span>
                </label>
              </div>
              <StudioButton
                variant="secondary"
                disabled={cleaningStorage}
                onClick={() => void handleCleanupStorage()}
              >
                {cleaningStorage ? "Đang dọn Storage..." : "Dọn ảnh rác ngay"}
              </StudioButton>
            </div>
          </section>

          <section>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <EyebrowLabel index="BULLMQ">HÀNG ĐỢI TÁC VỤ</EyebrowLabel>
                <h2 className="mt-1 text-[22px] font-bold tracking-[-0.045em] text-ink">
                  Tiến độ xử lý
                </h2>
              </div>
              {queues?.timestamp && (
                <span className="font-mono text-xs text-ink-secondary">
                  SYNC {new Date(queues.timestamp).toLocaleTimeString("vi-VN")}
                </span>
              )}
            </div>

            <div className="sc-panel p-4">
              {!queues || queues.queues.length === 0 ? (
                <p className="py-4 text-sm text-ink-secondary">
                  Không lấy được dữ liệu hàng đợi từ backend.
                </p>
              ) : (
                <>
                  <div className="hidden grid-cols-[2fr_repeat(4,1fr)_auto] gap-2 border-b border-hairline px-2 pb-2 font-mono text-xs text-ink-secondary sm:grid">
                    <span>HÀNG ĐỢI</span>
                    <span>wait</span>
                    <span>active</span>
                    <span>done</span>
                    <span>fail</span>
                    <span className="text-right">THAO TÁC</span>
                  </div>
                  <div className="divide-y divide-hairline">
                    {queues.queues.map((q) => {
                      const waiting = q.counts.waiting ?? 0;
                      const active = q.counts.active ?? 0;
                      const completed = q.counts.completed ?? 0;
                      const failed = q.counts.failed ?? 0;

                      return (
                        <div
                          key={q.name}
                          className="grid grid-cols-4 items-center gap-2 px-2 py-3 sm:grid-cols-[2fr_repeat(4,1fr)_auto]"
                        >
                          <strong className="col-span-4 break-words font-mono text-sm text-ink sm:col-span-1">
                            {q.name}
                          </strong>
                          <div className="font-mono text-sm text-ink">
                            <span className="text-xs text-ink-secondary sm:hidden">
                              wait{" "}
                            </span>
                            {waiting}
                          </div>
                          <div className="font-mono text-sm text-ink">
                            <span className="text-xs text-ink-secondary sm:hidden">
                              active{" "}
                            </span>
                            {active}
                          </div>
                          <div className="font-mono text-sm text-ink">
                            <span className="text-xs text-ink-secondary sm:hidden">
                              done{" "}
                            </span>
                            {completed}
                          </div>
                          <div
                            className={`font-mono text-sm ${
                              failed > 0
                                ? "text-[var(--status-warn)]"
                                : "text-ink"
                            }`}
                          >
                            <span className="text-xs text-ink-secondary sm:hidden">
                              fail{" "}
                            </span>
                            {failed}
                          </div>
                          <div className="col-span-4 sm:col-span-1 sm:text-right">
                            {failed > 0 ? (
                              <StudioButton
                                variant="secondary"
                                size="sm"
                                disabled={retryingQueue === q.name}
                                onClick={() => void handleRetryQueue(q.name)}
                              >
                                {retryingQueue === q.name
                                  ? "Đang thử..."
                                  : "Thử lại lỗi"}
                              </StudioButton>
                            ) : (
                              <span className="font-mono text-xs text-ink-muted">
                                —
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 02: AI PROVIDERS & EXTENSION */}
      {activeTab === "ai" && (
        <div className="space-y-6">
          <AiCredentialsPanel onChanged={loadSystemData} />
          <AiTaskRoutingPanel />
          <AiUsageMeterPanel />

          <section className="grid gap-4 sm:grid-cols-2">
            {/* LLM Providers */}
            <article className="sc-panel">
              <h2 className="border-b border-hairline px-4 py-3 text-[20px] font-bold tracking-[-0.04em] text-ink">
                LLM · Xử lý văn bản
              </h2>
              <div className="divide-y divide-hairline">
                {(llmStatus?.defaultPriority ?? ["gemini", "openai", "fallback"]).map(
                  (key) => {
                    const typedKey = key as "gemini" | "openai" | "fallback";
                    const ok = Boolean(llmStatus?.configured?.[typedKey]);
                    const isActive = llmStatus?.activeProvider === typedKey;
                    const modelName =
                      typedKey === "openai"
                        ? llmStatus?.models?.openai
                        : typedKey === "gemini"
                          ? llmStatus?.models?.gemini
                          : undefined;
                    return (
                      <div
                        key={key}
                        className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-4 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm uppercase text-ink">
                              {typedKey === "openai"
                                ? "OPENAI / CUSTOM"
                                : key}
                            </span>
                            {isActive && (
                              <span className="border border-vermilion px-1.5 py-0.5 font-mono text-[10px] uppercase text-vermilion">
                                Đang dùng
                              </span>
                            )}
                          </div>
                          {modelName && (
                            <div className="truncate font-mono text-[11px] text-ink-secondary">
                              {modelName}
                              {typedKey === "openai" && llmStatus?.openaiBaseUrl
                                ? ` · ${llmStatus.openaiBaseUrl}`
                                : ""}
                            </div>
                          )}
                        </div>
                        <span
                          className={`rounded-full border border-hairline px-2.5 py-0.5 font-mono text-xs ${
                            ok
                              ? "text-[var(--status-ok)]"
                              : "text-ink-secondary"
                          }`}
                        >
                          {ok ? "Ready" : "Missing"}
                        </span>
                      </div>
                    );
                  },
                )}
              </div>
            </article>

            {/* Image Providers */}
            <article className="sc-panel">
              <h2 className="border-b border-hairline px-4 py-3 text-[20px] font-bold tracking-[-0.04em] text-ink">
                Ảnh · Tạo minh họa
              </h2>
              <div className="divide-y divide-hairline">
                {Object.entries(imageStatus?.configured ?? {}).map(
                  ([name, configured]) => (
                    <div
                      key={name}
                      className="flex min-h-12 items-center justify-between gap-2 px-4"
                    >
                      <span className="font-mono text-sm uppercase text-ink">
                        {name}
                      </span>
                      <span
                        className={`rounded-full border border-hairline px-2.5 py-0.5 font-mono text-xs ${
                          configured
                            ? "text-[var(--status-ok)]"
                            : "text-ink-secondary"
                        }`}
                      >
                        {configured ? "Ready" : "Missing"}
                      </span>
                    </div>
                  ),
                )}
              </div>
            </article>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="sc-panel p-5">
              <EyebrowLabel index="CHROME EXTENSION">
                TRỢ LÝ WEB AI (GEMINI &amp; CHATGPT)
              </EyebrowLabel>
              <h2 className="my-2 text-[22px] font-bold tracking-[-0.045em] text-ink">
                Cài tiện ích Web AI Assistant
              </h2>
              <ol className="mt-3 grid gap-3 text-sm text-ink-secondary">
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-ink-muted">01</span>
                  <span>
                    Mở <code className="font-mono text-ink">chrome://extensions</code>{" "}
                    trong Chrome.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-ink-muted">02</span>
                  <span>
                    Bật <strong className="text-ink">Developer mode</strong>{" "}
                    (Chế độ dành cho nhà phát triển).
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs text-ink-muted">03</span>
                  <span>
                    Chọn <strong className="text-ink">Load unpacked</strong> →
                    chọn thư mục{" "}
                    <code className="break-all font-mono text-ink">
                      tools/web-ai-assistant-extension
                    </code>
                    .
                  </span>
                </li>
              </ol>
            </section>

            <AiToolsConfigPanel
              tools={tools}
              defaultCount={defaultCount}
              onAdd={addTool}
              onRemove={removeTool}
              onResetDefaults={resetDefaults}
            />
          </div>
        </div>
      )}

      {/* TAB 03: COLLECTOR FILTERS */}
      {activeTab === "collector" && (
        <div className="max-w-3xl">
          <CollectorSettingsPanel defaultOpen />
        </div>
      )}

      {/* TAB 04: SOCIAL ACCOUNTS */}
      {activeTab === "social" && <SocialAccountsPanel />}

      {/* TAB 05: BRAND KIT */}
      {activeTab === "brand-kit" && <BrandKitsPanel />}
    </div>
  );
}
