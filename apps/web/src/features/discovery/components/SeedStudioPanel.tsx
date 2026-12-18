"use client";

import { useEffect, useState } from "react";
import { penguReact } from "@/brand/events/pengu-bus";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface MotifItem {
  id: string;
  label: string;
  description: string;
}

interface SeedStudioPanelProps {
  defaultOpen?: boolean;
  onGenerated?: () => void | Promise<void>;
}

export function SeedStudioPanel({
  defaultOpen = false,
  onGenerated,
}: SeedStudioPanelProps) {
  const toast = useToast();
  const [open, setOpen] = useState(defaultOpen);
  const [catalog, setCatalog] = useState<{
    characterPairs: MotifItem[];
    adversities: MotifItem[];
    visualAnchors: MotifItem[];
    endingTones: MotifItem[];
  } | null>(null);

  const [characterPairId, setCharacterPairId] = useState("");
  const [adversityId, setAdversityId] = useState("");
  const [visualAnchorId, setVisualAnchorId] = useState("");
  const [endingToneId, setEndingToneId] = useState("");
  const [customNote, setCustomNote] = useState("");
  const [count, setCount] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [copyingPrompt, setCopyingPrompt] = useState(false);

  useEffect(() => {
    if (!open || catalog) return;
    apiClient
      .getSeedMatrix()
      .then((data) => setCatalog(data))
      .catch((err) => toast.fromError(err, "Không tải được Ngân hàng Motif"));
  }, [open, catalog, toast]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await apiClient.generateFromSeeds({
        count,
        characterPairId: characterPairId || undefined,
        adversityId: adversityId || undefined,
        visualAnchorId: visualAnchorId || undefined,
        endingToneId: endingToneId || undefined,
        customNote: customNote.trim() || undefined,
        autoScore: true,
      });
      toast.success(
        `Đã sáng tạo +${res.collectedCount} câu chuyện từ Ngân hàng Motif.`,
        "Truyện đã vào Inbox và đang được AI chấm điểm.",
      );
      penguReact("SEED_GENERATED", { count: res.collectedCount });
      await onGenerated?.();
    } catch (err) {
      toast.fromError(err, "Sáng tạo truyện từ Motif thất bại");
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyPrompt = async () => {
    setCopyingPrompt(true);
    try {
      const res = await apiClient.buildSeedPrompt({
        characterPairId: characterPairId || undefined,
        adversityId: adversityId || undefined,
        visualAnchorId: visualAnchorId || undefined,
        endingToneId: endingToneId || undefined,
        customNote: customNote.trim() || undefined,
      });
      await navigator.clipboard.writeText(res.prompt);
      toast.success(
        "Đã copy Prompt Seed vào clipboard.",
        `Tổ hợp: ${res.seed.characterPair.label} · ${res.seed.visualAnchor.label}`,
      );
    } catch (err) {
      toast.fromError(err, "Không thể tạo prompt seed");
    } finally {
      setCopyingPrompt(false);
    }
  };

  return (
    <section className="sc-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <EyebrowLabel index="SEED STUDIO">NGÂN HÀNG MOTIF</EyebrowLabel>
          <h2 className="mt-1">Sáng tạo truyện từ công thức 4 trục</h2>
        </div>
        <StudioButton
          variant="secondary"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Thu gọn" : "Mở Seed Studio"}
        </StudioButton>
      </div>

      {open && (
        <div className="mt-4 grid gap-3 border-t border-hairline pt-4">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>01 · Cặp nhân vật & hoàn cảnh</span>
              <select
                value={characterPairId}
                onChange={(e) => setCharacterPairId(e.target.value)}
                className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
              >
                <option value="">Ngẫu nhiên (không trùng cũ)</option>
                {catalog?.characterPairs.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>02 · Nghịch cảnh / nút thắt</span>
              <select
                value={adversityId}
                onChange={(e) => setAdversityId(e.target.value)}
                className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
              >
                <option value="">Ngẫu nhiên (không trùng cũ)</option>
                {catalog?.adversities.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>03 · Vật kỷ niệm / chi tiết thị giác</span>
              <select
                value={visualAnchorId}
                onChange={(e) => setVisualAnchorId(e.target.value)}
                className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
              >
                <option value="">Ngẫu nhiên (không trùng cũ)</option>
                {catalog?.visualAnchors.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid gap-1.5 text-xs text-ink-secondary">
              <span>04 · Dư âm cái kết</span>
              <select
                value={endingToneId}
                onChange={(e) => setEndingToneId(e.target.value)}
                className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion"
              >
                <option value="">Ngẫu nhiên</option>
                {catalog?.endingTones.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="grid min-w-[220px] flex-1 gap-1.5 text-xs text-ink-secondary">
              <span>Ghi chú thêm (tùy chọn)</span>
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="VD: Bối cảnh đêm 30 Tết ở bến xe miền Đông..."
                className="w-full"
              />
            </label>

            <label className="grid w-28 gap-1.5 text-xs text-ink-secondary">
              <span>Số lượng</span>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="min-h-11 border border-hairline bg-canvas px-3 font-mono text-sm text-ink"
              >
                <option value={1}>1 truyện</option>
                <option value={2}>2 truyện</option>
                <option value={3}>3 truyện</option>
              </select>
            </label>

            <StudioButton
              variant="secondary"
              disabled={copyingPrompt || generating}
              onClick={() => void handleCopyPrompt()}
            >
              {copyingPrompt ? "Đang tạo..." : "Copy Prompt Seed"}
            </StudioButton>

            <StudioButton
              disabled={generating}
              onClick={() => void handleGenerate()}
            >
              {generating ? "AI đang viết..." : "Sinh truyện ngay"}
            </StudioButton>
          </div>
        </div>
      )}
    </section>
  );
}
