"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

export function CollectorSettingsPanel({
  defaultOpen = true,
}: {
  defaultOpen?: boolean;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(defaultOpen);
  const [minLength, setMinLength] = useState(120);
  const [blacklistText, setBlacklistText] = useState("");
  const [includeText, setIncludeText] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      try {
        const data = await apiClient.getCollectorSettings();
        setMinLength(data.minContentLength);
        setBlacklistText(data.blacklistKeywords.join(", "));
        setIncludeText(data.includeKeywords.join(", "));
      } catch (err) {
        toast.fromError(err, "Không thể tải cài đặt bộ lọc");
      }
    })();
  }, [open, toast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const blacklistKeywords = blacklistText
        .split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const includeKeywords = includeText
        .split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      await apiClient.updateCollectorSettings({
        minContentLength: Number(minLength) || 120,
        blacklistKeywords,
        includeKeywords,
      });
      toast.success(
        "Đã lưu cài đặt bộ lọc.",
        `Tối thiểu ${minLength} ký tự · ${blacklistKeywords.length} từ cấm · ${includeKeywords.length} từ ưu tiên`,
      );
    } catch (err) {
      toast.fromError(err, "Lưu cài đặt thất bại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="sc-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <EyebrowLabel index="PRE-FILTER">
            BỘ LỌC RÁC &amp; TỪ KHÓA
          </EyebrowLabel>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Loại bài quá ngắn, từ khóa rác hoặc chỉ giữ bài chứa từ khóa đúng
            ngách trước khi tốn lượt AI chấm điểm.
          </p>
        </div>
        <StudioButton
          variant="ghost"
          size="sm"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Thu gọn" : "Mở cài đặt"}
        </StudioButton>
      </div>

      {open && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="mt-4 space-y-4 border-t border-hairline pt-4"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="sc-eyebrow block">
                Độ dài tối thiểu (ký tự)
              </label>
              <input
                type="number"
                min={20}
                max={5000}
                value={minLength}
                onChange={(e) => setMinLength(Number(e.target.value))}
                className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs text-ink outline-none focus:border-vermilion"
              />
            </div>

            <div>
              <label className="sc-eyebrow block">
                Từ khóa cấm (cách nhau bằng dấu phẩy)
              </label>
              <textarea
                rows={2}
                value={blacklistText}
                onChange={(e) => setBlacklistText(e.target.value)}
                placeholder="tuyển dụng, khuyến mãi, quảng cáo..."
                className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs text-ink outline-none focus:border-vermilion"
              />
            </div>

            <div>
              <label className="sc-eyebrow block">
                Từ khóa ưu tiên (trống = lấy mọi bài)
              </label>
              <textarea
                rows={2}
                value={includeText}
                onChange={(e) => setIncludeText(e.target.value)}
                placeholder="VD: tình yêu, chia tay, vợ chồng, gia đình..."
                className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs text-ink outline-none focus:border-vermilion"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <StudioButton type="submit" size="sm" disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu cài đặt bộ lọc"}
            </StudioButton>
          </div>
        </form>
      )}
    </section>
  );
}
