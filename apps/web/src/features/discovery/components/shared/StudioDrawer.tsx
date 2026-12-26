"use client";

import { useEffect } from "react";
import { EyebrowLabel } from "@/shared/ui/primitives";

interface StudioDrawerProps {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  eyebrowIndex?: string;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function StudioDrawer({
  open,
  onClose,
  eyebrow,
  eyebrowIndex,
  title,
  subtitle,
  maxWidthClass = "max-w-[560px]",
  footer,
  children,
}: StudioDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/25 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex h-full w-full ${maxWidthClass} flex-col border-l border-line-strong bg-surface shadow-2xl`}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-hairline bg-elevated/60 px-6 py-4">
          <div className="min-w-0">
            {eyebrow && (
              <EyebrowLabel index={eyebrowIndex}>{eyebrow}</EyebrowLabel>
            )}
            <h2 className="mt-1 text-lg font-bold tracking-[-0.03em] text-ink">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-ink-secondary">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="inline-flex h-9 shrink-0 items-center justify-center border border-hairline bg-surface px-3 font-mono text-xs text-ink-secondary transition hover:border-line-strong hover:text-ink"
          >
            Đóng
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {children}
        </div>

        {footer && (
          <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-hairline bg-elevated/40 px-6 py-3.5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
