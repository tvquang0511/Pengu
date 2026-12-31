"use client";

import { useState } from "react";
import {
  agentApi,
  type AgentScheduleDto,
} from "@/features/agent/api/agent.api";
import {
  buildCronFromVisual,
  describeCronVietnamese,
  WEEKDAY_OPTIONS,
  type ScheduleFrequency,
} from "@/features/agent/utils/schedule-cron.util";
import { useToast } from "@/providers/ToastProvider";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

interface VisualScheduleDrawerProps {
  open: boolean;
  schedules: AgentScheduleDto[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onTriggeredRun: (runId: string) => void;
}

const QUICK_TIMES = ["07:30", "08:00", "12:00", "19:30"];

export function VisualScheduleDrawer({
  open,
  schedules,
  onClose,
  onRefresh,
  onTriggeredRun,
}: VisualScheduleDrawerProps) {
  const toast = useToast();
  const [name, setName] = useState("Bản tin sáng 08:00");
  const [frequency, setFrequency] = useState<ScheduleFrequency>("DAILY");
  const [customDays, setCustomDays] = useState<number[]>([1, 3, 5]);
  const [timeHHMM, setTimeHHMM] = useState("08:00");
  const [autonomyMode, setAutonomyMode] = useState("SEMI_AUTO_PUBLISH_GATE");
  const [artworkStrategy, setArtworkStrategy] = useState("API_AUTO");
  const [instruction, setInstruction] = useState("");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const generatedCron = buildCronFromVisual({
    timeHHMM,
    frequency,
    customDays,
  });

  const toggleDay = (day: number) => {
    setCustomDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      toast.error("Vui lòng đặt tên cho lịch sản xuất.");
      return;
    }
    setSaving(true);
    try {
      await agentApi.createSchedule({
        name: name.trim(),
        cronExpr: generatedCron,
        autonomyMode,
        artworkStrategy,
        userInstruction: instruction.trim() || null,
        isEnabled: true,
      });
      toast.success("Đã tạo lịch sản xuất tự động.");
      await onRefresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không tạo được lịch tự động.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (sched: AgentScheduleDto) => {
    try {
      await agentApi.updateSchedule(sched.id, { isEnabled: !sched.isEnabled });
      await onRefresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không cập nhật được lịch.",
      );
    }
  };

  const handleTrigger = async (id: string) => {
    try {
      const run = await agentApi.triggerSchedule(id);
      toast.success("Đã bắt đầu chạy nhiệm vụ theo lịch.");
      onClose();
      onTriggeredRun(run.id);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không kích hoạt được lịch.",
      );
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await agentApi.deleteSchedule(id);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không xóa được lịch.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div className="flex h-full w-full max-w-xl flex-col border-l border-hairline bg-canvas p-6 shadow-2xl">
        <div className="flex items-start justify-between border-b border-hairline pb-4">
          <div>
            <EyebrowLabel index="SCHEDULES">LỊCH SẢN XUẤT ĐỊNH KỲ</EyebrowLabel>
            <h2 className="mt-1 text-xl font-bold text-ink">
              Tự động sản xuất đều đặn mỗi ngày
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-hairline px-2.5 py-1 font-mono text-xs text-ink-secondary hover:text-ink"
          >
            Đóng
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-5 overflow-y-auto pr-1">
          <div className="space-y-4 border border-hairline p-4">
            <EyebrowLabel index="NEW">THIẾT LẬP LỊCH MỚI</EyebrowLabel>

            <div>
              <label className="block font-mono text-[11px] uppercase text-ink-secondary">
                Tên lịch sản xuất
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Tập truyện chữa lành buổi sáng"
                className="sc-input mt-1 w-full text-sm"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-ink-secondary">
                Tần suất chạy
              </label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(
                  [
                    { id: "DAILY", label: "Mỗi ngày" },
                    { id: "WEEKDAYS", label: "Thứ 2 – Thứ 6" },
                    { id: "CUSTOM", label: "Chọn thứ cụ thể" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFrequency(opt.id)}
                    className={`border px-3 py-1.5 font-mono text-xs transition ${
                      frequency === opt.id
                        ? "border-vermilion bg-vermilion/10 text-ink"
                        : "border-hairline text-ink-secondary hover:text-ink"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {frequency === "CUSTOM" && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {WEEKDAY_OPTIONS.map((w) => {
                    const active = customDays.includes(w.cronDay);
                    return (
                      <button
                        key={w.cronDay}
                        type="button"
                        onClick={() => toggleDay(w.cronDay)}
                        className={`border px-2.5 py-1 font-mono text-xs ${
                          active
                            ? "border-vermilion bg-vermilion text-white"
                            : "border-hairline text-ink-secondary"
                        }`}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-ink-secondary">
                Giờ bắt đầu (Giờ Việt Nam)
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {QUICK_TIMES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTimeHHMM(t)}
                    className={`border px-2.5 py-1 font-mono text-xs ${
                      timeHHMM === t
                        ? "border-vermilion bg-vermilion/10 text-ink"
                        : "border-hairline text-ink-secondary"
                    }`}
                  >
                    {t}
                  </button>
                ))}
                <input
                  type="time"
                  value={timeHHMM}
                  onChange={(e) => setTimeHHMM(e.target.value)}
                  className="sc-input font-mono text-xs"
                />
              </div>
              <p className="mt-1 font-mono text-[11px] text-ink-muted">
                Tóm tắt: {describeCronVietnamese(generatedCron)} ({generatedCron})
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-mono text-[11px] uppercase text-ink-secondary">
                  Mức đồng hành
                </label>
                <select
                  value={autonomyMode}
                  onChange={(e) => setAutonomyMode(e.target.value)}
                  className="sc-input mt-1 w-full text-xs"
                >
                  <option value="SEMI_AUTO_PUBLISH_GATE">
                    Tự làm trọn gói (Chờ tôi duyệt đăng)
                  </option>
                  <option value="COPILOT_CHECKPOINTS">
                    Làm cùng tôi (Duyệt kịch bản &amp; đăng)
                  </option>
                  <option value="FULL_AUTONOMOUS">
                    Tự động hoàn toàn (Tự đăng nếu đạt chuẩn)
                  </option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-ink-secondary">
                  Nguồn vẽ tranh
                </label>
                <select
                  value={artworkStrategy}
                  onChange={(e) => setArtworkStrategy(e.target.value)}
                  className="sc-input mt-1 w-full text-xs"
                >
                  <option value="API_AUTO">Vẽ tự động bằng AI</option>
                  <option value="PAUSE_FOR_WEB_EXTENSION">
                    Đợi đẩy ảnh từ Gemini Web ($0)
                  </option>
                </select>
              </div>
            </div>

            <input
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Ghi chú chủ đề ưu tiên (không bắt buộc)..."
              className="sc-input w-full text-xs"
            />

            <StudioButton
              variant="primary"
              size="sm"
              disabled={saving}
              onClick={() => void handleCreate()}
            >
              {saving ? "Đang lưu..." : "Lưu lịch tự động"}
            </StudioButton>
          </div>

          <div className="divide-y divide-hairline border border-hairline">
            {schedules.length === 0 ? (
              <p className="p-4 text-sm text-ink-secondary">
                Chưa có lịch chạy định kỳ nào.
              </p>
            ) : (
              schedules.map((s) => (
                <div
                  key={s.id}
                  className="flex items-start justify-between gap-3 p-3.5"
                >
                  <div className="min-w-0">
                    <strong className="text-sm text-ink">{s.name}</strong>
                    <p className="mt-0.5 font-mono text-xs text-ink-secondary">
                      {describeCronVietnamese(s.cronExpr)}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {s.autonomyMode === "FULL_AUTONOMOUS"
                        ? "Tự động hoàn toàn"
                        : s.autonomyMode === "COPILOT_CHECKPOINTS"
                          ? "Làm cùng tôi"
                          : "Tự làm trọn gói · Hỏi trước khi đăng"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={s.isEnabled}
                      onClick={() => void handleToggle(s)}
                      className="inline-flex items-center"
                    >
                      <span
                        className="sc-switch"
                        data-checked={s.isEnabled ? "true" : "false"}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTrigger(s.id)}
                      className="border border-hairline px-2 py-1 font-mono text-[11px] text-ink hover:border-line-strong"
                    >
                      Chạy thử
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(s.id)}
                      className="border border-hairline px-2 py-1 font-mono text-[11px] text-ink-secondary hover:text-[var(--status-warn)]"
                    >
                      Xóa
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
