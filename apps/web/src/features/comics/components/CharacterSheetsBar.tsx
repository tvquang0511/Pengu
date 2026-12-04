"use client";

import { apiClient, type CharacterReferenceDetail } from "@/lib/api";
import { EyebrowLabel, StudioButton } from "@/shared/ui/primitives";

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
    <section className="sc-panel p-5">
      <EyebrowLabel index="CAST">
        BẢNG THAM CHIẾU NHÂN VẬT (CHARACTER SHEETS)
      </EyebrowLabel>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {characters.map((ch) => {
          const primaryRef = ch.references?.[0];
          return (
            <div
              key={ch.id}
              className="flex items-center gap-3.5 border border-hairline bg-canvas p-3"
            >
              <div className="h-16 w-16 shrink-0 overflow-hidden border border-hairline bg-surface">
                {primaryRef ? (
                  <img
                    src={apiClient.getCharacterReferenceUrl(primaryRef.id)}
                    alt={ch.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-mono text-[10px] uppercase text-ink-muted">
                    N/A
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-ink">
                  {ch.name}
                </div>
                <div className="truncate text-[11px] text-ink-secondary">
                  {ch.description || "Nhân vật"}
                </div>
                <div className="mt-2">
                  <StudioButton
                    variant="secondary"
                    size="sm"
                    onClick={() => void onGenerateSheet(ch.id)}
                  >
                    Vẽ Sheet
                  </StudioButton>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
