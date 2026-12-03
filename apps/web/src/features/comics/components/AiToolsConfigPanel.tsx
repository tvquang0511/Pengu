"use client";

import { useState } from "react";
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
    <div className="mt-3 rounded-xl border border-indigo-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
          Danh sách AI Web tạo ảnh của bạn (lưu trên trình duyệt)
        </span>
        <button
          type="button"
          onClick={onResetDefaults}
          className="text-[11px] font-medium text-indigo-600 hover:underline"
        >
          Khôi phục {defaultCount} mặc định
        </button>
      </div>

      <div className="mt-2.5 space-y-1.5">
        {tools.map((t) => (
          <div
            key={t.id}
            className="flex items-center justify-between gap-2 rounded-lg border border-zinc-100 bg-zinc-50 px-2.5 py-1.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                {t.name}
              </span>
              <span className="mx-1.5 text-zinc-400">•</span>
              <span className="truncate text-indigo-600">{t.url}</span>
              {t.tip && <span className="ml-1.5 text-zinc-500">— {t.tip}</span>}
            </div>
            <button
              type="button"
              onClick={() => onRemove(t.id)}
              className="shrink-0 rounded px-1.5 py-0.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              Xóa
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-3 grid gap-2 border-t border-zinc-100 pt-3 sm:grid-cols-4 dark:border-zinc-800"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tên AI (VD: Midjourney)"
          className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
        />
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="URL (VD: https://midjourney.com)"
          className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
        />
        <input
          type="text"
          value={tip}
          onChange={(e) => setTip(e.target.value)}
          placeholder="Ghi chú ngắn (tuỳ chọn)"
          className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950"
        />
        <button
          type="submit"
          className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
        >
          + Thêm AI Tool
        </button>
      </form>
    </div>
  );
}
