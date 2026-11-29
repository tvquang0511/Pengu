"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const API_DOCS_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1"
).replace(/\/api\/v1\/?$/, "/api/docs");

export function TopNav() {
  const pathname = usePathname();

  const isCollector = pathname?.startsWith("/collector");
  const isStudio = pathname === "/";

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/collector"
            className="flex items-center gap-2 text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
              SC
            </span>
            <span>StoryCanvas AI</span>
          </Link>

          <nav className="flex items-center gap-1">
            <Link
              href="/collector"
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                isCollector
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              1. Thu thập nội dung (Collector)
            </Link>
            <Link
              href="/"
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                isStudio
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              2. Xưởng tạo Comic (Studio)
            </Link>
          </nav>
        </div>

        <a
          href={API_DOCS_URL}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          Swagger API Docs ↗
        </a>
      </div>
    </header>
  );
}
