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
        `Đã đổi phong cách vẽ sang "${updated.artStyle?.name ?? "mới"}"`,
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
      href: `/comics/${comicId}/storyboard`,
      label: "1. Kịch bản khung",
      badge: `${panelStats.total} panels`,
    },
    {
      href: `/comics/${comicId}/artwork`,
      label: "2. Nhân vật & Vẽ tranh",
      badge: `${panelStats.withImage}/${panelStats.total} ảnh`,
    },
    {
      href: `/comics/${comicId}/render`,
      label: "3. Render & Soi slide",
      badge: `${panelStats.withRender} slides`,
    },
    {
      href: `/comics/${comicId}/publish`,
      label: "4. Xuất bản & ZIP",
      badge: comic?.status === "APPROVED" ? "Đã duyệt" : "Sẵn sàng",
    },
  ];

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
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {/* Top Breadcrumb + Title + Version Switcher */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Link href="/comics" className="hover:text-indigo-600">
                ← Thư viện Comic
              </Link>
              {comic?.story?.id && (
                <>
                  <span>/</span>
                  <Link
                    href={`/stories/${comic.story.id}`}
                    className="hover:text-indigo-600"
                  >
                    Truyện gốc
                  </Link>
                </>
              )}
            </div>
            <h1 className="mt-1 text-lg font-bold text-zinc-900 dark:text-zinc-100">
              {comic?.title ?? "Đang tải Comic..."}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              {comic?.artStyle?.name && (
                <span className="rounded bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  Style: {comic.artStyle.name}
                </span>
              )}
              {comic?.status && (
                <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  {comic.status}
                </span>
              )}
              {isBusy && (
                <span className="animate-pulse rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  ● Đang xử lý nền (tự cập nhật)...
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {artStyles.length > 0 && comic && (
              <>
                <label className="flex items-center gap-1.5 text-xs text-zinc-500">
                  <span className="hidden sm:inline">Phong cách:</span>
                  <select
                    value={comic.artStyleId}
                    disabled={changingStyle}
                    onChange={(e) => void handleChangeArtStyle(e.target.value)}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 outline-none focus:border-indigo-500 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    {artStyles.map((st) => (
                      <option key={st.id} value={st.id}>
                        🎨 {st.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setShowStyleRefModal(true)}
                  className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
                  title="Tải ảnh mẫu phong cách (Style Reference) cho ArtStyle đang chọn"
                >
                  🖼{" "}
                  {artStyles.find((s) => s.id === comic.artStyleId)?.visualRules
                    ?.styleReferenceStorageKey
                    ? "Ảnh mẫu ✓"
                    : "Gắn ảnh mẫu"}
                </button>
              </>
            )}
            {comic?.versions && comic.versions.length > 0 && (
              <select
                value={activeVersion?.id ?? ""}
                onChange={(e) => setSelectedVersionId(e.target.value)}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900"
              >
                {comic.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Version v{v.versionNumber} ({v.totalPanels} khung)
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void refreshComic()}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
            >
              Làm mới
            </button>
          </div>
        </div>

        {/* 4-Step Horizontal Stepper */}
        <nav className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm sm:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-900">
          {steps.map((step) => {
            const active = pathname === step.href;
            return (
              <Link
                key={step.href}
                href={step.href}
                className={`flex flex-col rounded-xl px-3.5 py-2.5 transition ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                }`}
              >
                <span className="text-xs font-semibold">{step.label}</span>
                <span
                  className={`mt-0.5 text-[11px] ${
                    active ? "text-indigo-100" : "text-zinc-500"
                  }`}
                >
                  {step.badge}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Active Step Content */}
        <div className="mt-5">
          {loading ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-12 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
              Đang tải dữ liệu bộ Comic...
            </div>
          ) : !comic ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-sm text-zinc-600">Không tìm thấy Comic này.</p>
              <Link
                href="/comics"
                className="mt-3 inline-block text-xs text-indigo-600 underline"
              >
                ← Quay lại Thư viện Comic
              </Link>
            </div>
          ) : (
            children
          )}
        </div>
      </div>
      {showStyleRefModal &&
        comic &&
        artStyles.find((s) => s.id === comic.artStyleId) && (
          <StyleReferenceModal
            artStyle={artStyles.find((s) => s.id === comic.artStyleId)!}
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
