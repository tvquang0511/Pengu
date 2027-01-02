"use client";

import { useMemo, useState } from "react";
import type {
  ApifyActorSpecDto,
  ApifyStatusDto,
  DiscoverySourceResponseDto,
} from "@/features/discovery/types";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
import { ChannelSourceTable } from "./ChannelSourceTable";

interface ApifyChannelWorkspaceProps {
  sources: DiscoverySourceResponseDto[];
  apifyStatus: ApifyStatusDto | null;
  runningId: string | null;
  syncingId: string | null;
  syncingAllPending: boolean;
  onRefresh: () => void | Promise<void>;
  onOpenTrendRadar: () => void;
  onRunSource: (source: DiscoverySourceResponseDto) => void;
  onSyncApify: (source: DiscoverySourceResponseDto) => void;
  onSyncAllPending: () => void;
  onToggleSource: (source: DiscoverySourceResponseDto) => void;
  onEditSource: (source: DiscoverySourceResponseDto) => void;
  onDeleteSource: (source: DiscoverySourceResponseDto) => void;
}

type ApifySubMode =
  | "APIFY_TREND_RADAR"
  | "APIFY_FB_CONFESSION"
  | "APIFY_COMPETITOR";

type PlatformOption = ApifyActorSpecDto["platform"];

const PLATFORM_LABELS: Record<PlatformOption, string> = {
  TIKTOK: "TikTok",
  INSTAGRAM: "Instagram",
  THREADS: "Threads",
  TWITTER: "X / Twitter",
  GOOGLE_TRENDS: "Google Trends VN",
  FACEBOOK: "Facebook",
  WEB: "Deep Web (Anti-Bot)",
};

export function ApifyChannelWorkspace({
  sources,
  apifyStatus,
  runningId,
  syncingId,
  syncingAllPending,
  onRefresh,
  onOpenTrendRadar,
  onRunSource,
  onSyncApify,
  onSyncAllPending,
  onToggleSource,
  onEditSource,
  onDeleteSource,
}: ApifyChannelWorkspaceProps) {
  const toast = useToast();
  const [subMode, setSubMode] = useState<ApifySubMode>("APIFY_TREND_RADAR");
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<PlatformOption>("TIKTOK");
  const [selectedActorId, setSelectedActorId] = useState<string>("");
  const [targetsText, setTargetsText] = useState("");
  const [minMetric, setMinMetric] = useState(10000);
  const [maxItems, setMaxItems] = useState(20);
  const [category, setCategory] = useState("tinh-yeu");
  const [creating, setCreating] = useState(false);

  const configured = Boolean(apifyStatus?.configured);
  const hasWebhook = Boolean(apifyStatus?.webhookUrl);
  const budget = apifyStatus?.budget;
  const catalog = useMemo(
    () => apifyStatus?.actorCatalog ?? [],
    [apifyStatus?.actorCatalog],
  );

  // Pending runs across ALL Apify sources for the Smart Pending Sync Strip
  const pendingSources = useMemo(
    () =>
      sources.filter((s) => {
        const cfg = s.config ?? {};
        return (
          Boolean(cfg.lastApifyRunId) &&
          (cfg.apifyRunStatus === "RUNNING" || cfg.apifyRunStatus === "READY")
        );
      }),
    [sources],
  );

  const effectivePlatform: PlatformOption =
    subMode === "APIFY_FB_CONFESSION" ? "FACEBOOK" : platform;

  const availableActors = useMemo(
    () =>
      catalog.filter(
        (a) =>
          a.platform === effectivePlatform &&
          (a.stage === "SCOUT" || a.stage === "BOTH"),
      ),
    [catalog, effectivePlatform],
  );

  const activeActor: ApifyActorSpecDto | undefined = useMemo(() => {
    if (selectedActorId) {
      const found = availableActors.find((a) => a.actorId === selectedActorId);
      if (found) return found;
    }
    return availableActors[0];
  }, [availableActors, selectedActorId]);

  const activeList = sources.filter((s) => s.type === subMode);

  const handleModeSwitch = (mode: ApifySubMode) => {
    setSubMode(mode);
    setSelectedActorId("");
    if (mode === "APIFY_TREND_RADAR") {
      setPlatform("TIKTOK");
      setMinMetric(10000);
      setMaxItems(20);
    } else if (mode === "APIFY_FB_CONFESSION") {
      setPlatform("FACEBOOK");
      setMinMetric(100);
      setMaxItems(15);
    } else {
      setPlatform("TIKTOK");
      setMinMetric(2.5);
      setMaxItems(20);
    }
  };

  const handlePlatformChange = (nextPlat: PlatformOption) => {
    setPlatform(nextPlat);
    setSelectedActorId("");
    const firstActor = catalog.find(
      (a) => a.platform === nextPlat && (a.stage === "SCOUT" || a.stage === "BOTH"),
    );
    if (firstActor) {
      setMaxItems(firstActor.defaultMaxItems);
    }
  };

  const handleActorChange = (actorId: string) => {
    setSelectedActorId(actorId);
    const spec = availableActors.find((a) => a.actorId === actorId);
    if (spec) {
      setMaxItems(spec.defaultMaxItems);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const list = targetsText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!name.trim() || list.length === 0) return;

    setCreating(true);
    try {
      const safeMax = activeActor
        ? Math.min(Math.max(5, Number(maxItems) || activeActor.defaultMaxItems), activeActor.maxSafeItems)
        : Math.min(50, Math.max(5, Number(maxItems) || 20));

      const config: Record<string, unknown> =
        subMode === "APIFY_FB_CONFESSION"
          ? {
              platform: "FACEBOOK",
              actorId: activeActor?.actorId,
              actorTier: activeActor?.tier ?? "PRO",
              pageUrls: list,
              minLikes: Math.max(0, Number(minMetric) || 100),
              maxPosts: safeMax,
            }
          : subMode === "APIFY_COMPETITOR"
            ? {
                platform: effectivePlatform,
                actorId: activeActor?.actorId,
                actorTier: activeActor?.tier ?? "BUDGET",
                competitors: list,
                outlierMultiplier: Math.max(1.5, Number(minMetric) || 2.5),
                maxItems: safeMax,
              }
            : {
                platform: effectivePlatform,
                actorId: activeActor?.actorId,
                actorTier: activeActor?.tier ?? "BUDGET",
                ...(effectivePlatform === "WEB"
                  ? { urls: list }
                  : { hashtags: list.map((t) => t.replace(/^#/, "")) }),
                minViews:
                  effectivePlatform === "TIKTOK"
                    ? Math.max(0, Number(minMetric) || 10000)
                    : undefined,
                minLikes:
                  effectivePlatform === "INSTAGRAM" ||
                  effectivePlatform === "THREADS" ||
                  effectivePlatform === "TWITTER"
                    ? Math.max(0, Number(minMetric) || 50)
                    : undefined,
                maxItems: safeMax,
              };

      await apiClient.createDiscoverySource({
        name: name.trim(),
        type: subMode,
        category,
        language: effectivePlatform === "TWITTER" ? "en" : "vi",
        fetchFullArticle: false,
        autoScore: true,
        config,
      });
      toast.success(`Đã lưu nguồn Apify "${name.trim()}"`);
      setName("");
      setTargetsText("");
      await onRefresh();
    } catch (err) {
      toast.fromError(err, "Thêm nguồn Apify thất bại");
    } finally {
      setCreating(false);
    }
  };

  const radarPlatforms: PlatformOption[] = [
    "TIKTOK",
    "THREADS",
    "INSTAGRAM",
    "TWITTER",
    "GOOGLE_TRENDS",
    "WEB",
  ];
  const competitorPlatforms: PlatformOption[] = [
    "TIKTOK",
    "INSTAGRAM",
    "THREADS",
  ];

  return (
    <div className="space-y-5">
      {/* SMART PENDING SYNC STRIP — Auto-visible ONLY when >= 1 run is waiting */}
      {pendingSources.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-vermilion bg-vermilion-soft/40 px-4 py-3">
          <div className="min-w-0">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-vermilion">
              ĐANG CHỜ ĐỒNG BỘ ({pendingSources.length} RUN)
            </span>
            <p className="mt-0.5 truncate text-xs text-ink">
              {pendingSources.map((s) => s.name).join(" · ")}
            </p>
          </div>
          <StudioButton
            size="sm"
            disabled={syncingAllPending}
            onClick={onSyncAllPending}
          >
            {syncingAllPending
              ? "Đang đồng bộ tất cả..."
              : `Đồng bộ tất cả (${pendingSources.length})`}
          </StudioButton>
        </div>
      )}

      {/* HEADER + COST METER + WEBHOOK/LOCAL STATUS */}
      <div className="border border-hairline bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <EyebrowLabel index="APIFY RADAR">
              KÊNH APIFY ĐA ACTOR & PHÂN TÍCH VIRAL
            </EyebrowLabel>
            <h3 className="mt-1 text-base font-bold text-ink">
              Quét đa nền tảng (TikTok, Threads, IG, FB Groups, X, Google Trends)
            </h3>
            <p className="mt-1 text-xs text-ink-secondary">
              {hasWebhook
                ? "Webhook tự động: Đang bật — kết quả tự đổ về ngay khi Apify chạy xong. "
                : "Chế độ Local: Sau khi bấm Quét 1–2 phút, bấm Đồng bộ để kéo kết quả về. "}
              <button
                type="button"
                onClick={onOpenTrendRadar}
                className="font-semibold text-vermilion underline"
              >
                Mở 03 Trend Radar →
              </button>
            </p>
          </div>

          <div className="flex flex-col items-end gap-1.5 font-mono text-[11px]">
            <span
              className={
                configured
                  ? "text-[var(--status-ok)]"
                  : "text-[var(--status-warn)]"
              }
            >
              {configured
                ? "APIFY_API_TOKEN sẵn sàng"
                : "Thiếu APIFY_API_TOKEN"}
            </span>
            {budget && (
              <div className="flex items-center gap-2 border border-hairline bg-canvas px-2.5 py-1">
                <span className="text-[10px] text-ink-secondary">
                  NGÂN SÁCH THÁNG:
                </span>
                <strong
                  className={
                    budget.isBlocked
                      ? "text-[var(--status-danger)]"
                      : budget.isWarning
                        ? "text-[var(--status-warn)]"
                        : "text-ink"
                  }
                >
                  ${budget.monthSpentUsd.toFixed(2)} / $
                  {budget.monthlyBudgetUsd.toFixed(2)}
                </strong>
                <span className="text-[10px] text-ink-muted">
                  ({budget.percentUsed}%)
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 3 Mode Switcher */}
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          {(
            [
              {
                id: "APIFY_TREND_RADAR" as const,
                title: "1. Trend & Hook Radar",
                desc: "TikTok · Threads · IG · X · Google Trends · Anti-Bot Web",
                count: sources.filter((s) => s.type === "APIFY_TREND_RADAR").length,
              },
              {
                id: "APIFY_FB_CONFESSION" as const,
                title: "2. Facebook Page & Group",
                desc: "Fanpage Confession hoặc Group tâm sự kín/mở đẩy về Hộp duyệt",
                count: sources.filter((s) => s.type === "APIFY_FB_CONFESSION").length,
              },
              {
                id: "APIFY_COMPETITOR" as const,
                title: "3. Outlier Đối thủ (Log-MAD)",
                desc: "Bắt bài nổ view Tier S/A/B vượt chuẩn kênh đối thủ",
                count: sources.filter((s) => s.type === "APIFY_COMPETITOR").length,
              },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeSwitch(m.id)}
              className={`border p-3 text-left transition ${
                subMode === m.id
                  ? "border-vermilion bg-vermilion-soft/30"
                  : "border-hairline bg-canvas hover:border-line-strong"
              }`}
            >
              <div className="flex items-center justify-between">
                <strong className="text-xs font-bold text-ink">{m.title}</strong>
                <span className="font-mono text-[10px] text-ink-secondary">
                  {m.count}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-ink-secondary">{m.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* DEDICATED ADD FORM WITH TIERED ACTOR SELECTOR */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="space-y-3 border border-hairline bg-surface p-4"
      >
        <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
          + Thêm nguồn{" "}
          {subMode === "APIFY_TREND_RADAR"
            ? "Trend Radar"
            : subMode === "APIFY_FB_CONFESSION"
              ? "Facebook Page / Group"
              : "Săn Đối thủ"}
        </span>

        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Tên nguồn
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                subMode === "APIFY_FB_CONFESSION"
                  ? "VD: Group Tâm sự đêm khuya"
                  : subMode === "APIFY_COMPETITOR"
                    ? "VD: Kênh truyện đối thủ"
                    : "VD: Threads tâm sự tuổi 25"
              }
              className="w-full border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
            />
          </div>

          {subMode !== "APIFY_FB_CONFESSION" && (
            <div className="md:col-span-3">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Nền tảng
              </label>
              <select
                value={platform}
                onChange={(e) =>
                  handlePlatformChange(e.target.value as PlatformOption)
                }
                className="w-full border border-hairline bg-canvas px-2.5 py-2 font-mono text-xs text-ink"
              >
                {(subMode === "APIFY_COMPETITOR"
                  ? competitorPlatforms
                  : radarPlatforms
                ).map((p) => (
                  <option key={p} value={p}>
                    {PLATFORM_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            className={
              subMode === "APIFY_FB_CONFESSION"
                ? "md:col-span-5"
                : "md:col-span-5"
            }
          >
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Chọn Apify Actor (Tầng chi phí)
            </label>
            <select
              value={activeActor?.actorId ?? ""}
              onChange={(e) => handleActorChange(e.target.value)}
              className="w-full border border-hairline bg-canvas px-2.5 py-2 font-mono text-xs text-ink"
            >
              {availableActors.map((actor) => (
                <option key={actor.key} value={actor.actorId}>
                  [{actor.tier}] {actor.label} ({actor.estimatedCostPer1k})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Actor Description & EXPENSIVE Warning */}
        {activeActor && (
          <div
            className={`border px-3.5 py-2.5 text-xs ${
              activeActor.tier === "EXPENSIVE"
                ? "border-[var(--status-danger)]/60 bg-[var(--status-danger)]/10 text-ink"
                : "border-hairline bg-elevated/40 text-ink-secondary"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <span className="font-semibold text-ink">
                Actor: {activeActor.actorId}
              </span>
              <span
                className={
                  activeActor.tier === "EXPENSIVE"
                    ? "font-bold text-[var(--status-danger)]"
                    : activeActor.tier === "PRO"
                      ? "font-semibold text-[var(--status-warn)]"
                      : "font-semibold text-[var(--status-ok)]"
                }
              >
                {activeActor.tier} · {activeActor.estimatedCostPer1k}
              </span>
            </div>
            <p className="mt-1">{activeActor.description}</p>
            {activeActor.costWarning && (
              <p className="mt-1 font-semibold text-[var(--status-danger)]">
                Cảnh báo chi phí: {activeActor.costWarning}
              </p>
            )}
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              {subMode === "APIFY_FB_CONFESSION"
                ? "Link Facebook Page hoặc Group (mỗi dòng 1 link)"
                : subMode === "APIFY_COMPETITOR"
                  ? "Danh sách @handle hoặc link kênh đối thủ"
                  : effectivePlatform === "WEB"
                    ? "Danh sách URL trang web khó cào (mỗi dòng 1 link)"
                    : "Hashtag hoặc từ khóa tìm kiếm (cách nhau bằng dấu phẩy)"}
            </label>
            <textarea
              rows={2}
              value={targetsText}
              onChange={(e) => setTargetsText(e.target.value)}
              placeholder={
                subMode === "APIFY_FB_CONFESSION"
                  ? "https://www.facebook.com/groups/..."
                  : subMode === "APIFY_COMPETITOR"
                    ? "@kenh_doi_thu_1\n@kenh_doi_thu_2"
                    : effectivePlatform === "WEB"
                      ? "https://example.com/tam-su/..."
                      : "tamsu, chualanh, tuoi25"
              }
              className="w-full border border-hairline bg-canvas p-2.5 font-mono text-xs text-ink"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              {subMode === "APIFY_COMPETITOR"
                ? "Hệ số (× median)"
                : effectivePlatform === "TIKTOK"
                  ? "Min Views"
                  : "Min Likes"}
            </label>
            <input
              type="number"
              step={subMode === "APIFY_COMPETITOR" ? "0.1" : "1"}
              value={minMetric}
              onChange={(e) => setMinMetric(Number(e.target.value))}
              className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Giới hạn (max {activeActor?.maxSafeItems ?? 30})
            </label>
            <input
              type="number"
              min={5}
              max={activeActor?.maxSafeItems ?? 50}
              value={maxItems}
              onChange={(e) => setMaxItems(Number(e.target.value))}
              className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-xs text-ink"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              Chủ đề
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink"
            >
              <option value="tinh-yeu">Tình yêu</option>
              <option value="gia-dinh">Gia đình</option>
              <option value="doi-thuong">Đời thường</option>
              <option value="cong-so">Công sở</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <StudioButton
            type="submit"
            size="sm"
            disabled={creating || !name.trim() || !targetsText.trim()}
          >
            {creating ? "Đang lưu..." : "+ Lưu nguồn Apify"}
          </StudioButton>
        </div>
      </form>

      <div className="space-y-2">
        <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
          Nguồn Apify đã lưu ({activeList.length})
        </span>
        <ChannelSourceTable
          sources={activeList}
          runningId={runningId}
          syncingId={syncingId}
          emptyMessage="Chưa có nguồn Apify nào trong chế độ này."
          onRun={onRunSource}
          onSyncApify={onSyncApify}
          onToggle={onToggleSource}
          onEdit={onEditSource}
          onDelete={onDeleteSource}
        />
      </div>
    </div>
  );
}
