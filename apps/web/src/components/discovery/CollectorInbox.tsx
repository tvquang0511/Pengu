"use client";

import { useMemo, useState } from "react";
import type { StoryResponseDto } from "@storycanvas/contracts";
import { apiClient } from "@/lib/api";

interface CollectorInboxProps {
  candidates: StoryResponseDto[];
  loading: boolean;
  onRefresh: () => void | Promise<void>;
  onActionDone: (message: string) => void | Promise<void>;
}

export function CollectorInbox({
  candidates,
  loading,
  onRefresh,
  onActionDone,
}: CollectorInboxProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [decisionFilter, setDecisionFilter] = useState("ALL");
  const [minScore, setMinScore] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const availableSources = useMemo(() => {
    const names = new Set<string>();
    for (const item of candidates) {
      const disc = (item.metadata as Record<string, any> | undefined)?.discovery;
      const name = disc?.sourceName || item.sourceTitle;
      if (name) names.add(String(name));
    }
    return Array.from(names).sort();
  }, [candidates]);

  const filtered = useMemo(() => {
    return candidates.filter((item) => {
      const disc = (item.metadata as Record<string, any> | undefined)?.discovery;
      const sourceName = disc?.sourceName || item.sourceTitle || "";
      const decision = disc?.decision || "PENDING";
      const overall = Number(disc?.score?.overallScore ?? 0);

      if (sourceFilter !== "ALL" && sourceName !== sourceFilter) return false;
      if (decisionFilter !== "ALL" && decision !== decisionFilter) return false;
      if (minScore > 0 && overall < minScore) return false;

      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${item.title} ${item.originalText ?? ""} ${sourceName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [candidates, sourceFilter, decisionFilter, minScore, search]);

  const activeStory =
    filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? null;

  const activeDisc = (activeStory?.metadata as Record<string, any> | undefined)
    ?.discovery;

  const handleScore = async (storyId: string) => {
    setBusyId(storyId);
    try {
      await apiClient.scoreCandidate(storyId);
      await onActionDone("Đã đẩy bài vào hàng đợi AI chấm điểm.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDecision = async (
    storyId: string,
    decision: "APPROVED" | "REJECTED",
    autoAdapt: boolean,
  ) => {
    setBusyId(storyId);
    try {
      await apiClient.decideCandidate(storyId, { decision, autoAdapt });
      await onActionDone(
        decision === "APPROVED"
          ? "Đã duyệt bài và chuyển sang Công đoạn 2 (Xưởng Comic)."
          : "Đã loại bỏ bài khỏi danh sách chờ.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 p-4 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tiêu đề hoặc nội dung..."
            className="w-56 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          />
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="ALL">Tất cả nguồn ({candidates.length})</option>
            {availableSources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
          <select
            value={decisionFilter}
            onChange={(e) => setDecisionFilter(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="PENDING">Chờ duyệt (PENDING)</option>
            <option value="APPROVED">Đã duyệt (APPROVED)</option>
            <option value="REJECTED">Đã loại (REJECTED)</option>
          </select>
          <select
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value={0}>Mọi điểm AI</option>
            <option value={60}>Điểm &gt;= 60</option>
            <option value={75}>Điểm &gt;= 75</option>
            <option value={85}>Điểm &gt;= 85</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          Làm mới ({filtered.length})
        </button>
      </div>

      {/* 2-Column Master-Detail Layout */}
      {loading ? (
        <div className="p-8 text-center text-xs text-zinc-500">
          Đang tải dữ liệu thu thập...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center text-xs text-zinc-500">
          Chưa có bài viết nào khớp bộ lọc. Hãy bấm <strong>Quét tất cả nguồn đang bật</strong> ở trên để kéo bài mới.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Story List */}
          <div className="max-h-[680px] divide-y divide-zinc-100 overflow-y-auto border-b border-zinc-100 lg:col-span-5 lg:border-r lg:border-b-0 dark:divide-zinc-800 dark:border-zinc-800">
            {filtered.map((story) => {
              const disc = (story.metadata as Record<string, any> | undefined)
                ?.discovery;
              const score = disc?.score?.overallScore;
              const decision = disc?.decision ?? "PENDING";
              const isSelected = activeStory?.id === story.id;
              const charLen = story.originalText?.length ?? 0;

              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => setSelectedId(story.id)}
                  className={`w-full p-4 text-left transition ${
                    isSelected
                      ? "bg-indigo-50/70 dark:bg-indigo-950/40"
                      : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="line-clamp-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {story.title}
                    </h4>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        typeof score === "number"
                          ? score >= 75
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                          : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                      }`}
                    >
                      {typeof score === "number" ? `${score}đ` : disc?.scoringStatus ?? "IDLE"}
                    </span>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
                    {story.originalText}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                    <span className="font-medium text-indigo-700 dark:text-indigo-300">
                      {disc?.sourceName ?? story.sourceTitle ?? "Nguồn"}
                    </span>
                    <span>•</span>
                    <span>{charLen.toLocaleString("vi-VN")} ký tự</span>
                    {disc?.extractor && (
                      <>
                        <span>•</span>
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] dark:bg-zinc-800">
                          {disc.extractor}
                        </span>
                      </>
                    )}
                    <span
                      className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        decision === "APPROVED"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                          : decision === "REJECTED"
                            ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                            : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {decision}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: Full Article Reader & Inspector */}
          <div className="max-h-[680px] overflow-y-auto p-6 lg:col-span-7">
            {activeStory && (
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-4 dark:border-zinc-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {activeDisc?.sourceName ?? activeStory.sourceTitle}
                      </span>
                      <span>•</span>
                      <span>
                        {(activeStory.originalText?.length ?? 0).toLocaleString(
                          "vi-VN",
                        )}{" "}
                        ký tự
                      </span>
                      {activeDisc?.extractor && (
                        <>
                          <span>•</span>
                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Bóc bằng: {activeDisc.extractor}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-zinc-900 dark:text-zinc-100">
                      {activeStory.title}
                    </h3>
                    {activeStory.sourceUrl && (
                      <a
                        href={activeStory.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Mở bài viết gốc ↗
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === activeStory.id}
                      onClick={() => void handleScore(activeStory.id)}
                      className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      Chấm điểm lại
                    </button>
                    <button
                      type="button"
                      disabled={busyId === activeStory.id}
                      onClick={() =>
                        void handleDecision(activeStory.id, "REJECTED", false)
                      }
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                    >
                      Bỏ qua
                    </button>
                    <button
                      type="button"
                      disabled={busyId === activeStory.id}
                      onClick={() =>
                        void handleDecision(activeStory.id, "APPROVED", true)
                      }
                      className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Duyệt &amp; Chuyển sang Biên kịch
                    </button>
                  </div>
                </div>

                {/* AI Score Breakdown */}
                {activeDisc?.score && (
                  <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div className="rounded-lg bg-white p-2 dark:bg-zinc-900">
                        <div className="text-[11px] text-zinc-500">Tổng điểm</div>
                        <div className="text-base font-bold text-indigo-600 dark:text-indigo-400">
                          {activeDisc.score.overallScore}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white p-2 dark:bg-zinc-900">
                        <div className="text-[11px] text-zinc-500">Hook</div>
                        <div className="text-base font-bold">
                          {activeDisc.score.hookScore}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white p-2 dark:bg-zinc-900">
                        <div className="text-[11px] text-zinc-500">Hình ảnh</div>
                        <div className="text-base font-bold">
                          {activeDisc.score.visualScore}
                        </div>
                      </div>
                      <div className="rounded-lg bg-white p-2 dark:bg-zinc-900">
                        <div className="text-[11px] text-zinc-500">Cảm xúc</div>
                        <div className="text-base font-bold">
                          {activeDisc.score.emotionScore}
                        </div>
                      </div>
                    </div>
                    {activeDisc.score.reasoning && (
                      <p className="mt-3 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                        <strong>Nhận xét AI:</strong> {activeDisc.score.reasoning}
                      </p>
                    )}
                    {Array.isArray(activeDisc.score.tags) &&
                      activeDisc.score.tags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {activeDisc.score.tags.map((tag: string) => (
                            <span
                              key={tag}
                              className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                  </div>
                )}

                {/* Full Extracted Content */}
                <div className="mt-5">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Nội dung câu chuyện đã bóc tách (originalText)
                  </h4>
                  <div className="mt-2 whitespace-pre-line rounded-xl border border-zinc-200 bg-white p-4 text-sm leading-7 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
                    {activeStory.originalText}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
