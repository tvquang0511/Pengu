"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { penguReact } from "@/components/brand/pengu-bus";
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

const SEVERITY_DOT: Record<ToastSeverity, string> = {
  success: "bg-[var(--status-ok)]",
  warning: "bg-[var(--status-warn)]",
  error: "bg-[var(--status-danger)]",
  info: "bg-vermilion",
};

const SEVERITY_LABEL: Record<ToastSeverity, string> = {
  success: "OK",
  warning: "LƯU Ý",
  error: "LỖI",
  info: "THÔNG BÁO",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (
      severity: ToastSeverity,
      title: string,
      description?: string,
      requestId?: string,
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [
        ...prev.slice(-3),
        { id, severity, title, description, requestId },
      ]);
      const durationMs = severity === "error" ? 6500 : 4000;
      if (severity === "error") {
        penguReact("ACTION_ERROR");
      }
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    [],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (title, description) => push("success", title, description),
      warning: (title, description) => push("warning", title, description),
      error: (title, description, requestId) =>
        push("error", title, description, requestId),
      info: (title, description) => push("info", title, description),
      fromError: (err, fallbackTitle = "Thao tác thất bại") => {
        if (err instanceof ApiError) {
          push("error", fallbackTitle, err.message, err.requestId);
        } else if (err instanceof Error) {
          push("error", fallbackTitle, err.message);
        } else {
          push("error", fallbackTitle, String(err));
        }
      },
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed top-16 right-5 z-50 flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className="pointer-events-auto sc-panel px-4 py-3 text-ink"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${SEVERITY_DOT[item.severity]}`}
                  />
                  <span>{SEVERITY_LABEL[item.severity]}</span>
                  {item.requestId && (
                    <span className="ml-auto text-ink-muted">
                      #{item.requestId.slice(0, 8)}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs font-semibold text-ink">
                  {item.title}
                </div>
                {item.description && (
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="shrink-0 px-1 font-mono text-xs text-ink-muted transition hover:text-ink"
                aria-label="Đóng thông báo"
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
