"use client";

import { useCallback, useEffect, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import type { ViralTrendBriefDto } from "@/features/discovery/types";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface ViralTrendRadarPanelProps {
  refreshSignal?: number;
  onStoryGenerated?: () => void | Promise<void>;
}

function formatCompact(n?: number): string {
  if (!n || n <= 0) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function ViralTrendRadarPanel({
  refreshSignal = 0,
  onStoryGenerated,
}: ViralTrendRadarPanelProps) {
  const toast = useToast();
  const [trends, setTrends] = useState<ViralTrendBriefDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [platformFilter, setPlatformFilter] = useState("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [customNotes, setCustomNotes] = useState<Record<string, string>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadTrends = useCallback(async () => {
    try {
      const data = await apiClient.getViralTrends({
        platform: platformFilter,
      });
      setTrends(data);
    } catch {
      // Quietly ignore if DB migration hasn't run yet
      setTrends([]);
    } finally {
      setLoading(false);
    }
  }, [platformFilter]);

  useEffect(() => {
    void loadTrends();
  }, [loadTrends, refreshSignal]);

  const handleGenerateStory = async (trend: ViralTrendBriefDto) => {
    setBusyId(trend.id);
    try {
      const res = await apiClient.generateStoryFromTrend(trend.id, {
        customNote: customNotes[trend.id]?.trim() || undefined,
        autoScore: true,
      });
      toast.success(
        `Đã sáng tạo Story mới từ Trend "${trend.topicTitle.slice(0, 50)}".`,
        "Truyện gốc mới 100% đã vào Discovery Inbox và đang được AI chấm điểm.",
      );
      penguReact("SEED_GENERATED", { count: res.collectedCount || 1 });
      await loadTrends();
      await onStoryGenerated?.();
    } catch (err) {
      toast.fromError(err, "Sáng tạo Story từ Trend thất bại");
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyPrompt = async (trend: ViralTrendBriefDto) => {
    setBusyId(trend.id);
    try {
      const res = await apiClient.buildTrendRemixPrompt(
        trend.id,
        customNotes[trend.id]?.trim() || undefined,
      );
      await navigator.clipboard.writeText(res.prompt);
      toast.success(
        "Đã copy Prompt Remix vào clipboard.",
        "Dán vào ChatGPT / Gemini Web để sáng tác truyện mới theo Trend này.",
      );
    } catch (err) {
      toast.fromError(err, "Không copy được Prompt Remix");
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (trend: ViralTrendBriefDto) => {
    setBusyId(trend.id);
    try {
      await apiClient.updateViralTrendStatus(trend.id, "ARCHIVED");
      setTrends((prev) => prev.filter((t) => t.id !== trend.id));
      toast.info("Đã lưu trữ Trend Brief.");
    } catch (err) {
      toast.fromError(err, "Không thể lưu trữ Trend");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="sc-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <EyebrowLabel index="APIFY RADAR">XU HƯỚNG VIRAL MXH</EyebrowLabel>
          <h2 className="mt-1">Trend &amp; Hook Radar (TikTok · Instagram)</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            aria-label="Lọc trend theo nền tảng"
            className="min-h-11 border border-hairline bg-canvas px-3 font-mono text-xs text-ink"
          >
            <option value="ALL">Mọi nền tảng</option>
            <option value="TIKTOK">TikTok</option>
            <option value="INSTAGRAM">Instagram</option>
            <option value="FACEBOOK">Facebook</option>
          </select>
          <StudioButton
            variant="secondary"
            size="sm"
            onClick={() => void loadTrends()}
          >
            Làm mới
          </StudioButton>
        </div>
      </div>

      {loading ? (
        <p className="mt-4 font-mono text-xs text-ink-secondary">
          Đang tải bản tin xu hướng...
        </p>
      ) : trends.length === 0 ? (
        <div className="mt-4 border-t border-hairline pt-4 text-sm text-ink-secondary">
          Chưa có bản tin Trend nào. Hãy thêm 1 nguồn{" "}
          <strong className="text-ink">Apify · TikTok/IG Radar</strong> ở mục{" "}
          <em>Nguồn đã lưu</em> phía trên → bấm <strong>Chạy Apify</strong> →
          sau ~45 giây bấm <strong>Đồng bộ kết quả</strong> (hoặc nhận tự động
          qua Webhook trên Render).
        </div>
      ) : (
        <div className="mt-4 grid gap-3 border-t border-hairline pt-4 md:grid-cols-2">
          {trends.map((trend) => {
            const hooks = Array.isArray(trend.hookTemplates)
              ? trend.hookTemplates
              : [];
            const motifs = Array.isArray(trend.visualMotifs)
              ? trend.visualMotifs
              : [];
            const samplePosts = trend.viralMetrics?.samplePosts ?? [];
            const isBusy = busyId === trend.id;
            const isExpanded = expandedId === trend.id;

            return (
              <article
                key={trend.id}
                className="grid content-between gap-3 border border-hairline bg-canvas p-4"
              >
                <div className="grid gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
                    <div className="flex items-center gap-2">
                      <span className="border border-hairline px-2 py-0.5 text-ink">
                        {trend.platform}
                      </span>
                      <span>
                        {trend.recommendedVisualMode === "SYMBOLIC_ABSTRACT"
                          ? "Doodle Trừu tượng"
                          : "Truyện khóa nhân vật"}
                      </span>
                    </div>
                    <span>
                      TB {formatCompact(trend.viralMetrics?.avgViews)} views ·
                      Top {formatCompact(trend.viralMetrics?.topShareCount)}{" "}
                      shares
                    </span>
                  </div>

                  <h3 className="text-base font-bold leading-snug text-ink">
                    {trend.topicTitle}
                  </h3>

                  <p className="text-sm leading-relaxed text-ink-secondary">
                    {trend.emotionalCore}
                  </p>

                  {hooks.length > 0 && (
                    <div className="border-t border-hairline pt-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                        MẪU HOOK SLIDE 1
                      </span>
                      <ul className="mt-1 space-y-1 text-xs text-ink">
                        {hooks.slice(0, 3).map((hook, i) => (
                          <li key={i}>• {hook}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {motifs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {motifs.slice(0, 4).map((m, i) => (
                        <span
                          key={i}
                          className="border border-hairline px-2 py-0.5 text-[11px] text-ink-secondary"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  )}

                  {samplePosts.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : trend.id)
                        }
                        className="font-mono text-[11px] text-ink-secondary underline hover:text-vermilion"
                      >
                        {isExpanded
                          ? "Ẩn bài mẫu viral"
                          : `Xem ${samplePosts.length} bài mẫu đang viral`}
                      </button>
                      {isExpanded && (
                        <ul className="mt-2 space-y-1.5 border-t border-hairline pt-2 text-xs text-ink-secondary">
                          {samplePosts.map((sp, idx) => (
                            <li key={idx} className="break-words">
                              {sp.url ? (
                                <a
                                  href={sp.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-ink underline hover:text-vermilion"
                                >
                                  {sp.snippet || sp.url}
                                </a>
                              ) : (
                                <span>{sp.snippet}</span>
                              )}{" "}
                              <span className="font-mono text-[10px]">
                                ({formatCompact(sp.views)}v /{" "}
                                {formatCompact(sp.shares)}s)
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid gap-2 border-t border-hairline pt-3">
                  <input
                    type="text"
                    value={customNotes[trend.id] ?? ""}
                    onChange={(e) =>
                      setCustomNotes((prev) => ({
                        ...prev,
                        [trend.id]: e.target.value,
                      }))
                    }
                    placeholder="Ghi chú riêng khi remix (tùy chọn)..."
                    className="w-full text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <StudioButton
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleGenerateStory(trend)}
                    >
                      {isBusy
                        ? "Đang viết..."
                        : `Viết Story từ Trend${trend.generatedCount > 0 ? ` (${trend.generatedCount})` : ""}`}
                    </StudioButton>
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleCopyPrompt(trend)}
                    >
                      Copy Prompt Remix
                    </StudioButton>
                    <StudioButton
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleArchive(trend)}
                    >
                      Lưu trữ
                    </StudioButton>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
