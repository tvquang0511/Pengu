"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { StyleReferenceModal } from "@/features/comics/components/StyleReferenceModal";
import {
  apiClient,
  type ComicDetailResponse,
  type ComicVersionDetail,
} from "@/lib/api";
import {
  EyebrowLabel,
  StatusPill,
  StudioButton,
} from "@/shared/ui/primitives";
import type { ArtStyleResponseDto } from "@/types/api";

interface ComicWorkspaceContextValue {
  comicId: string;
  comic: ComicDetailResponse | null;
  activeVersion: ComicVersionDetail | null;
  selectedVersionId: string | null;
  setSelectedVersionId: (id: string) => void;
  loading: boolean;
  refreshComic: () => Promise<void>;
}

const ComicWorkspaceContext = createContext<ComicWorkspaceContextValue | null>(
  null,
);

export function useComicWorkspace() {
  const ctx = useContext(ComicWorkspaceContext);
  if (!ctx) {
    throw new Error(
      "useComicWorkspace must be used inside ComicWorkspaceProvider",
    );
  }
  return ctx;
}

export function ComicWorkspaceProvider({
  comicId,
  children,
}: {
  comicId: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const toast = useToast();

  const [comic, setComic] = useState<ComicDetailResponse | null>(null);
  const [artStyles, setArtStyles] = useState<ArtStyleResponseDto[]>([]);
  const [changingStyle, setChangingStyle] = useState(false);
  const [showStyleRefModal, setShowStyleRefModal] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    null,
  );
  const [loading, setLoading] = useState(true);

  const loadArtStyles = useCallback(async () => {
    try {
      const list = await apiClient.getArtStyles();
      setArtStyles(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadArtStyles();
  }, [loadArtStyles]);

  async function handleChangeArtStyle(newArtStyleId: string) {
    if (!newArtStyleId || newArtStyleId === comic?.artStyleId) return;
    setChangingStyle(true);
    try {
      const updated = await apiClient.updateComicArtStyle(
        comicId,
        newArtStyleId,
      );
      setComic(updated);
      toast.success(
        `Đã đổi phong cách sang "${updated.artStyle?.name ?? "mới"}"`,
        "Bấm Vẽ lại hoặc Render Comic PNG để áp dụng phong cách mới.",
      );
    } catch (error) {
      toast.fromError(error, "Không thể đổi phong cách vẽ");
    } finally {
      setChangingStyle(false);
    }
  }

  const refreshComic = useCallback(async () => {
    try {
      const data = await apiClient.getComicById(comicId);
      setComic(data);
      setSelectedVersionId((prev) => {
        if (prev && data.versions?.some((v) => v.id === prev)) {
          return prev;
        }
        return data.versions?.[0]?.id ?? null;
      });
    } catch (error) {
      toast.fromError(error, "Không tải được thông tin Comic");
    } finally {
      setLoading(false);
    }
  }, [comicId, toast]);

  useEffect(() => {
    void refreshComic();
  }, [refreshComic]);

  const activeVersion = useMemo(() => {
    if (!comic?.versions?.length) return null;
    return (
      comic.versions.find((v) => v.id === selectedVersionId) ??
      comic.versions[0]
    );
  }, [comic, selectedVersionId]);

  const isBusy = useMemo(() => {
    const wfStatus = comic?.workflows?.[0]?.status;
    if (wfStatus === "PENDING" || wfStatus === "RUNNING") return true;
    return Boolean(
      activeVersion?.panels.some((p) => p.status === "GENERATING"),
    );
  }, [comic, activeVersion]);

  useEffect(() => {
    if (!isBusy) return;
    const timer = setInterval(() => {
      void refreshComic();
    }, 2500);
    return () => clearInterval(timer);
  }, [isBusy, refreshComic]);

  const panelStats = useMemo(() => {
    const panels = activeVersion?.panels ?? [];
    const total = panels.length;
    const withImage = panels.filter((p) =>
      p.assets?.some((a) => a.type === "PANEL_IMAGE"),
    ).length;
    const withRender = panels.filter((p) =>
      p.assets?.some((a) => a.type === "COMIC_PAGE"),
    ).length;
    return { total, withImage, withRender };
  }, [activeVersion]);

  const steps = [
    {
      code: "01",
      href: `/comics/${comicId}/storyboard`,
      label: "Kịch bản",
      badge: `${panelStats.total}`,
    },
    {
      code: "02",
      href: `/comics/${comicId}/artwork`,
      label: "Vẽ tranh",
      badge: `${panelStats.withImage}/${panelStats.total}`,
    },
    {
      code: "03",
      href: `/comics/${comicId}/render`,
      label: "Render & Soi slide",
      badge: `${panelStats.withRender}`,
    },
    {
      code: "04",
      href: `/comics/${comicId}/publish`,
      label: "Xuất bản & ZIP",
      badge: comic?.status === "APPROVED" ? "OK" : "",
    },
  ];

  const activeArtStyle = artStyles.find((s) => s.id === comic?.artStyleId);
  const hasStyleRef = Boolean(
    activeArtStyle?.visualRules?.styleReferenceStorageKey,
  );

  return (
    <ComicWorkspaceContext.Provider
      value={{
        comicId,
        comic,
        activeVersion,
        selectedVersionId,
        setSelectedVersionId,
        loading,
        refreshComic,
      }}
    >
      <div>
        {/* Breadcrumb */}
        <div className="flex items-center gap-3 pt-6 text-sm text-ink-secondary">
          <Link
            href="/comics"
            className="inline-flex min-h-11 items-center transition hover:text-ink"
          >
            ← Thư viện Comic
          </Link>
          {comic?.story?.id && (
            <>
              <span>/</span>
              <Link
                href={`/stories/${comic.story.id}`}
                className="inline-flex min-h-11 items-center transition hover:text-ink"
              >
                Truyện gốc
              </Link>
            </>
          )}
        </div>

        {/* Monumental Title + Controls */}
        <section className="flex flex-wrap items-end justify-between gap-5 pt-1 pb-7">
          <div className="min-w-0 flex-1">
            <EyebrowLabel index="XƯỞNG TRUYỆN TRANH" className="mb-2">
              {comic?.status ?? "STUDIO"}
            </EyebrowLabel>
            <h1 className="sc-display text-[clamp(32px,4.8vw,60px)]">
              {comic?.title ?? "Đang tải Comic..."}
              <span className="text-vermilion">.</span>
            </h1>
            {isBusy && (
              <div className="mt-3">
                <StatusPill tone="vermilion" pulse>
                  Đang xử lý nền (tự đồng bộ)
                </StatusPill>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            {artStyles.length > 0 && comic && (
              <>
                <label className="grid gap-1.5 text-xs text-ink-secondary">
                  <span>Phong cách</span>
                  <select
                    value={comic.artStyleId}
                    disabled={changingStyle}
                    onChange={(e) => void handleChangeArtStyle(e.target.value)}
                    className="min-h-11 border border-hairline bg-canvas px-3 text-sm text-ink outline-none focus:border-vermilion disabled:opacity-50"
                  >
                    {artStyles.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </label>

                <StudioButton
                  variant="secondary"
                  className="!text-ink-secondary"
                  onClick={() => setShowStyleRefModal(true)}
                >
                  Ảnh mẫu style · {hasStyleRef ? "OK" : "Chưa có"}
                </StudioButton>
              </>
            )}

            {comic?.versions && comic.versions.length > 0 && (
              <label className="grid gap-1.5 text-xs text-ink-secondary">
                <span>Phiên bản</span>
                <select
                  value={activeVersion?.id ?? ""}
                  onChange={(e) => setSelectedVersionId(e.target.value)}
                  className="min-h-11 border border-hairline bg-canvas px-3 font-mono text-sm text-ink outline-none focus:border-vermilion"
                >
                  {comic.versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.versionNumber} ({v.totalPanels} khung)
                    </option>
                  ))}
                </select>
              </label>
            )}

            <StudioButton
              variant="secondary"
              onClick={() => void refreshComic()}
            >
              Làm mới
            </StudioButton>
          </div>
        </section>

        {/* 4-Step Architectural Underline Stepper */}
        <nav
          aria-label="Các bước làm comic"
          className="mb-6 flex flex-wrap gap-x-6 border-b border-hairline"
        >
          {steps.map((step) => {
            const active = pathname === step.href;
            return (
              <Link
                key={step.href}
                href={step.href}
                aria-current={active ? "step" : undefined}
                className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 text-sm transition ${
                  active
                    ? "border-vermilion text-ink"
                    : "border-transparent text-ink-secondary hover:text-ink"
                }`}
              >
                <span
                  className={`font-mono text-xs ${
                    active ? "text-vermilion" : "text-ink-secondary"
                  }`}
                >
                  {step.code}
                </span>
                <span>{step.label}</span>
                {step.badge && (
                  <span className="font-mono text-xs text-ink-muted">
                    ({step.badge})
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Active Step Content */}
        <div>
          {loading ? (
            <div className="sc-panel p-12 text-center font-mono text-xs uppercase tracking-[0.12em] text-ink-secondary">
              Đang tải dữ liệu bộ Comic...
            </div>
          ) : !comic ? (
            <div className="sc-panel p-12 text-center">
              <p className="text-sm text-ink-secondary">
                Không tìm thấy Comic này.
              </p>
              <Link
                href="/comics"
                className="mt-3 inline-block font-mono text-xs text-vermilion underline"
              >
                ← Quay lại Thư viện Comic
              </Link>
            </div>
          ) : (
            children
          )}
        </div>
      </div>

      {showStyleRefModal && activeArtStyle && (
        <StyleReferenceModal
          artStyle={activeArtStyle}
          onClose={() => setShowStyleRefModal(false)}
          onUpdated={async () => {
            await loadArtStyles();
            await refreshComic();
          }}
        />
      )}
    </ComicWorkspaceContext.Provider>
  );
}
