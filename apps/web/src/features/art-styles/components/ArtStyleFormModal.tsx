"use client";

import { useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import { apiClient } from "@/lib/api";
import {
  STORY_DIRECTIONS,
  type StoryDirectionId,
} from "@/features/comics/config/story-directions";
import { StudioButton } from "@/shared/ui/primitives";
import type { ArtStyleResponseDto } from "@/features/art-styles/types";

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
  const initialSupportedDirections: StoryDirectionId[] = Array.isArray(
    artStyle?.visualRules?.supportedDirections,
  )
    ? (artStyle.visualRules.supportedDirections as StoryDirectionId[])
    : artStyle?.visualRules?.visualMode === "SYMBOLIC_ABSTRACT"
      ? [
          "SYMBOLIC_ABSTRACT",
          "SINGLE_OBJECT_TIMELINE",
          "TEXT_MESSAGE_DIARY",
          "LISTICLE_HEALING",
        ]
      : ["CHARACTER_COMIC", "POV_FIRST_PERSON"];

  const [supportedDirections, setSupportedDirections] = useState<
    StoryDirectionId[]
  >(initialSupportedDirections);
  const [accentColorName, setAccentColorName] = useState(
    String(artStyle?.visualRules?.accentColorName ?? "crimson red marker"),
  );
  const [borderStyle, setBorderStyle] = useState(
    String(artStyle?.visualRules?.borderStyle ?? "sketchy-ink"),
  );
  const [boxStyle, setBoxStyle] = useState(
    String(artStyle?.visualRules?.boxStyle ?? "sketchy-rect"),
  );
  const [narrationPosition, setNarrationPosition] = useState(
    String(artStyle?.visualRules?.narrationPosition ?? "top-center"),
  );
  const [fontSize, setFontSize] = useState(
    Number(artStyle?.visualRules?.fontSize ?? 32),
  );
  const [isDefault, setIsDefault] = useState(Boolean(artStyle?.isDefault));
  const [saving, setSaving] = useState(false);

  function toggleSupportedDirection(dirId: StoryDirectionId) {
    setSupportedDirections((prev) => {
      if (prev.includes(dirId)) {
        return prev.length > 1 ? prev.filter((d) => d !== dirId) : prev;
      }
      return [...prev, dirId];
    });
  }

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !basePrompt.trim()) {
      toast.warning(
        "Thiếu thông tin",
        "Tên phong cách và Base Prompt là bắt buộc.",
      );
      return;
    }

    const supportsSymbolic = supportedDirections.some(
      (d) =>
        d === "SYMBOLIC_ABSTRACT" ||
        d === "SINGLE_OBJECT_TIMELINE" ||
        d === "LISTICLE_HEALING",
    );
    const nextVisualRules: Record<string, unknown> = {
      ...(artStyle?.visualRules ?? {}),
      supportedDirections,
      visualMode:
        supportedDirections.length === 1 &&
        supportedDirections[0] === "SYMBOLIC_ABSTRACT"
          ? "SYMBOLIC_ABSTRACT"
          : "CHARACTER_COMIC",
      borderStyle,
      boxStyle,
      narrationPosition,
      fontSize: Number.isFinite(fontSize) ? fontSize : 32,
      preserveWhitespace:
        boxStyle === "none" ||
        Boolean(artStyle?.visualRules?.preserveWhitespace ?? false),
      ...(supportsSymbolic
        ? {
            accentColorName:
              accentColorName.trim() || "crimson red marker",
          }
        : {}),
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="sc-panel max-h-[90dvh] w-[min(92vw,580px)] overflow-auto p-5"
      >
        <h2>{isEdit ? "Chỉnh sửa phong cách" : "Tạo phong cách mới"}</h2>

        <div className="mt-4 grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-2">
              <span>Tên phong cách *</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="VD: Chì Than Editorial"
                className="w-full"
              />
            </label>

            <label className="grid gap-2">
              <span>Slug</span>
              <input
                type="text"
                value={slug}
                disabled={isEdit}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="chi-than-editorial"
                className="w-full font-mono disabled:opacity-60"
              />
            </label>
          </div>

          <label className="grid gap-2">
            <span>Mô tả ngắn</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú tông cảm xúc, loại nét vẽ..."
              className="w-full"
            />
          </label>

          <label className="grid gap-2">
            <span>Prompt chính (Base Prompt) *</span>
            <textarea
              required
              rows={3}
              value={basePrompt}
              onChange={(e) => setBasePrompt(e.target.value)}
              placeholder="Black and white minimal hand-drawn ink comic illustration..."
              className="w-full font-mono"
            />
          </label>

          <label className="grid gap-2">
            <span>Prompt loại trừ (Negative Prompt)</span>
            <textarea
              rows={2}
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder="text, speech bubble, watermark, 3d render..."
              className="w-full font-mono"
            />
          </label>

          <div className="grid gap-2 border border-hairline bg-canvas p-3">
            <span className="font-mono text-xs uppercase tracking-[0.08em] text-ink">
              Tương thích với các Hướng đi kể chuyện
            </span>
            <div className="grid gap-2 sm:grid-cols-2">
              {STORY_DIRECTIONS.map((dir) => {
                const checked = supportedDirections.includes(dir.id);
                return (
                  <label
                    key={dir.id}
                    className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSupportedDirection(dir.id)}
                      className="accent-[var(--accent)]"
                    />
                    <span>{dir.name}</span>
                  </label>
                );
              })}
            </div>
            <label className="mt-1 grid gap-1 text-xs text-ink-secondary">
              <span>Màu điểm nhấn mặc định (dùng cho hướng tối giản)</span>
              <input
                type="text"
                value={accentColorName}
                onChange={(e) => setAccentColorName(e.target.value)}
                placeholder="crimson red marker"
                className="w-full font-mono"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <label className="grid gap-2">
              <span>Viền khung</span>
              <select
                value={borderStyle}
                onChange={(e) => setBorderStyle(e.target.value)}
              >
                <option value="sketchy-ink">sketchy-ink</option>
                <option value="clean-solid">clean-solid</option>
                <option value="none">none</option>
              </select>
            </label>

            <label className="grid gap-2">
              <span>Hộp chữ</span>
              <select
                value={boxStyle}
                onChange={(e) => setBoxStyle(e.target.value)}
              >
                <option value="sketchy-rect">sketchy-rect</option>
                <option value="clean-double">clean-double</option>
                <option value="rounded-card">rounded-card</option>
                <option value="subtitle-bar">subtitle-bar</option>
                <option value="none">none (không khung)</option>
              </select>
            </label>

            <label className="grid gap-2">
              <span>Vị trí</span>
              <select
                value={narrationPosition}
                onChange={(e) => setNarrationPosition(e.target.value)}
              >
                <option value="top-center">top-center</option>
                <option value="top-left">top-left</option>
                <option value="bottom-center">bottom-center</option>
              </select>
            </label>

            <label className="grid gap-2">
              <span>Cỡ chữ</span>
              <input
                type="number"
                min={20}
                max={54}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full font-mono"
              />
            </label>
          </div>

          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 justify-self-start border border-hairline px-3 font-semibold">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Đặt mặc định</span>
          </label>

          <div className="flex gap-2 pt-2">
            <StudioButton variant="secondary" onClick={onClose}>
              Đóng
            </StudioButton>
            <StudioButton type="submit" disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu phong cách"}
            </StudioButton>
          </div>
        </div>
      </form>
    </div>
  );
}
