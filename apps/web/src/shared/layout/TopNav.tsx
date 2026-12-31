"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStudioTheme } from "@/shared/ui/ThemeProvider";

const API_DOCS_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1"
).replace(/\/api\/v1\/?$/, "/api/docs");

const NAV_ITEMS = [
  { num: "01", label: "Tổng quan", href: "/dashboard", match: ["/dashboard"] },
  { num: "02", label: "Săn truyện", href: "/collector", match: ["/collector"] },
  { num: "03", label: "Kho truyện", href: "/stories", match: ["/stories"] },
  { num: "04", label: "Xưởng Truyện", href: "/comics", match: ["/comics"] },
  { num: "05", label: "Phong cách", href: "/art-styles", match: ["/art-styles"] },
  { num: "06", label: "Hệ thống", href: "/settings", match: ["/settings"] },
  { num: "07", label: "Agent", href: "/agent", match: ["/agent"] },
  { num: "08", label: "Hướng dẫn", href: "/guide", match: ["/guide"] },
] as const;

export function TopNav() {
  const pathname = usePathname() ?? "/dashboard";
  const { theme, toggleTheme } = useStudioTheme();
  const isPaper = theme === "light";

  const isActive = (matches: readonly string[]) =>
    matches.some((prefix) => pathname.startsWith(prefix));

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-canvas/95 backdrop-blur-sm">
      <div className="mx-auto flex min-h-16 max-w-[1520px] flex-wrap items-center justify-between gap-x-5 gap-y-0 px-4 sm:px-6 lg:flex-nowrap lg:px-10">
        {/* Left: Monogram Wordmark ("Pengu.") with Mascot Icon */}
        <Link
          href="/dashboard"
          aria-label="Pengu — Tổng quan"
          className="inline-flex min-h-11 items-center gap-2 font-sans text-[26px] font-extrabold tracking-[-0.06em] text-ink"
        >
          <img
            src="/mascot/head.png"
            alt=""
            width={40}
            height={40}
            className="h-10 w-10 object-contain"
          />
          <span>
            Pengu<span className="text-vermilion">.</span>
          </span>
        </Link>

        {/* Center: Full-height 64px Numbered Navigation with 2px vermilion underline */}
        <nav
          aria-label="Điều hướng chính"
          className="order-3 flex w-full items-center gap-x-5 gap-y-1 overflow-x-auto lg:order-none lg:w-auto lg:gap-x-6"
        >
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.match);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 text-sm whitespace-nowrap transition lg:min-h-16 ${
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
                  {item.num}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Paper Switch + API READY Pill */}
        <div className="flex shrink-0 items-center gap-4">
          <button
            type="button"
            role="switch"
            aria-checked={isPaper}
            onClick={toggleTheme}
            title={
              isPaper
                ? "Chuyển sang nền phòng tối (Darkroom)"
                : "Chuyển sang nền giấy sáng (Paper)"
            }
            className="inline-flex min-h-11 items-center gap-2 text-sm text-ink transition hover:opacity-80"
          >
            <span className="sc-switch" data-checked={isPaper ? "true" : "false"} />
            <span>Paper</span>
          </button>

          <a
            href={API_DOCS_URL}
            target="_blank"
            rel="noreferrer"
            title="Mở Swagger API Docs"
            className="hidden items-center gap-2 rounded-full border border-hairline px-3 py-1.5 font-mono text-xs whitespace-nowrap text-ink transition hover:border-line-strong sm:inline-flex"
          >
            <span
              aria-hidden="true"
              className="h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--status-ok)]"
            />
            <span>API READY</span>
          </a>
        </div>
      </div>
    </header>
  );
}
