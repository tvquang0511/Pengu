export type ScheduleFrequency = "DAILY" | "WEEKDAYS" | "CUSTOM";

export const WEEKDAY_OPTIONS = [
  { cronDay: 1, label: "T2" },
  { cronDay: 2, label: "T3" },
  { cronDay: 3, label: "T4" },
  { cronDay: 4, label: "T5" },
  { cronDay: 5, label: "T6" },
  { cronDay: 6, label: "T7" },
  { cronDay: 0, label: "CN" },
] as const;

export function buildCronFromVisual(params: {
  timeHHMM: string;
  frequency: ScheduleFrequency;
  customDays: number[];
}): string {
  const [rawH, rawM] = (params.timeHHMM || "08:00").split(":");
  const hour = Math.max(0, Math.min(23, Number(rawH) || 8));
  const minute = Math.max(0, Math.min(59, Number(rawM) || 0));

  if (params.frequency === "DAILY") {
    return `${minute} ${hour} * * *`;
  }
  if (params.frequency === "WEEKDAYS") {
    return `${minute} ${hour} * * 1-5`;
  }
  const days =
    params.customDays.length > 0
      ? Array.from(new Set(params.customDays)).sort((a, b) => a - b)
      : [1, 3, 5];
  return `${minute} ${hour} * * ${days.join(",")}`;
}

export function describeCronVietnamese(cronExpr: string): string {
  const parts = cronExpr.trim().split(/\s+/);
  if (parts.length < 5) return cronExpr;

  const [mStr, hStr, , , dow] = parts;
  const hh = String(Number(hStr) || 0).padStart(2, "0");
  const mm = String(Number(mStr) || 0).padStart(2, "0");
  const timeLabel = `${hh}:${mm}`;

  if (dow === "*" || dow === "?") {
    return `Mỗi ngày lúc ${timeLabel}`;
  }
  if (dow === "1-5") {
    return `Thứ 2 – Thứ 6 lúc ${timeLabel}`;
  }

  const dayMap = new Map<number, string>(
    WEEKDAY_OPTIONS.map((w) => [w.cronDay, w.label]),
  );
  const labels = dow
    .split(",")
    .map((d) => dayMap.get(Number(d)) ?? d)
    .join(", ");
  return `${labels} lúc ${timeLabel}`;
}
