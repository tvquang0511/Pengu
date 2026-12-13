"use client";

import { useEffect, useState } from "react";
import type { ApifyStatusDto } from "@/features/discovery/types";
import { useToast } from "@/providers/ToastProvider";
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
  const [apifyStatus, setApifyStatus] = useState<ApifyStatusDto | null>(null);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      try {
        const [data, apify] = await Promise.all([
          apiClient.getCollectorSettings(),
          apiClient.getApifyStatus().catch(() => null),
        ]);
        setMinLength(data.minContentLength);
        setBlacklistText(data.blacklistKeywords.join(", "));
        setIncludeText(data.includeKeywords.join(", "));
        setApifyStatus(apify);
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
    <section className="sc-panel max-w-3xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <EyebrowLabel index="PRE-FILTER">TIỀN KIỂM</EyebrowLabel>
          <h2 className="my-2">Quy tắc lọc bài thu thập</h2>
          <p className="text-ink-secondary">
            Áp dụng cho các bài mới từ RSS và liên kết. Bài đã lưu và bài nhập
            tay không bị thay đổi.
          </p>
        </div>
        <StudioButton variant="secondary" onClick={() => setOpen((v) => !v)}>
          {open ? "Thu gọn" : "Mở cài đặt"}
        </StudioButton>
      </div>

      {open && (
        <form onSubmit={(e) => void handleSave(e)} className="mt-4 grid gap-4">
          <label className="grid gap-2">
            <span>Độ dài tối thiểu (ký tự)</span>
            <input
              type="number"
              min={20}
              max={5000}
              value={minLength}
              onChange={(e) => setMinLength(Number(e.target.value))}
              className="max-w-56 font-mono"
            />
          </label>

          <label className="grid gap-2">
            <span>Từ khóa loại trừ</span>
            <textarea
              rows={3}
              value={blacklistText}
              onChange={(e) => setBlacklistText(e.target.value)}
              placeholder="Ví dụ: quảng cáo, tuyển dụng, khuyến mãi"
              className="w-full"
            />
          </label>

          <label className="grid gap-2">
            <span>Từ khóa cần có (trống = lấy mọi bài)</span>
            <textarea
              rows={3}
              value={includeText}
              onChange={(e) => setIncludeText(e.target.value)}
              placeholder="Ví dụ: truyện ngắn, hồi ức, tình yêu"
              className="w-full"
            />
          </label>

          <p className="text-ink-secondary">
            Phân tách bằng dấu phẩy hoặc xuống dòng.
          </p>

          <StudioButton
            type="submit"
            disabled={saving}
            className="justify-self-start"
          >
            {saving ? "Đang lưu..." : "Lưu cài đặt bộ lọc"}
          </StudioButton>

          {apifyStatus && (
            <div className="mt-2 grid gap-2 border-t border-hairline pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs uppercase tracking-[0.1em] text-ink">
                  APIFY VIRAL COLLECTOR
                </span>
                <span
                  className={`border border-hairline px-2.5 py-0.5 font-mono text-xs ${
                    apifyStatus.configured
                      ? "text-[var(--status-ok)]"
                      : "text-ink-secondary"
                  }`}
                >
                  {apifyStatus.configured ? "APIFY_API_TOKEN: Ready" : "Missing APIFY_API_TOKEN"}
                </span>
              </div>
              <p className="text-xs text-ink-secondary">
                {apifyStatus.webhookUrl ? (
                  <>
                    Webhook URL (dùng khi hẹn giờ Apify Schedule):{" "}
                    <code className="break-all font-mono text-ink">
                      {apifyStatus.webhookUrl}
                    </code>
                  </>
                ) : (
                  "Đang chạy Localhost: bấm 'Chạy Apify' rồi sau ~45s bấm 'Đồng bộ kết quả' ngay trên thẻ nguồn. Khi deploy Render có PUBLIC_API_URL, Webhook sẽ tự gắn."
                )}
              </p>
              {apifyStatus.webhookUrl && (
                <div>
                  <StudioButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        apifyStatus.webhookUrl ?? "",
                      );
                      toast.success("Đã copy Apify Webhook URL.");
                    }}
                  >
                    Copy Webhook URL
                  </StudioButton>
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </section>
  );
}
