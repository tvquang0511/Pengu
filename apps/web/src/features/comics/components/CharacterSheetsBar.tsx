"use client";

import { apiClient, type CharacterReferenceDetail } from "@/lib/api";

interface CharacterItem {
  id: string;
  name: string;
  description?: string | null;
  references?: CharacterReferenceDetail[];
}

interface CharacterSheetsBarProps {
  characters: CharacterItem[];
  onGenerateSheet: (characterId: string) => Promise<void>;
}

export function CharacterSheetsBar({
  characters,
  onGenerateSheet,
}: CharacterSheetsBarProps) {
  if (characters.length === 0) return null;

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-500">
        Bảng tham chiếu nhân vật (Character Sheets)
      </h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {characters.map((ch) => {
          const primaryRef = ch.references?.[0];
          return (
            <div
              key={ch.id}
              className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800"
            >
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-950">
                {primaryRef ? (
                  <img
                    src={apiClient.getCharacterReferenceUrl(primaryRef.id)}
                    alt={ch.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-lg text-zinc-400">
                    👤
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold">{ch.name}</div>
                <div className="truncate text-[11px] text-zinc-500">
                  {ch.description || "Nhân vật"}
                </div>
                <button
                  type="button"
                  onClick={() => void onGenerateSheet(ch.id)}
                  className="mt-1.5 rounded border border-zinc-300 px-2 py-0.5 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-700"
                >
                  Vẽ Sheet
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
