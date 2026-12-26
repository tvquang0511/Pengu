"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api";
import { useToast } from "@/providers/ToastProvider";
import { StudioButton } from "@/shared/ui/primitives";
import { StudioDrawer } from "../shared/StudioDrawer";

interface NoiseFilterDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function NoiseFilterDrawer({ open, onClose }: NoiseFilterDrawerProps) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [minLength, setMinLength] = useState(120);
  const [blacklistText, setBlacklistText] = useState("");
  const [includeText, setIncludeText] = useState("");

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void (async () => {
      try {
        const data = await apiClient.getCollectorSettings();
        setMinLength(data.minContentLength);
        setBlacklistText(data.blacklistKeywords.join(", "));
        setIncludeText(data.includeKeywords.join(", "));
      } catch (err) {
        toast.fromError(err, "Không tải được cấu hình bộ lọc rác");
      } finally {
        setLoading(false);
      }
    })();
  }, [open, toast]);

  const handleSave = async () => {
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
        minContentLength: Math.max(40, Number(minLength) || 120),
        blacklistKeywords,
        includeKeywords,
      });
      toast.success("Đã lưu cấu hình Bộ lọc rác");
      onClose();
    } catch (err) {
      toast.fromError(err, "Lưu bộ lọc thất bại");
    } finally {
      setSaving(false);
    }
  };

  return (
    <StudioDrawer
      open={open}
      onClose={onClose}
      eyebrow="NOISE FILTER"
      eyebrowIndex="FILTER"
      title="Bộ lọc rác tự động"
      subtitle="Áp dụng chung cho mọi kênh quét để loại bỏ bài quá ngắn, tin quảng cáo hoặc không đúng chủ đề."
      footer={
        <>
          <StudioButton variant="secondary" size="sm" onClick={onClose}>
            Hủy
          </StudioButton>
          <StudioButton
            size="sm"
            disabled={saving || loading}
            onClick={() => void handleSave()}
          >
            {saving ? "Đang lưu..." : "Lưu bộ lọc"}
          </StudioButton>
        </>
      }
    >
      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-12 bg-elevated" />
          <div className="h-24 bg-elevated" />
          <div className="h-24 bg-elevated" />
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
              Độ dài tối thiểu (ký tự)
            </label>
            <input
              type="number"
              min={40}
              max={2000}
              value={minLength}
              onChange={(e) => setMinLength(Number(e.target.value))}
              className="w-36 border border-hairline bg-canvas px-3 py-2 font-mono text-sm text-ink"
            />
            <p className="mt-1 text-xs text-ink-secondary">
              Bài viết ngắn hơn ngưỡng này sẽ bị bỏ qua tự động khi thu thập.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
              Từ khóa chặn (Blacklist — cách nhau bằng dấu phẩy)
            </label>
            <textarea
              rows={4}
              value={blacklistText}
              onChange={(e) => setBlacklistText(e.target.value)}
              placeholder="VD: quảng cáo, tuyển dụng, cá độ, khuyến mãi, vay vốn..."
              className="w-full border border-hairline bg-canvas p-3 text-sm text-ink placeholder:text-ink-muted"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.08em] text-ink-secondary">
              Từ khóa ưu tiên (Whitelist — để trống nếu nhận tất cả)
            </label>
            <textarea
              rows={3}
              value={includeText}
              onChange={(e) => setIncludeText(e.target.value)}
              placeholder="Để trống để nhận mọi chủ đề tâm sự, tình yêu, gia đình..."
              className="w-full border border-hairline bg-canvas p-3 text-sm text-ink placeholder:text-ink-muted"
            />
          </div>
        </div>
      )}
    </StudioDrawer>
  );
}
