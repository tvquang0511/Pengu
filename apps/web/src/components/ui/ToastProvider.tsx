"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { ApiError } from "@/lib/api";

export type ToastSeverity = "success" | "warning" | "error" | "info";

interface ToastItem {
  id: string;
  severity: ToastSeverity;
  title: string;
  description?: string;
  requestId?: string;
}

interface ToastApi {
  success: (title: string, description?: string) => void;
  warning: (title: string, description?: string) => void;
  error: (title: string, description?: string, requestId?: string) => void;
  info: (title: string, description?: string) => void;
  fromError: (err: unknown, fallbackTitle?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const SEVERITY_STYLES: Record<
  ToastSeverity,
  { wrapper: string; badge: string; icon: string }
> = {
  success: {
    wrapper:
      "border-emerald-200 bg-white text-zinc-900 dark:border-emerald-800 dark:bg-zinc-900 dark:text-zinc-100",
    badge: "bg-emerald-500 text-white",
    icon: "✓",
  },
  warning: {
    wrapper:
      "border-amber-200 bg-white text-zinc-900 dark:border-amber-800 dark:bg-zinc-900 dark:text-zinc-100",
    badge: "bg-amber-500 text-white",
    icon: "!",
  },
  error: {
    wrapper:
      "border-red-200 bg-white text-zinc-900 dark:border-red-800 dark:bg-zinc-900 dark:text-zinc-100",
    badge: "bg-red-500 text-white",
    icon: "✕",
  },
  info: {
    wrapper:
      "border-indigo-200 bg-white text-zinc-900 dark:border-indigo-800 dark:bg-zinc-900 dark:text-zinc-100",
    badge: "bg-indigo-500 text-white",
    icon: "i",
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (item: Omit<ToastItem, "id">, durationMs = 4500) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { ...item, id }]);
      setTimeout(() => {
        dismiss(id);
      }, durationMs);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (title, description) =>
        push({ severity: "success", title, description }, 4000),
      warning: (title, description) =>
        push({ severity: "warning", title, description }, 5500),
      error: (title, description, requestId) =>
        push({ severity: "error", title, description, requestId }, 6500),
      info: (title, description) =>
        push({ severity: "info", title, description }, 4000),
      fromError: (err, fallbackTitle = "Có lỗi xảy ra") => {
        if (err instanceof ApiError) {
          const isBusinessConflict = err.statusCode === 409;
          push(
            {
              severity: isBusinessConflict ? "warning" : "error",
              title: err.message || fallbackTitle,
              description: err.errorCode ? `Mã: ${err.errorCode}` : undefined,
              requestId: err.requestId,
            },
            isBusinessConflict ? 5500 : 6500,
          );
          return;
        }
        push(
          {
            severity: "error",
            title: err instanceof Error ? err.message : fallbackTitle,
          },
          6000,
        );
      },
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Floating Toast Stack (Bottom-Right) */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((item) => {
          const style = SEVERITY_STYLES[item.severity];
          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg transition-all ${style.wrapper}`}
            >
              <span
                className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${style.badge}`}
              >
                {style.icon}
              </span>
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-semibold leading-snug">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {item.description}
                  </p>
                )}
                {item.requestId && (
                  <p className="mt-1 font-mono text-[10px] text-zinc-400">
                    requestId: {item.requestId}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="shrink-0 text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                aria-label="Đóng thông báo"
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside <ToastProvider>");
  }
  return ctx;
}
