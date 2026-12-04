import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

/**
 * Analog film-roll eyebrow label:
 * Renders "• 01 — STUDIO ĐIỀU PHỐI" with a 5px vermilion dot, ZERO emojis.
 */
export function EyebrowLabel({
  index,
  children,
  className = "",
}: {
  index?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`sc-eyebrow flex items-center gap-2.5 ${className}`}>
      <span
        aria-hidden="true"
        className="inline-block h-[5px] w-[5px] shrink-0 rounded-full bg-vermilion"
      />
      {index && <span>{index}</span>}
      {index && <span aria-hidden="true">—</span>}
      <span>{children}</span>
    </div>
  );
}

/**
 * Monumental editorial page header matching Figma Make prototype:
 * Eyebrow + clamp(42px, 5.5vw, 76px) tight display title + vermilion "."
 * + 24px Newsreader italic subtitle + right-aligned action slot.
 */
export function EditorialHeader({
  eyebrow,
  eyebrowIndex,
  title,
  serifSubtitle,
  description,
  actions,
}: {
  eyebrow?: string;
  eyebrowIndex?: string;
  title: string;
  serifSubtitle?: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-6 pt-10 pb-7 sm:pt-12 sm:pb-8">
      <div className="max-w-2xl">
        {eyebrow && (
          <EyebrowLabel index={eyebrowIndex} className="mb-2.5">
            {eyebrow}
          </EyebrowLabel>
        )}
        <h1 className="sc-display text-[clamp(40px,5.5vw,76px)]">
          {title}
          <span className="text-vermilion">.</span>
        </h1>
        {serifSubtitle && (
          <p className="sc-serif-italic mt-2 text-xl sm:text-[25px] leading-snug">
            {serifSubtitle}
          </p>
        )}
        {description && (
          <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-ink-secondary">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
      )}
    </header>
  );
}

/**
 * Minimalist bordered status pill with 5px analog indicator dot.
 */
export function StatusPill({
  tone = "neutral",
  pulse = false,
  children,
}: {
  tone?: "vermilion" | "ok" | "warn" | "danger" | "neutral";
  pulse?: boolean;
  children: ReactNode;
}) {
  const dotColor =
    tone === "vermilion"
      ? "bg-vermilion"
      : tone === "ok"
        ? "bg-[var(--status-ok)]"
        : tone === "warn"
          ? "bg-[var(--status-warn)]"
          : tone === "danger"
            ? "bg-[var(--status-danger)]"
            : "bg-ink-muted";

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-hairline px-2.5 py-1 font-mono text-[11px] font-medium text-ink-secondary">
      <span
        aria-hidden="true"
        className={`h-[5px] w-[5px] shrink-0 rounded-full ${dotColor} ${pulse ? "animate-pulse" : ""}`}
      />
      {children}
    </span>
  );
}

/**
 * Sharp architectural studio button (0px corners, 44px min-height on md).
 * Primary uses deep espresso ink (#120d09) on vermilion (#EB4526).
 */
export function StudioButton({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
}) {
  const sizeCls =
    size === "sm"
      ? "min-h-9 px-3 text-xs"
      : "min-h-11 px-4 text-sm";

  const variantCls =
    variant === "primary"
      ? "bg-vermilion text-vermilion-fg border border-vermilion font-semibold hover:bg-vermilion-hover"
      : variant === "secondary"
        ? "bg-transparent text-ink border border-hairline font-semibold hover:bg-canvas"
        : variant === "danger"
          ? "bg-transparent text-[var(--status-danger)] border border-hairline font-medium hover:border-[var(--status-danger)]"
          : "bg-transparent text-ink-secondary border border-transparent font-medium hover:text-ink hover:bg-elevated";

  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-none tracking-tight transition disabled:pointer-events-none disabled:opacity-50 ${sizeCls} ${variantCls} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/**
 * Archival cream print mat (#EDE6DA, sharp 0px corners) for mounting B&W artwork.
 */
export function PrintMatFrame({
  frameCode,
  children,
  className = "",
}: {
  frameCode?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`sc-print-mat ${className}`}>
      <div className="overflow-hidden bg-[#dbd3c6]">{children}</div>
      {frameCode && (
        <div className="pt-2 text-center font-mono text-[11px] uppercase tracking-[0.08em] text-[#171412]">
          {frameCode} · 1080×1350
        </div>
      )}
    </div>
  );
}

/**
 * Sharp 0px architectural text input (44px min-height).
 */
export function StudioInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`min-h-11 w-full rounded-none border border-hairline bg-canvas px-3 text-sm text-ink outline-none transition focus:border-vermilion disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

/**
 * Sharp 0px architectural textarea.
 */
export function StudioTextarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded-none border border-hairline bg-canvas p-3 text-sm leading-relaxed text-ink outline-none transition focus:border-vermilion disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

/**
 * Sharp 0px architectural select control (44px min-height).
 */
export function StudioSelect({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`min-h-11 rounded-none border border-hairline bg-canvas px-3 text-sm text-ink outline-none transition focus:border-vermilion disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}
