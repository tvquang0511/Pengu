"use client";

import { useState } from "react";
import type {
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
  onRefresh: () => void | Promise<void>;
  onOpenTrendRadar: () => void;
  onRunSource: (source: DiscoverySourceResponseDto) => void;
  onSyncApify: (source: DiscoverySourceResponseDto) => void;
  onToggleSource: (source: DiscoverySourceResponseDto) => void;
  onEditSource: (source: DiscoverySourceResponseDto) => void;
  onDeleteSource: (source: DiscoverySourceResponseDto) => void;
}

type ApifySubMode =
  | "APIFY_TREND_RADAR"
  | "APIFY_FB_CONFESSION"
  | "APIFY_COMPETITOR";

export function ApifyChannelWorkspace({
  sources,
  apifyStatus,
  runningId,
  syncingId,
  onRefresh,
  onOpenTrendRadar,
  onRunSource,
  onSyncApify,
  onToggleSource,
  onEditSource,
  onDeleteSource,
}: ApifyChannelWorkspaceProps) {
  const toast = useToast();
  const [subMode, setSubMode] = useState<ApifySubMode>("APIFY_TREND_RADAR");
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<"TIKTOK" | "INSTAGRAM">("TIKTOK");
  const [targetsText, setTargetsText] = useState("");
  const [minMetric, setMinMetric] = useState(10000);
  const [maxItems, setMaxItems] = useState(20);
  const [category, setCategory] = useState("tinh-yeu");
  const [creating, setCreating] = useState(false);

  const configured = Boolean(apifyStatus?.configured);
  const activeList = sources.filter((s) => s.type === subMode);

  const handleModeSwitch = (mode: ApifySubMode) => {
    setSubMode(mode);
    if (mode === "APIFY_TREND_RADAR") setMinMetric(10000);
    else if (mode === "APIFY_FB_CONFESSION") setMinMetric(100);
    else setMinMetric(2.5);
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
      const config: Record<string, unknown> =
        subMode === "APIFY_FB_CONFESSION"
          ? {
              pageUrls: list,
              minLikes: Math.max(0, Number(minMetric) || 100),
              maxPosts: Math.min(50, Math.max(5, Number(maxItems) || 20)),
            }
          : subMode === "APIFY_COMPETITOR"
            ? {
                platform,
                competitors: list,
                minOutlierRatio: Math.max(1.5, Number(minMetric) || 2.5),
                maxPostsPerCompetitor: Math.min(
                  40,
                  Math.max(5, Number(maxItems) || 20),
                ),
              }
            : {
                platform,
                hashtags: list.map((t) => t.replace(/^#/, "")),
                minViews:
                  platform === "TIKTOK"
                    ? Math.max(0, Number(minMetric) || 10000)
                    : undefined,
                minLikes:
                  platform === "INSTAGRAM"
                    ? Math.max(0, Number(minMetric) || 500)
                    : undefined,
                maxItems: Math.min(50, Math.max(5, Number(maxItems) || 20)),
              };

      await apiClient.createDiscoverySource({
        name: name.trim(),
        type: subMode,
        category,
        language: "vi",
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

  return (
    <div className="space-y-5">
      <div className="border border-hairline bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <EyebrowLabel index="APIFY">KÊNH APIFY VIRAL & ĐỐI THỦ</EyebrowLabel>
            <h3 className="mt-1 text-base font-bold text-ink">
              Quét bất đồng bộ TikTok, Instagram & Facebook Confession
            </h3>
            <p className="mt-1 text-xs text-ink-secondary">
              Chạy Actor trên đám mây (Webhook + nút <strong>Sync</strong> dự
              phòng ở local). Kết quả TikTok/IG & Đối thủ sẽ tổng hợp tại{" "}
              <button
                type="button"
                onClick={onOpenTrendRadar}
                className="font-semibold text-vermilion underline"
              >
                03 Trend Radar →
              </button>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="border border-vermilion/40 bg-vermilion-soft px-2 py-0.5 font-semibold text-vermilion">
              ~$0.4 / 1k items
            </span>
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
          </div>
        </div>

        <div className="mt-3 grid gap-2 md:grid-cols-3">
          {(
            [
              {
                id: "APIFY_TREND_RADAR" as const,
                title: "1. TikTok / IG Radar",
                desc: "Quét hashtag/từ khóa đang viral → rút Hook & Motif",
                count: sources.filter((s) => s.type === "APIFY_TREND_RADAR").length,
              },
              {
                id: "APIFY_FB_CONFESSION" as const,
                title: "2. FB Confession",
                desc: "Hút bài tâm sự nhiều tương tác từ Fanpage đẩy về Hộp duyệt",
                count: sources.filter((s) => s.type === "APIFY_FB_CONFESSION").length,
              },
              {
                id: "APIFY_COMPETITOR" as const,
                title: "3. Outlier Đối thủ",
                desc: "Bắt bài nổ view ≥ 2.5× mức trung vị của kênh đối thủ",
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

      {/* Add Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="space-y-3 border border-hairline bg-surface p-4"
      >
        <span className="block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
          + Thêm nguồn{" "}
          {subMode === "APIFY_TREND_RADAR"
            ? "Trend Radar"
            : subMode === "APIFY_FB_CONFESSION"
              ? "Facebook Confession"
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
                  ? "VD: NEU Confessions"
                  : subMode === "APIFY_COMPETITOR"
                    ? "VD: Kênh truyện đối thủ"
                    : "VD: TikTok #tamsu #chualanh"
              }
              className="w-full border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
            />
          </div>

          {subMode !== "APIFY_FB_CONFESSION" && (
            <div className="md:col-span-2">
              <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
                Nền tảng
              </label>
              <select
                value={platform}
                onChange={(e) =>
                  setPlatform(e.target.value as "TIKTOK" | "INSTAGRAM")
                }
                className="w-full border border-hairline bg-canvas px-2.5 py-2 font-mono text-xs text-ink"
              >
                <option value="TIKTOK">TikTok</option>
                <option value="INSTAGRAM">Instagram</option>
              </select>
            </div>
          )}

          <div className="md:col-span-2">
            <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
              {subMode === "APIFY_COMPETITOR"
                ? "Hệ số (× median)"
                : subMode === "APIFY_FB_CONFESSION"
                  ? "Min Likes"
                  : platform === "TIKTOK"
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
              Giới hạn mẫu
            </label>
            <input
              type="number"
              min={5}
              max={50}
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

        <div>
          <label className="mb-1 block font-mono text-[10px] uppercase text-ink-secondary">
            {subMode === "APIFY_FB_CONFESSION"
              ? "Danh sách link Facebook Page (mỗi dòng 1 link)"
              : subMode === "APIFY_COMPETITOR"
                ? "Danh sách @handle hoặc link kênh đối thủ (mỗi dòng 1 kênh)"
                : "Hashtag hoặc từ khóa tìm kiếm (cách nhau bằng dấu phẩy)"}
          </label>
          <textarea
            rows={2}
            value={targetsText}
            onChange={(e) => setTargetsText(e.target.value)}
            placeholder={
              subMode === "APIFY_FB_CONFESSION"
                ? "https://www.facebook.com/..."
                : subMode === "APIFY_COMPETITOR"
                  ? "@kenh_doi_thu_1\n@kenh_doi_thu_2"
                  : "tamsu, chualanh, truyentranhngan"
            }
            className="w-full border border-hairline bg-canvas p-3 font-mono text-xs text-ink"
          />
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
