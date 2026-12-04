"use client";

import { useState } from "react";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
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
    <section className="sc-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <div>
          <EyebrowLabel index="WEB AI SHORTCUTS">CÔNG CỤ TRÊN WEB</EyebrowLabel>
          <h2 className="mt-2">Mở công cụ trên web</h2>
        </div>
        <StudioButton variant="secondary" onClick={onResetDefaults}>
          Khôi phục {defaultCount} mặc định
        </StudioButton>
      </div>

      <div className="mt-2 divide-y divide-hairline border-t border-hairline">
        {tools.map((t) => (
          <div
            key={t.id}
            className="flex min-h-11 items-center justify-between gap-3 py-1.5"
          >
            <a
              href={t.url}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 flex-1 truncate font-medium text-ink transition hover:text-vermilion"
            >
              {t.name} <span aria-hidden="true">↗</span>
            </a>
            <button
              type="button"
              onClick={() => onRemove(t.id)}
              className="shrink-0 font-mono text-xs text-ink-secondary hover:text-[var(--status-danger)]"
            >
              Xóa
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-4 grid gap-2 border-t border-hairline pt-4 sm:grid-cols-3"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tên AI (VD: Midjourney)"
        />
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://..."
          className="font-mono"
        />
        <StudioButton type="submit">+ Thêm công cụ</StudioButton>
      </form>
    </section>
  );
}
