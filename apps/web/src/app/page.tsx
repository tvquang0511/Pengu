import { ComicStatus, StoryStatus } from "@storycanvas/contracts";

export default function Home() {
  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 p-8 dark:bg-zinc-950">
      <main className="w-full max-w-3xl rounded-2xl border border-zinc-200 bg-white p-10 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-6 dark:border-zinc-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              StoryCanvas AI
            </h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Hybrid AI Comic Generation &amp; Content Intelligence Engine
            </p>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            Monorepo Ready
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <div className="text-xs font-medium uppercase text-zinc-400">
              Default Story Status
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {StoryStatus.DRAFT}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <div className="text-xs font-medium uppercase text-zinc-400">
              Default Comic Status
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {ComicStatus.DRAFT}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
