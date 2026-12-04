"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { ArtStyleFormModal } from "@/features/comics/components/ArtStyleFormModal";
import { StyleReferenceModal } from "@/features/comics/components/StyleReferenceModal";
import { apiClient } from "@/lib/api";
import {
  EditorialHeader,
  PrintMatFrame,
  StudioButton,
} from "@/shared/ui/primitives";
import type { ArtStyleResponseDto } from "@/types/api";

export default function ArtStylesPage() {
  const toast = useToast();
  const [styles, setStyles] = useState<ArtStyleResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refModalStyle, setRefModalStyle] =
    useState<ArtStyleResponseDto | null>(null);
  const [formModalState, setFormModalState] = useState<{
    open: boolean;
    style: ArtStyleResponseDto | null;
  }>({ open: false, style: null });
  const [updatingDefaultId, setUpdatingDefaultId] = useState<string | null>(
    null,
  );

  const loadStyles = useCallback(async () => {
    try {
      const data = await apiClient.getArtStyles();
      setStyles(data);
      setRefModalStyle((prev) =>
        prev ? (data.find((item) => item.id === prev.id) ?? null) : null,
      );
    } catch (error) {
      toast.fromError(error, "Không thể tải danh sách phong cách");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadStyles();
  }, [loadStyles]);

  async function handleSetDefault(style: ArtStyleResponseDto) {
    setUpdatingDefaultId(style.id);
    try {
      await apiClient.updateArtStyle(style.id, { isDefault: true });
      toast.success(`Đã đặt “${style.name}” làm mặc định.`);
      await loadStyles();
    } catch (error) {
      toast.fromError(error, "Không thể cập nhật mặc định");
    } finally {
      setUpdatingDefaultId(null);
    }
  }

  return (
    <div>
      <EditorialHeader
        eyebrow="PHÒNG RỬA ẢNH"
        eyebrowIndex="05"
        title="Kho phong cách"
        serifSubtitle="Một nét vẽ nhất quán cho cả tập truyện."
        actions={
          <StudioButton
            onClick={() => setFormModalState({ open: true, style: null })}
          >
            + Tạo phong cách mới
          </StudioButton>
        }
      />

      {/* Section Header matching prototype */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
        <h2 className="text-[22px] font-bold tracking-[-0.045em] text-ink">
          Bộ mẫu của studio
        </h2>
        <span className="font-mono text-xs tracking-[0.09em] text-ink-secondary">
          {String(styles.length).padStart(2, "0")} PHONG CÁCH
        </span>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="sc-panel h-96 animate-pulse" />
          ))}
        </div>
      ) : styles.length === 0 ? (
        <div className="sc-panel p-12 text-center text-sm text-ink-secondary">
          Chưa có phong cách nào. Tạo phong cách đầu tiên để bắt đầu sinh ảnh.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {styles.map((style, idx) => {
            const hasRef = Boolean(style.visualRules?.styleReferenceStorageKey);
            const cacheKey = style.visualRules?.styleReferenceUpdatedAt ?? "1";
            const borderRule = String(
              style.visualRules?.borderStyle ?? "clean_thin",
            );
            const boxRule = String(
              style.visualRules?.boxStyle ?? "minimal_card",
            );

            return (
              <article
                key={style.id}
                className="sc-panel flex min-w-0 flex-col justify-between"
              >
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="break-all font-mono text-xs text-ink-secondary">
                      STYLE {String(idx + 1).padStart(2, "0")} · {style.slug}
                    </span>
                    {style.isDefault && (
                      <span className="rounded-full bg-vermilion px-2.5 py-0.5 text-xs font-semibold text-vermilion-fg">
                        Mặc định
                      </span>
                    )}
                  </div>

                  <h2 className="text-[22px] leading-tight font-bold tracking-[-0.04em] text-ink">
                    {style.name}
                  </h2>

                  <button
                    type="button"
                    onClick={() => setRefModalStyle(style)}
                    className="block w-full text-left transition hover:opacity-95"
                    title="Nhấn để xem hoặc đổi ảnh mẫu"
                  >
                    <PrintMatFrame frameCode="IMAGE 1 · STYLE REF">
                      {hasRef ? (
                        <img
                          src={apiClient.getArtStyleReferenceUrl(
                            style.id,
                            cacheKey,
                          )}
                          alt={style.name}
                          className="aspect-[4/3] w-full object-cover"
                        />
                      ) : (
                        <div className="grid aspect-[4/3] w-full place-items-center text-xs text-[#302a23]">
                          Chưa có ảnh mẫu
                        </div>
                      )}
                    </PrintMatFrame>
                  </button>

                  {style.basePrompt && (
                    <div className="border-t border-hairline pt-3">
                      <div className="mb-1 font-mono text-xs text-ink-secondary">
                        BASE PROMPT
                      </div>
                      <p className="line-clamp-3 font-mono text-xs whitespace-pre-wrap break-words text-ink">
                        {style.basePrompt}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <span className="sc-tag">border:{borderRule}</span>
                    <span className="sc-tag">box:{boxRule}</span>
                    <span className="sc-tag">
                      ref:{hasRef ? "READY" : "MISSING"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-hairline p-3">
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setRefModalStyle(style)}
                  >
                    Ảnh mẫu
                  </StudioButton>
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setFormModalState({ open: true, style })}
                  >
                    Chỉnh sửa
                  </StudioButton>
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    disabled={style.isDefault || updatingDefaultId === style.id}
                    onClick={() => void handleSetDefault(style)}
                  >
                    {updatingDefaultId === style.id
                      ? "Đang đặt..."
                      : "Đặt mặc định"}
                  </StudioButton>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {refModalStyle && (
        <StyleReferenceModal
          artStyle={refModalStyle}
          onClose={() => setRefModalStyle(null)}
          onUpdated={loadStyles}
        />
      )}

      {formModalState.open && (
        <ArtStyleFormModal
          artStyle={formModalState.style}
          onClose={() => setFormModalState({ open: false, style: null })}
          onSaved={loadStyles}
        />
      )}
    </div>
  );
}
