import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

/**
 * Analog film-roll eyebrow label:
 * Matches prototype `.eyebrow.mono` (14px JetBrains Mono, 5px vermilion dot).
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
    <div className={`sc-eyebrow flex items-center gap-[9px] ${className}`}>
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
 * Monumental editorial page header matching prototype `.intro`:
 * padding: 51px 0 31px, h1 clamp(46px, 6vw, 84px), Newsreader italic 25px.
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
    <header className="flex flex-wrap items-end justify-between gap-5 pt-8 pb-7 sm:pt-[51px] sm:pb-[31px]">
      <div>
        {eyebrow && (
          <EyebrowLabel index={eyebrowIndex}>{eyebrow}</EyebrowLabel>
        )}
        <h1 className="sc-display mt-2 mb-[11px] text-[clamp(46px,6vw,84px)]">
          {title}
          <span className="text-vermilion">.</span>
        </h1>
        {serifSubtitle && <p className="sc-serif-italic">{serifSubtitle}</p>}
        {description && (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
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
 * Minimalist bordered status pill matching prototype `.tag.rounded-full`.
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
            : "bg-ink-secondary";

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-hairline px-2.5 py-[3px] font-mono text-xs text-ink">
      <span
        aria-hidden="true"
        className={`h-[5px] w-[5px] shrink-0 rounded-full ${dotColor} ${pulse ? "animate-pulse" : ""}`}
      />
      {children}
    </span>
  );
}

/**
 * Exact prototype `.primary` & `.action` button:
 * Sharp 0px corners, 44px min-height, 14px font-semibold, #120d09 on #eb4526.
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
      ? "min-h-11 px-[13px] text-[14px]"
      : variant === "primary"
        ? "min-h-11 px-[17px] text-[14px]"
        : "min-h-11 px-[13px] text-[14px]";

  const variantCls =
    variant === "primary"
      ? "bg-vermilion text-vermilion-fg border border-vermilion font-semibold hover:bg-vermilion-hover"
      : variant === "secondary"
        ? "bg-transparent text-ink border border-hairline font-semibold hover:bg-canvas"
        : variant === "danger"
          ? "bg-transparent text-[var(--status-danger)] border border-hairline font-semibold hover:border-[var(--status-danger)]"
          : "bg-transparent text-ink-secondary border border-hairline font-semibold hover:bg-canvas hover:text-ink";

  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-none transition disabled:cursor-not-allowed disabled:opacity-60 ${sizeCls} ${variantCls} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/**
 * Archival cream print mat (#EDE6DA, sharp 0px corners) matching prototype.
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
        <div className="pt-2 text-center font-mono text-xs text-[#171412]">
          {frameCode} · 1080×1350
        </div>
      )}
    </div>
  );
}

/**
 * Sharp 0px architectural text input (44px min-height, 14px).
 */
export function StudioInput({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`min-h-11 w-full rounded-none border border-hairline bg-canvas px-3 text-[14px] text-ink outline-none transition focus:border-vermilion disabled:opacity-60 ${className}`}
      {...props}
    />
  );
}

/**
 * Sharp 0px architectural textarea (14px).
 */
export function StudioTextarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded-none border border-hairline bg-canvas p-3 text-[14px] leading-relaxed text-ink outline-none transition focus:border-vermilion disabled:opacity-60 ${className}`}
      {...props}
    />
  );
}

/**
 * Sharp 0px architectural select control (44px min-height, 14px).
 */
export function StudioSelect({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`min-h-11 rounded-none border border-hairline bg-canvas px-3 text-[14px] text-ink outline-none transition focus:border-vermilion disabled:opacity-60 ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}
