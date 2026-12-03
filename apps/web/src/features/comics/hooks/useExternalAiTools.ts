"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import {
  DEFAULT_EXTERNAL_IMAGE_TOOLS,
  EXTERNAL_AI_TOOLS_STORAGE_KEY,
  type ExternalImageTool,
} from "../config/external-ai-tools";

export function useExternalAiTools() {
  const toast = useToast();
  const [tools, setTools] = useState<ExternalImageTool[]>(
    DEFAULT_EXTERNAL_IMAGE_TOOLS,
  );
  const [selectedToolId, setSelectedToolId] = useState<string>(
    DEFAULT_EXTERNAL_IMAGE_TOOLS[0].id,
  );

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(EXTERNAL_AI_TOOLS_STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as ExternalImageTool[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        setTools(parsed);
        setSelectedToolId((cur) =>
          parsed.some((t) => t.id === cur) ? cur : parsed[0].id,
        );
      }
    } catch {
      // ignore corrupted localStorage data
    }
  }, []);

  function persist(next: ExternalImageTool[]) {
    setTools(next);
    try {
      window.localStorage.setItem(
        EXTERNAL_AI_TOOLS_STORAGE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // ignore quota errors
    }
  }

  function addTool(input: { name: string; url: string; tip?: string }) {
    const name = input.name.trim();
    const rawUrl = input.url.trim();
    if (!name || !rawUrl) {
      toast.warning("Vui lòng nhập tên và đường dẫn URL của AI tool.");
      return false;
    }

    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const created: ExternalImageTool = {
      id: `custom-${Date.now()}`,
      name,
      url,
      tip: input.tip?.trim() || "AI tạo ảnh tùy chỉnh của bạn",
    };

    const next = [...tools, created];
    persist(next);
    setSelectedToolId(created.id);
    toast.success(`Đã thêm AI tool "${name}"!`);
    return true;
  }

  function removeTool(id: string) {
    const next = tools.filter((t) => t.id !== id);
    if (next.length === 0) {
      toast.warning("Cần giữ lại ít nhất 1 AI tool.");
      return;
    }
    persist(next);
    if (selectedToolId === id) {
      setSelectedToolId(next[0].id);
    }
  }

  function resetDefaults() {
    persist(DEFAULT_EXTERNAL_IMAGE_TOOLS);
    setSelectedToolId(DEFAULT_EXTERNAL_IMAGE_TOOLS[0].id);
    toast.info(
      `Đã khôi phục ${DEFAULT_EXTERNAL_IMAGE_TOOLS.length} AI tool mặc định.`,
    );
  }

  const selectedTool =
    tools.find((t) => t.id === selectedToolId) ?? tools[0];

  return {
    tools,
    selectedTool,
    setSelectedToolId,
    addTool,
    removeTool,
    resetDefaults,
    defaultCount: DEFAULT_EXTERNAL_IMAGE_TOOLS.length,
  };
}
