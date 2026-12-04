"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { apiClient } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";
import type { ArtStyleResponseDto } from "@/types/api";

interface ArtStyleFormModalProps {
  artStyle?: ArtStyleResponseDto | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function ArtStyleFormModal({
  artStyle,
  onClose,
  onSaved,
}: ArtStyleFormModalProps) {
  const toast = useToast();
  const isEdit = Boolean(artStyle);

  const [name, setName] = useState(artStyle?.name ?? "");
  const [slug, setSlug] = useState(artStyle?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [description, setDescription] = useState(artStyle?.description ?? "");
  const [basePrompt, setBasePrompt] = useState(artStyle?.basePrompt ?? "");
  const [negativePrompt, setNegativePrompt] = useState(
    artStyle?.negativePrompt ?? "",
  );
  const [borderStyle, setBorderStyle] = useState(
    String(artStyle?.visualRules?.borderStyle ?? "clean_thin"),
  );
  const [boxStyle, setBoxStyle] = useState(
    String(artStyle?.visualRules?.boxStyle ?? "minimal_card"),
  );
  const [narrationPosition, setNarrationPosition] = useState(
    String(artStyle?.visualRules?.narrationPosition ?? "bottom"),
  );
  const [fontSize, setFontSize] = useState(
    Number(artStyle?.visualRules?.fontSize ?? 32),
  );
  const [isDefault, setIsDefault] = useState(Boolean(artStyle?.isDefault));
  const [saving, setSaving] = useState(false);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !basePrompt.trim()) {
      toast.warning("Thiếu thông tin", "Tên phong cách và Base Prompt là bắt buộc.");
      return;
    }

    const nextVisualRules: Record<string, unknown> = {
      ...(artStyle?.visualRules ?? {}),
      borderStyle,
      boxStyle,
      narrationPosition,
      fontSize: Number.isFinite(fontSize) ? fontSize : 32,
    };

    setSaving(true);
    try {
      if (isEdit && artStyle) {
        await apiClient.updateArtStyle(artStyle.id, {
          name: name.trim(),
          description: description.trim() || undefined,
          basePrompt: basePrompt.trim(),
          negativePrompt: negativePrompt.trim() || undefined,
          visualRules: nextVisualRules,
          isDefault,
        });
        toast.success(`Đã cập nhật phong cách "${name.trim()}".`);
      } else {
        const finalSlug = slug.trim() || slugify(name);
        await apiClient.createArtStyle({
          name: name.trim(),
          slug: finalSlug,
          description: description.trim() || undefined,
          basePrompt: basePrompt.trim(),
          negativePrompt: negativePrompt.trim() || undefined,
          visualRules: nextVisualRules,
          isDefault,
        });
        toast.success(`Đã tạo phong cách "${name.trim()}".`);
      }
      await onSaved();
      onClose();
    } catch (error) {
      toast.fromError(error, "Lưu phong cách thất bại");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="sc-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div>
            <EyebrowLabel index={isEdit ? "EDIT" : "NEW"}>
              {isEdit ? "CHỈNH SỬA PHONG CÁCH" : "TẠO PHONG CÁCH MỚI"}
            </EyebrowLabel>
            <h2 className="sc-display mt-2 text-xl">
              {isEdit ? artStyle?.name : "Khai báo Art Style"}
              <span className="text-vermilion">.</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted hover:text-ink"
          >
            Đóng
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="sc-eyebrow block">Tên phong cách *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="VD: Chì Than Editorial"
                className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs text-ink outline-none focus:border-vermilion"
              />
            </div>

            <div>
              <label className="sc-eyebrow block">Slug định danh</label>
              <input
                type="text"
                value={slug}
                disabled={isEdit}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="chi-than-editorial"
                className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs text-ink outline-none focus:border-vermilion disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <label className="sc-eyebrow block">Mô tả ngắn</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú tông cảm xúc, loại nét vẽ, thể loại truyện phù hợp..."
              className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 text-xs text-ink outline-none focus:border-vermilion"
            />
          </div>

          <div>
            <label className="sc-eyebrow block">Base Prompt (tiếng Anh) *</label>
            <textarea
              required
              rows={4}
              value={basePrompt}
              onChange={(e) => setBasePrompt(e.target.value)}
              placeholder="Black and white minimal hand-drawn ink comic illustration on warm off-white paper, clean thin linework..."
              className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs leading-relaxed text-ink outline-none focus:border-vermilion"
            />
          </div>

          <div>
            <label className="sc-eyebrow block">Negative Prompt</label>
            <textarea
              rows={2}
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder="text, speech bubble, watermark, 3d render, photorealistic, neon colors..."
              className="mt-1.5 w-full rounded-md border border-line-strong bg-canvas px-3 py-2 font-mono text-xs leading-relaxed text-ink outline-none focus:border-vermilion"
            />
          </div>

          <div className="border-t border-hairline pt-4">
            <span className="sc-eyebrow block">
              Quy tắc trình bày khi Render (Visual Rules)
            </span>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-[11px] text-ink-secondary">
                  Viền khung
                </label>
                <select
                  value={borderStyle}
                  onChange={(e) => setBorderStyle(e.target.value)}
                  className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
                >
                  <option value="clean_thin">clean_thin</option>
                  <option value="thick_comic">thick_comic</option>
                  <option value="none">none</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-ink-secondary">
                  Hộp lời dẫn
                </label>
                <select
                  value={boxStyle}
                  onChange={(e) => setBoxStyle(e.target.value)}
                  className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
                >
                  <option value="minimal_card">minimal_card</option>
                  <option value="solid_dark">solid_dark</option>
                  <option value="caption_strip">caption_strip</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-ink-secondary">
                  Vị trí lời dẫn
                </label>
                <select
                  value={narrationPosition}
                  onChange={(e) => setNarrationPosition(e.target.value)}
                  className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 text-xs text-ink outline-none focus:border-vermilion"
                >
                  <option value="bottom">bottom</option>
                  <option value="top">top</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-ink-secondary">
                  Cỡ chữ (px)
                </label>
                <input
                  type="number"
                  min={20}
                  max={54}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-vermilion"
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs text-ink-secondary">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--accent-vermilion)]"
            />
            Đặt làm phong cách mặc định cho các truyện mới
          </label>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-hairline pt-4">
          <StudioButton variant="secondary" onClick={onClose}>
            Hủy
          </StudioButton>
          <StudioButton type="submit" disabled={saving}>
            {saving
              ? "Đang lưu..."
              : isEdit
                ? "Lưu thay đổi"
                : "Tạo phong cách"}
          </StudioButton>
        </div>
      </form>
    </div>
  );
}
