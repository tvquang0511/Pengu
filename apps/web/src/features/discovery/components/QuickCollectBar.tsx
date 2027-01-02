"use client";

import { useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
import { StudioButton } from "@/shared/ui/primitives";

interface QuickCollectBarProps {
  onCollected: () => void | Promise<void>;
}

function autoDeriveTitleFromText(raw: string): string {
  const cleaned = raw.replace(/\r\n/g, "\n").trim();
  const firstLine = cleaned
    .split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  if (firstLine && firstLine.length >= 8 && firstLine.length <= 110) {
    return firstLine;
  }
  const firstSentence =
    cleaned
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?…])\s+/)
      .find((s) => s.trim().length >= 10) ?? cleaned;
  return firstSentence.length > 96
    ? `${firstSentence.slice(0, 93).trim()}...`
    : firstSentence;
}

function isYoutubeLink(url: string): boolean {
  return /(?:youtube\.com\/(?:watch|shorts|live)|youtu\.be\/)/i.test(url);
}

export function QuickCollectBar({ onCollected }: QuickCollectBarProps) {
  const toast = useToast();
  const [mode, setMode] = useState<"url" | "youtube" | "rss" | "manual">("url");
  const [rssUrl, setRssUrl] = useState("https://vnexpress.net/rss/tam-su.rss");
  const [singleUrl, setSingleUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [youtubeMode, setYoutubeMode] = useState<"comments" | "transcript">(
    "comments",
  );
  const [ytMinLikes, setYtMinLikes] = useState(20);
  const [manualTitle, setManualTitle] = useState("");
  const [manualText, setManualText] = useState("");
  const [manualSource, setManualSource] = useState("Nhập thủ công");
  const [submitting, setSubmitting] = useState(false);

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        toast.warning("Clipboard đang trống.");
        return;
      }
      setManualText(text);
      if (!manualTitle.trim()) {
        setManualTitle(autoDeriveTitleFromText(text));
      }
      toast.info("Đã dán câu chuyện từ Clipboard & tự gợi ý tiêu đề.");
    } catch (err) {
      toast.fromError(err, "Không đọc được Clipboard");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === "rss") {
        if (!rssUrl.trim()) return;
        const res = await apiClient.collectFromRss({
          feedUrl: rssUrl.trim(),
          limit: 5,
          autoScore: true,
        });
        if (res.collectedCount > 0) {
          toast.success(
            `Thu thập RSS thành công: +${res.collectedCount} bài mới`,
            `Bỏ qua ${res.skippedDuplicates} bài trùng`,
          );
          penguReact("COLLECT_DONE", { count: res.collectedCount });
        } else {
          toast.info(
            "Không có bài mới từ RSS này",
            `Bỏ qua ${res.skippedDuplicates} bài đã tồn tại`,
          );
        }
        await onCollected();
      } else if (mode === "youtube") {
        if (!youtubeUrl.trim()) return;
        const res =
          youtubeMode === "comments"
            ? await apiClient.collectFromYoutubeComments({
                videoUrlOrId: youtubeUrl.trim(),
                minLikes: Math.max(0, Number(ytMinLikes) || 20),
                minLength: 110,
                autoScore: true,
              })
            : await apiClient.collectFromYoutubeTranscript({
                videoUrlOrId: youtubeUrl.trim(),
                autoScore: true,
              });
        setYoutubeUrl("");
        if (res.collectedCount > 0) {
          toast.success(
            youtubeMode === "comments"
              ? `Đã quét bình luận MV: +${res.collectedCount} chuyện mới`
              : `Đã bóc phụ đề Radio/Podcast: +${res.collectedCount} bài mới`,
            `Bỏ qua ${res.skippedDuplicates} bài trùng`,
          );
          penguReact("COLLECT_DONE", { count: res.collectedCount });
        } else {
          toast.info(
            "Không có bài mới từ video YouTube này",
            `Bỏ qua ${res.skippedDuplicates} bài đã tồn tại`,
          );
        }
        await onCollected();
      } else if (mode === "url") {
        const urls = singleUrl
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter(Boolean);
        if (urls.length === 0) return;

        // Smart routing: if user pasted a YouTube link into Link bài viết, offer/auto-route cleanly
        if (urls.length === 1 && isYoutubeLink(urls[0])) {
          const res = await apiClient.collectFromYoutubeTranscript({
            videoUrlOrId: urls[0],
            autoScore: true,
          });
          setSingleUrl("");
          toast.success(
            `Nhận diện link YouTube → Đã bóc phụ đề: +${res.collectedCount} bài mới`,
          );
          if (res.collectedCount > 0) {
            penguReact("COLLECT_DONE", { count: res.collectedCount });
          }
          await onCollected();
          return;
        }

        const res = await apiClient.collectFromUrls({
          urls,
          sourceName: "Thu thập nhanh theo Link",
          autoScore: true,
        });
        setSingleUrl("");
        if (res.collectedCount > 0) {
          toast.success(
            `Đã bóc bài thành công: +${res.collectedCount} bài mới`,
            `Bỏ qua ${res.skippedDuplicates} bài trùng`,
          );
          penguReact("COLLECT_DONE", { count: res.collectedCount });
        } else {
          toast.warning(
            "Không thêm được bài mới",
            `Bỏ qua ${res.skippedDuplicates} bài trùng`,
          );
        }
        await onCollected();
      } else {
        if (!manualText.trim()) return;
        const resolvedTitle =
          manualTitle.trim() || autoDeriveTitleFromText(manualText);
        await apiClient.createManualCandidate({
          title: resolvedTitle,
          originalText: manualText.trim(),
          sourceName: manualSource.trim() || "Nhập thủ công",
          category: "tinh-yeu",
          autoScore: true,
        });
        setManualTitle("");
        setManualText("");
        toast.success(
          "Đã lưu câu chuyện vào Hộp duyệt",
          "Bài viết đang được AI chấm điểm tự động.",
        );
        penguReact("COLLECT_DONE", { count: 1 });
        await onCollected();
      }
    } catch (err) {
      toast.fromError(err, "Thu thập thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="sc-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Thu thập nhanh</h2>
        <span className="font-mono text-[11px] text-ink-muted">
          TỰ ĐỘNG KHỬ TRÙNG &amp; CHẤM ĐIỂM AI
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-5 border-b border-hairline">
        {[
          { key: "url", label: "Link bài viết" },
          { key: "youtube", label: "YouTube MV / Radio" },
          { key: "rss", label: "Quét thử RSS" },
          { key: "manual", label: "+ Dán truyện nhanh" },
        ].map((tab) => {
          const active = mode === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={active}
              onClick={() => setMode(tab.key as typeof mode)}
              className={`-mb-px min-h-11 border-b-2 px-1 transition ${
                active
                  ? "border-vermilion font-semibold text-ink"
                  : "border-transparent text-ink-secondary hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="mt-3 flex flex-wrap items-start gap-2"
      >
        {mode === "url" && (
          <>
            <input
              type="text"
              value={singleUrl}
              onChange={(e) => setSingleUrl(e.target.value)}
              placeholder="Dán 1 hoặc nhiều link bài báo / blog (cách nhau bằng dấu phẩy)"
              className="min-w-0 grow basis-56 font-mono"
            />
            <StudioButton
              type="submit"
              variant="secondary"
              disabled={submitting || !singleUrl.trim()}
            >
              {submitting ? "Đang bóc bài..." : "Bóc toàn văn"}
            </StudioButton>
          </>
        )}

        {mode === "youtube" && (
          <>
            <select
              value={youtubeMode}
              onChange={(e) =>
                setYoutubeMode(e.target.value as "comments" | "transcript")
              }
              aria-label="Chế độ quét YouTube"
              className="font-mono"
            >
              <option value="comments">Bình luận MV nhạc buồn</option>
              <option value="transcript">Phụ đề Blog Radio / Podcast</option>
            </select>
            <input
              type="text"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="Dán link YouTube (youtube.com/watch?v=... hoặc youtu.be/...)"
              className="min-w-0 grow basis-52 font-mono"
            />
            {youtubeMode === "comments" && (
              <input
                type="number"
                min={0}
                value={ytMinLikes}
                onChange={(e) => setYtMinLikes(Number(e.target.value))}
                title="Số lượt Like tối thiểu của bình luận"
                placeholder="Min likes"
                className="w-24 font-mono"
              />
            )}
            <StudioButton
              type="submit"
              variant="secondary"
              disabled={submitting || !youtubeUrl.trim()}
            >
              {submitting
                ? "Đang quét YouTube..."
                : youtubeMode === "comments"
                  ? "Hút bình luận MV"
                  : "Bóc phụ đề Radio"}
            </StudioButton>
          </>
        )}

        {mode === "rss" && (
          <>
            <input
              type="url"
              value={rssUrl}
              onChange={(e) => setRssUrl(e.target.value)}
              placeholder="https://vnexpress.net/rss/tam-su.rss"
              className="min-w-0 grow basis-56 font-mono"
            />
            <StudioButton
              type="submit"
              variant="secondary"
              disabled={submitting || !rssUrl.trim()}
            >
              {submitting ? "Đang đọc RSS..." : "Thử đọc RSS"}
            </StudioButton>
          </>
        )}

        {mode === "manual" && (
          <div className="grid w-full gap-3">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Tiêu đề (để trống sẽ tự trích từ dòng đầu)..."
                className="min-w-[240px] flex-1"
              />
              <input
                type="text"
                value={manualSource}
                onChange={(e) => setManualSource(e.target.value)}
                placeholder="Nguồn (VD: Facebook Confession...)"
                className="w-56"
              />
              <StudioButton
                type="button"
                variant="secondary"
                onClick={() => void handlePasteClipboard()}
              >
                Dán từ Clipboard
              </StudioButton>
            </div>
            <textarea
              rows={4}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Dán toàn văn câu chuyện (tối thiểu 20 ký tự)..."
              className="w-full"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs text-ink-secondary">
                {manualText.trim().length.toLocaleString("vi-VN")} KÝ TỰ
              </span>
              <StudioButton
                type="submit"
                disabled={submitting || manualText.trim().length < 20}
              >
                {submitting ? "Đang lưu..." : "Thêm vào hộp duyệt"}
              </StudioButton>
            </div>
          </div>
        )}
      </form>
    </section>
  );
}
