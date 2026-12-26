"use client";

import { useMemo, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { StudioButton } from "@/shared/ui/primitives";
import { StudioDrawer } from "../shared/StudioDrawer";
import type { DiscoveryRunLogEntry } from "../header/RunActivityDrawer";

interface UniversalQuickCaptureDrawerProps {
  open: boolean;
  onClose: () => void;
  onCollected: () => void | Promise<void>;
  onLogRun?: (entry: Omit<DiscoveryRunLogEntry, "id" | "timestamp">) => void;
}

type DetectedKind = "empty" | "youtube" | "rss" | "url" | "text";

function detectInputKind(raw: string): DetectedKind {
  const trimmed = raw.trim();
  if (!trimmed) return "empty";
  const firstLine = trimmed.split(/\r?\n/)[0]?.trim() ?? "";
  const isUrlLike = /^https?:\/\/\S+$/i.test(firstLine);
  if (isUrlLike) {
    if (/(?:youtube\.com\/(?:watch|shorts|live)|youtu\.be\/)/i.test(firstLine)) {
      return "youtube";
    }
    if (/(?:\.rss|\.xml|\/rss(?:\/|$)|\/feed(?:\/|$))/i.test(firstLine)) {
      return "rss";
    }
    return "url";
  }
  return "text";
}

function autoDeriveTitle(raw: string): string {
  const cleaned = raw.replace(/\r\n/g, "\n").trim();
  const firstLine = cleaned
    .split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  if (firstLine && firstLine.length >= 8 && firstLine.length <= 105) {
    return firstLine;
  }
  const sentence =
    cleaned
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?…])\s+/)
      .find((s) => s.trim().length >= 10) ?? cleaned;
  return sentence.length > 96 ? `${sentence.slice(0, 93).trim()}...` : sentence;
}

export function UniversalQuickCaptureDrawer({
  open,
  onClose,
  onCollected,
  onLogRun,
}: UniversalQuickCaptureDrawerProps) {
  const toast = useToast();
  const [rawInput, setRawInput] = useState("");
  const [youtubeMode, setYoutubeMode] = useState<"comments" | "transcript">(
    "comments",
  );
  const [ytMinLikes, setYtMinLikes] = useState(15);
  const [rssLimit, setRssLimit] = useState(5);
  const [manualTitle, setManualTitle] = useState("");
  const [manualSource, setManualSource] = useState("Nhập nhanh");
  const [submitting, setSubmitting] = useState(false);

  const detected = useMemo(() => detectInputKind(rawInput), [rawInput]);

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        toast.warning("Clipboard đang trống.");
        return;
      }
      setRawInput(text);
      if (detectInputKind(text) === "text" && !manualTitle.trim()) {
        setManualTitle(autoDeriveTitle(text));
      }
      toast.info("Đã dán nội dung từ Clipboard.");
    } catch (err) {
      toast.fromError(err, "Không đọc được Clipboard");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = rawInput.trim();
    if (!value) return;

    setSubmitting(true);
    try {
      if (detected === "youtube") {
        const res =
          youtubeMode === "comments"
            ? await apiClient.collectFromYoutubeComments({
                videoUrlOrId: value,
                minLikes: Math.max(0, Number(ytMinLikes) || 0),
                minLength: 100,
                autoScore: true,
              })
            : await apiClient.collectFromYoutubeTranscript({
                videoUrlOrId: value,
                autoScore: true,
              });
        onLogRun?.({
          channel: youtubeMode === "comments" ? "YOUTUBE MV" : "YOUTUBE RADIO",
          sourceName: "Nhập nhanh YouTube",
          status: "OK",
          collectedCount: res.collectedCount,
          skippedDuplicates: res.skippedDuplicates,
        });
        toast.success(
          youtubeMode === "comments"
            ? `Đã quét bình luận MV: +${res.collectedCount} chuyện mới`
            : `Đã bóc phụ đề Radio: +${res.collectedCount} bài mới`,
          `Bỏ qua ${res.skippedDuplicates} bài trùng`,
        );
        if (res.collectedCount > 0) {
          penguReact("COLLECT_DONE", { count: res.collectedCount });
        }
      } else if (detected === "rss") {
        const res = await apiClient.collectFromRss({
          feedUrl: value,
          limit: rssLimit,
          autoScore: true,
        });
        onLogRun?.({
          channel: "RSS",
          sourceName: value,
          status: "OK",
          collectedCount: res.collectedCount,
          skippedDuplicates: res.skippedDuplicates,
        });
        toast.success(
          `Quét RSS thành công: +${res.collectedCount} bài mới`,
          `Bỏ qua ${res.skippedDuplicates} bài trùng`,
        );
        if (res.collectedCount > 0) {
          penguReact("COLLECT_DONE", { count: res.collectedCount });
        }
      } else if (detected === "url") {
        const urls = value
          .split(/\r?\n/)
          .map((u) => u.trim())
          .filter((u) => /^https?:\/\//i.test(u));
        const res = await apiClient.collectFromUrls({
          urls,
          autoScore: true,
        });
        onLogRun?.({
          channel: "URL",
          sourceName: urls[0] ?? "Link bài viết",
          status: "OK",
          collectedCount: res.collectedCount,
          skippedDuplicates: res.skippedDuplicates,
        });
        toast.success(
          `Đã bóc bài từ link: +${res.collectedCount} bài mới`,
          `Bỏ qua ${res.skippedDuplicates} bài trùng`,
        );
        if (res.collectedCount > 0) {
          penguReact("COLLECT_DONE", { count: res.collectedCount });
        }
      } else {
        const title = manualTitle.trim() || autoDeriveTitle(value);
        await apiClient.createManualCandidate({
          title,
          originalText: value,
          sourceName: manualSource.trim() || "Nhập nhanh",
          autoScore: true,
        });
        onLogRun?.({
          channel: "MANUAL",
          sourceName: title,
          status: "OK",
          collectedCount: 1,
          skippedDuplicates: 0,
        });
        toast.success("Đã đẩy câu chuyện vào Hộp duyệt", "AI đang tự động chấm điểm");
        penguReact("COLLECT_DONE", { count: 1 });
      }

      setRawInput("");
      setManualTitle("");
      await onCollected();
      onClose();
    } catch (err) {
      onLogRun?.({
        channel: detected.toUpperCase(),
        sourceName: "Nhập nhanh",
        status: "ERROR",
        collectedCount: 0,
        skippedDuplicates: 0,
        message: err instanceof Error ? err.message : "Lỗi thu thập",
      });
      toast.fromError(err, "Thu thập nhanh thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  const badgeLabel: Record<DetectedKind, string> = {
    empty: "CHỜ NHẬP LIỆU",
    youtube: "NHẬN DIỆN: LINK YOUTUBE",
    rss: "NHẬN DIỆN: RSS FEED",
    url: "NHẬN DIỆN: LINK BÀI VIẾT",
    text: "NHẬN DIỆN: VĂN BẢN THỦ CÔNG",
  };

  return (
    <StudioDrawer
      open={open}
      onClose={onClose}
      eyebrow="QUICK CAPTURE"
      eyebrowIndex="01"
      title="Nhập nhanh 1 lần"
      subtitle="Dán bất kỳ link YouTube, RSS, bài báo, hoặc đoạn tâm sự nào — hệ thống tự nhận diện và đẩy thẳng vào Hộp duyệt."
      footer={
        <>
          <StudioButton variant="secondary" size="sm" onClick={onClose}>
            Hủy
          </StudioButton>
          <StudioButton
            size="sm"
            disabled={submitting || detected === "empty"}
            onClick={(e) => void handleSubmit(e)}
          >
            {submitting
              ? "Đang xử lý..."
              : detected === "youtube"
                ? youtubeMode === "comments"
                  ? "Quét bình luận MV"
                  : "Bóc phụ đề Radio"
                : detected === "rss"
                  ? "Quét RSS ngay"
                  : detected === "url"
                    ? "Bóc nội dung bài"
                    : "Đẩy vào Hộp duyệt"}
          </StudioButton>
        </>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`border px-2 py-0.5 font-mono text-[11px] font-semibold ${
              detected === "empty"
                ? "border-hairline bg-elevated text-ink-secondary"
                : "border-vermilion/50 bg-vermilion-soft text-vermilion"
            }`}
          >
            {badgeLabel[detected]}
          </span>
          <button
            type="button"
            onClick={() => void handlePasteClipboard()}
            className="border border-hairline bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-secondary transition hover:border-line-strong hover:text-ink"
          >
            Dán từ Clipboard
          </button>
        </div>

        <div>
          <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
            Link hoặc nội dung câu chuyện
          </label>
          <textarea
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            rows={detected === "text" ? 8 : 4}
            placeholder={
              "Dán 1 trong các dạng sau:\n• Link MV/Radio YouTube (https://youtube.com/watch?v=...)\n• Link báo mạng / Spiderum / Confession\n• Link RSS Feed (.rss / .xml)\n• Hoặc dán trực tiếp đoạn tâm sự dài..."
            }
            className="w-full border border-hairline bg-canvas p-3 text-sm text-ink placeholder:text-ink-muted focus:border-line-strong focus:outline-none"
          />
        </div>

        {/* Contextual options based on detected input */}
        {detected === "youtube" && (
          <div className="space-y-3 border border-hairline bg-elevated/40 p-4">
            <span className="block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
              Chọn chế độ quét YouTube
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setYoutubeMode("comments")}
                className={`border px-3 py-2.5 text-left transition ${
                  youtubeMode === "comments"
                    ? "border-vermilion bg-surface text-ink"
                    : "border-hairline bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                <strong className="block text-xs font-semibold">
                  Bình luận MV
                </strong>
                <span className="mt-0.5 block text-[11px] text-ink-secondary">
                  Hút comment tâm sự nhiều like
                </span>
              </button>
              <button
                type="button"
                onClick={() => setYoutubeMode("transcript")}
                className={`border px-3 py-2.5 text-left transition ${
                  youtubeMode === "transcript"
                    ? "border-vermilion bg-surface text-ink"
                    : "border-hairline bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                <strong className="block text-xs font-semibold">
                  Phụ đề Radio / Podcast
                </strong>
                <span className="mt-0.5 block text-[11px] text-ink-secondary">
                  Bóc CC miễn phí, không cần key
                </span>
              </button>
            </div>

            {youtubeMode === "comments" && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="text-xs text-ink-secondary">
                  Lượt thích tối thiểu (Min Likes)
                </label>
                <div className="flex items-center gap-1.5">
                  {[5, 15, 30].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setYtMinLikes(preset)}
                      className={`border px-2 py-1 font-mono text-[11px] ${
                        ytMinLikes === preset
                          ? "border-vermilion text-vermilion"
                          : "border-hairline text-ink-secondary"
                      }`}
                    >
                      {preset}+
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0}
                    value={ytMinLikes}
                    onChange={(e) => setYtMinLikes(Number(e.target.value))}
                    className="w-16 border border-hairline bg-surface px-2 py-1 font-mono text-xs text-ink"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {detected === "rss" && (
          <div className="flex items-center justify-between gap-3 border border-hairline bg-elevated/40 p-4">
            <label className="text-xs text-ink-secondary">
              Số bài tối đa lấy trong lần quét này
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={rssLimit}
              onChange={(e) => setRssLimit(Number(e.target.value))}
              className="w-20 border border-hairline bg-surface px-2.5 py-1 font-mono text-xs text-ink"
            />
          </div>
        )}

        {detected === "text" && (
          <div className="space-y-3 border border-hairline bg-elevated/40 p-4">
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
                Tiêu đề (để trống sẽ tự rút từ câu đầu)
              </label>
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder={autoDeriveTitle(rawInput)}
                className="w-full border border-hairline bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
                Nhãn nguồn
              </label>
              <input
                type="text"
                value={manualSource}
                onChange={(e) => setManualSource(e.target.value)}
                className="w-full border border-hairline bg-surface px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>
        )}
      </form>
    </StudioDrawer>
  );
}
