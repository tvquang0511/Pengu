"use client";

import { useState } from "react";
import { StudioButton } from "@/shared/ui/primitives";
import type { ExternalImageTool } from "../config/external-ai-tools";

interface AiToolsConfigPanelProps {
  tools: ExternalImageTool[];
  defaultCount: number;
  onAdd: (input: { name: string; url: string; tip?: string }) => boolean;
  onRemove: (id: string) => void;
  onResetDefaults: () => void;
}

export function AiToolsConfigPanel({
  tools,
  defaultCount,
  onAdd,
  onRemove,
  onResetDefaults,
}: AiToolsConfigPanelProps) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [tip, setTip] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (onAdd({ name, url, tip })) {
      setName("");
      setUrl("");
      setTip("");
    }
  }

  return (
    <div className="sc-panel mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
        <div>
          <span className="sc-eyebrow block">WEB AI SHORTCUTS</span>
          <span className="mt-1 block text-xs font-medium text-ink">
            Danh sách công cụ Web AI tạo ảnh (lưu trên trình duyệt)
          </span>
        </div>
        <StudioButton variant="ghost" size="sm" onClick={onResetDefaults}>
          Khôi phục {defaultCount} mặc định
        </StudioButton>
      </div>

      <div className="mt-3 divide-y divide-hairline">
        {tools.map((t) => (
          <div
            key={t.id}
            className="flex items-center justify-between gap-3 py-2.5 text-xs"
          >
            <div className="min-w-0 flex-1">
              <span className="font-medium text-ink">{t.name}</span>
              <span className="mx-2 text-ink-muted">/</span>
              <a
                href={t.url}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-[11px] text-ink-secondary underline decoration-hairline underline-offset-2 hover:text-vermilion"
              >
                {t.url}
              </a>
              {t.tip && (
                <span className="ml-2 text-[11px] text-ink-muted">
                  — {t.tip}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onRemove(t.id)}
              className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted hover:text-[var(--status-danger)]"
            >
              Xóa
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-4 grid gap-2.5 border-t border-hairline pt-4 sm:grid-cols-4"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tên AI (VD: Midjourney)"
          className="rounded-md border border-line-strong bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
        />
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="URL (https://...)"
          className="rounded-md border border-line-strong bg-canvas px-3 py-1.5 font-mono text-xs text-ink outline-none focus:border-vermilion"
        />
        <input
          type="text"
          value={tip}
          onChange={(e) => setTip(e.target.value)}
          placeholder="Ghi chú ngắn (tuỳ chọn)"
          className="rounded-md border border-line-strong bg-canvas px-3 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
        />
        <StudioButton type="submit" size="sm">
          + Thêm công cụ
        </StudioButton>
      </form>
    </div>
  );
}
