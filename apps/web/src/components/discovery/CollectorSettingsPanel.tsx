"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";

interface CollectorSettingsPanelProps {
  onSaved?: (message: string) => void;
}

export function CollectorSettingsPanel({
  onSaved,
}: CollectorSettingsPanelProps) {
  const [open, setOpen] = useState(false);
  const [minLength, setMinLength] = useState(120);
  const [blacklistText, setBlacklistText] = useState("");
  const [includeText, setIncludeText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      try {
        const data = await apiClient.getCollectorSettings();
        setMinLength(data.minContentLength);
        setBlacklistText(data.blacklistKeywords.join(", "));
        setIncludeText(data.includeKeywords.join(", "));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Không thể tải cài đặt bộ lọc",
        );
      }
    })();
  }, [open]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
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
      onSaved?.(
        `Đã lưu bộ lọc: tối thiểu ${minLength} ký tự, ${blacklistKeywords.length} từ khóa cấm, ${includeKeywords.length} từ khóa ưu tiên.`,
      );
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lưu cài đặt thất bại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">
            Cài đặt Bộ lọc Rác &amp; Từ khóa (Pre-Filter)
          </h3>
          <p className="text-xs text-zinc-500">
            Tự động loại bài quá ngắn, từ khóa rác hoặc chỉ giữ bài chứa từ khóa đúng ngách trước khi tốn lượt AI chấm điểm.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          {open ? "Thu gọn" : "Mở cài đặt bộ lọc"}
        </button>
      </div>

      {open && (
        <form onSubmit={handleSave} className="mt-4 space-y-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Độ dài tối thiểu (ký tự)
              </label>
              <input
                type="number"
                min={20}
                max={5000}
                value={minLength}
                onChange={(e) => setMinLength(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Từ khóa cấm (cách nhau bằng dấu phẩy)
              </label>
              <textarea
                rows={2}
                value={blacklistText}
                onChange={(e) => setBlacklistText(e.target.value)}
                placeholder="tuyển dụng, khuyến mãi, quảng cáo..."
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Từ khóa ưu tiên (để trống = lấy mọi bài)
              </label>
              <textarea
                rows={2}
                value={includeText}
                onChange={(e) => setIncludeText(e.target.value)}
                placeholder="VD: tình yêu, người yêu, chia tay, vợ chồng, nghèo..."
                className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Đang lưu..." : "Lưu cài đặt bộ lọc"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
