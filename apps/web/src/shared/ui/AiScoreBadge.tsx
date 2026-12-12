interface AiScoreTier {
  label: string;
  colorClass: string;
}

interface AiScoreBadgeProps {
  score: number;
  size?: "sm" | "lg";
  showTier?: boolean;
}

export function getAiScoreTier(score: number): AiScoreTier {
  if (score >= 95) {
    return {
      label: "Xuất sắc",
      colorClass: "text-[var(--score-excellent)]",
    };
  }
  if (score >= 85) {
    return {
      label: "Rất tốt",
      colorClass: "text-[var(--score-strong)]",
    };
  }
  if (score >= 70) {
    return {
      label: "Tốt",
      colorClass: "text-[var(--score-good)]",
    };
  }
  if (score >= 55) {
    return {
      label: "Cần xem lại",
      colorClass: "text-[var(--score-review)]",
    };
  }
  return {
    label: "Thấp",
    colorClass: "text-[var(--score-low)]",
  };
}

export function AiScoreBadge({
  score,
  size = "sm",
  showTier = false,
}: AiScoreBadgeProps) {
  const tier = getAiScoreTier(score);

  return (
    <span
      aria-label={`${score} trên 100, ${tier.label}`}
      title={`${tier.label} · ${score}/100`}
      className={`inline-flex items-baseline gap-1.5 font-mono tabular-nums leading-none ${tier.colorClass} ${
        size === "lg" ? "text-2xl" : "text-sm"
      }`}
    >
      <strong>{score}</strong>
      <span className="text-[0.65em] opacity-75">/100</span>
      {showTier && (
        <span className="ml-1 font-sans text-[10px] font-semibold tracking-wide uppercase">
          {tier.label}
        </span>
      )}
    </span>
  );
}
