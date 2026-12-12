"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "@/providers/ToastProvider";
import { apiClient, downloadFileFromApi } from "@/lib/api";
import { EditorialHeader, StudioButton } from "@/shared/ui/primitives";
import type { ComicResponseDto } from "@/features/comics/types";
import type { StoryResponseDto } from "@/shared/types/story";
import type { HealthDetailsResponseDto } from "@/shared/types/system";

function ServiceIcon({ index }: { index: number }) {
  const paths = [
    "M4 6v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0",
    "m3 10 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5",
    "M4 7h16v13H4zM8 7V4h8v3m-6 6h4",
    "M12 2q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10Z",
  ];
  return (
    <svg
      className="h-5 w-5 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden="true"
    >
      <path d={paths[index]} />
      {index === 0 && <ellipse cx="12" cy="6" rx="8" ry="3" />}
    </svg>
  );
}

export default function DashboardPage() {
  const toast = useToast();
  const [comics, setComics] = useState<ComicResponseDto[]>([]);
  const [stories, setStories] = useState<StoryResponseDto[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [health, setHealth] = useState<HealthDetailsResponseDto | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [comicsData, storiesData, candidatesData, healthData] =
        await Promise.all([
          apiClient.getComics(),
          apiClient.getStories(),
          apiClient
            .getDiscoveryCandidates({ decision: "PENDING" })
            .catch(() => []),
          apiClient.getHealthDetails().catch(() => null),
        ]);
      setComics(comicsData);
      setStories(storiesData);
      setPendingCount(candidatesData.length);
      setHealth(healthData);
    } catch (error) {
      toast.fromError(error, "Không tải được dữ liệu tổng quan");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const metrics = useMemo(() => {
    let renderedComics = 0;
    let inProgressComics = 0;

    for (const c of comics) {
      const panels = c.versions?.[0]?.panels ?? [];
      const hasRender = panels.some((p) =>
        p.assets?.some((a) => a.type === "COMIC_PAGE"),
      );
      if (hasRender) renderedComics += 1;
      if (c.status !== "APPROVED") inProgressComics += 1;
    }

    return [
      { idx: "01", label: "Ứng viên chờ duyệt", value: pendingCount },
      { idx: "02", label: "Truyện sẵn sàng", value: stories.length },
      { idx: "03", label: "Đang sản xuất", value: inProgressComics },
      { idx: "04", label: "Sẵn sàng đăng", value: renderedComics },
    ];
  }, [comics, stories, pendingCount]);

  const recentComics = useMemo(() => comics.slice(0, 4), [comics]);

  const services = [
    {
      name: "PostgreSQL",
      desc: "Cơ sở dữ liệu",
      stat: health ? `${health.checks.database.latencyMs} ms` : "—",
      ok:
        health?.checks.database.status === "ok" ||
        health?.checks.database.status === "up",
    },
    {
      name: "Redis",
      desc: "Hàng đợi tác vụ",
      stat: health ? `${health.checks.redis.latencyMs} ms` : "—",
      ok:
        health?.checks.redis.status === "ok" ||
        health?.checks.redis.status === "up",
    },
    {
      name: "MinIO S3",
      desc: "Kho lưu trữ ảnh",
      stat: health?.checks.storage.status ? "Sẵn sàng" : "—",
      ok:
        health?.checks.storage.status === "ok" ||
        health?.checks.storage.status === "up",
    },
    {
      name: "AI Providers",
      desc: "Dịch vụ tạo ảnh",
      stat: "Sẵn sàng",
      ok: true,
    },
  ];

  return (
    <div>
      <EditorialHeader
        eyebrowIndex="01"
        eyebrow="STUDIO ĐIỀU PHỐI"
        title="Tổng quan"
        serifSubtitle="Một nhịp nhìn bao quát xưởng truyện hôm nay."
        actions={
          <Link href="/stories">
            <StudioButton variant="primary">+ Nhập truyện mới</StudioButton>
          </Link>
        }
      />

      {/* 4-column Architectural Stat Strip */}
      <section
        aria-label="Số liệu xưởng"
        className="grid grid-cols-2 border border-hairline bg-surface sm:grid-cols-4"
      >
        {metrics.map((m, i) => (
          <div
            key={m.idx}
            className={`px-[22px] pt-[17px] pb-[14px] ${
              i > 0 ? "sm:border-l sm:border-hairline" : ""
            } ${i >= 2 ? "border-t border-hairline sm:border-t-0" : ""} ${
              i % 2 === 1 ? "border-l border-hairline sm:border-l" : ""
            }`}
          >
            <div className="flex items-center gap-3 text-sm text-ink-secondary">
              <span className="font-mono text-xs">{m.idx}</span>
              <span>{m.label}</span>
            </div>
            <strong className="mt-1 block font-mono text-[38px] leading-tight font-medium tracking-[-0.06em] text-ink tabular-nums">
              {loading ? "—" : m.value}
            </strong>
          </div>
        ))}
      </section>

      {/* Main 2-column Asymmetric Layout (2.05fr / 1fr) */}
      <div className="mt-8 grid gap-7 lg:grid-cols-[minmax(0,2.05fr)_minmax(0,1fr)]">
        {/* Left: Continue Working */}
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[22px] font-bold tracking-[-0.045em] text-ink">
              Tiếp tục làm việc
            </h2>
            <Link
              href="/comics"
              className="font-mono text-xs tracking-[0.09em] text-ink-secondary transition hover:text-vermilion"
            >
              {String(comics.length).padStart(2, "0")} BẢN THẢO →
            </Link>
          </div>

          {loading ? (
            <div className="sc-panel p-10 text-center font-mono text-xs text-ink-secondary">
              ĐANG TẢI DỮ LIỆU XƯỞNG...
            </div>
          ) : recentComics.length === 0 ? (
            <div className="sc-panel p-12 text-center">
              <p className="sc-serif-italic text-lg text-ink-secondary">
                Chưa có bản thảo Comic nào được khởi tạo.
              </p>
              <Link href="/stories" className="mt-4 inline-block">
                <StudioButton variant="primary">
                  Tạo bộ Comic đầu tiên →
                </StudioButton>
              </Link>
            </div>
          ) : (
            <div className="sc-panel divide-y divide-hairline">
              {recentComics.map((comic, idx) => {
                const version = comic.versions?.[0];
                const panels = version?.panels ?? [];
                const total = version?.totalPanels ?? panels.length;
                let genCount = 0;
                let renderCount = 0;
                let thumbId: string | null = null;
                let firstPanelImg: string | null = null;

                for (const p of panels) {
                  const pImg = p.assets?.find((a) => a.type === "PANEL_IMAGE");
                  const rImg = p.assets?.find((a) => a.type === "COMIC_PAGE");
                  if (pImg) {
                    genCount += 1;
                    if (!firstPanelImg) firstPanelImg = pImg.id;
                  }
                  if (rImg) {
                    renderCount += 1;
                    if (!thumbId) thumbId = rImg.id;
                  }
                }
                const previewId = thumbId ?? firstPanelImg;
                const nextHref =
                  renderCount > 0
                    ? `/comics/${comic.id}/render`
                    : genCount > 0
                      ? `/comics/${comic.id}/artwork`
                      : `/comics/${comic.id}/storyboard`;

                return (
                  <article
                    key={comic.id}
                    className="flex flex-wrap items-center gap-4 px-4 py-3 sm:flex-nowrap"
                  >
                    <Link
                      href={nextHref}
                      aria-label={`Mở ${comic.title}`}
                      className="block w-[68px] shrink-0 aspect-[4/5] bg-mat p-[5px]"
                    >
                      {previewId ? (
                        <img
                          src={apiClient.getAssetContentUrl(previewId)}
                          alt={comic.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[#dbd3c6] font-mono text-[10px] text-[#5c544b]">
                          EMPTY
                        </div>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="mb-1 font-mono text-xs text-ink-secondary">
                        BẢN IN / {String(idx + 1).padStart(2, "0")}
                      </div>
                      <Link
                        href={nextHref}
                        className="block truncate text-lg font-bold tracking-[-0.02em] text-ink transition hover:text-vermilion"
                      >
                        {comic.title}
                      </Link>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <span className="sc-tag">
                          {comic.artStyle?.name ?? "Mặc định"}
                        </span>
                        <span className="text-xs text-ink-secondary">
                          {genCount}/{total} ảnh •{" "}
                          {renderCount > 0
                            ? `${renderCount} trang`
                            : "Bản nháp"}
                        </span>
                      </div>
                    </div>

                    <div className="flex w-full shrink-0 flex-wrap gap-2 sm:w-auto">
                      <Link href={nextHref}>
                        <StudioButton variant="secondary">
                          Tiếp tục →
                        </StudioButton>
                      </Link>
                      {renderCount > 0 && version && (
                        <StudioButton
                          variant="secondary"
                          className="!text-ink-secondary"
                          onClick={() =>
                            void downloadFileFromApi(
                              apiClient.getVersionExportZipUrl(
                                comic.id,
                                version.id,
                              ),
                              `pengu-v${version.versionNumber}.zip`,
                            ).catch((err) =>
                              toast.fromError(err, "Tải ZIP thất bại"),
                            )
                          }
                        >
                          Tải ZIP
                        </StudioButton>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Infrastructure */}
        <aside>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-[22px] font-bold tracking-[-0.045em] text-ink">
              Hạ tầng
            </h2>
            <span className="font-mono text-xs tracking-[0.09em] text-ink-secondary">
              VẬN HÀNH
            </span>
          </div>

          <div className="sc-panel divide-y divide-hairline">
            {services.map((svc, idx) => (
              <div
                key={svc.name}
                className="flex items-center gap-3 px-4 py-3.5"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center border border-hairline text-ink-secondary">
                  <ServiceIcon index={idx} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-ink">{svc.name}</div>
                  <div className="text-xs text-ink-secondary">{svc.desc}</div>
                </div>
                <span className="flex items-center gap-2 font-mono text-xs text-ink">
                  <span
                    aria-hidden="true"
                    className={`h-[5px] w-[5px] shrink-0 rounded-full ${
                      svc.ok
                        ? "bg-[var(--status-ok)]"
                        : "bg-[var(--status-warn)]"
                    }`}
                  />
                  {svc.stat}
                </span>
              </div>
            ))}

            <Link
              href="/settings"
              className="flex min-h-11 items-center justify-between px-4 font-semibold text-ink transition hover:bg-canvas"
            >
              <span>Mở Hệ thống</span>
              <span>→</span>
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
