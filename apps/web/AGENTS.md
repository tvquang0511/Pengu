<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## StoryCanvas AI — Editorial Frontend Rules ("Darkroom & Archival Print")

When editing or adding any UI in `apps/web/`:

1. **Design Tokens Only (`src/app/globals.css`):** Use `bg-canvas`, `bg-surface`, `bg-elevated`, `text-ink`, `text-ink-secondary`, `text-ink-muted`, `border-hairline`, `border-line-strong`, `bg-vermilion`, `text-vermilion`, `text-vermilion-fg`, `bg-mat`, `.sc-panel`, `.sc-print-mat`, `.sc-tag`.
2. **Strict Anti-AI-Slop Guardrails:**
   - **ZERO** `indigo-*`, `violet-*`, `purple-*`, `sky-*`, `bg-gradient-to-*`, `rounded-2xl`, decorative emojis, or decorative **left accent stripes** (`border-l-2`, `border-l-4`, `border-left: 2px+`) on cards/panels/banners/callouts anywhere in UI JSX. Use clean uniform 1px borders (`border-hairline`) and typographic hierarchy instead.
   - **Sharp `0px` corners** on all panels, buttons, form controls, and print mats (only status pills, switches, and circular `←/→` slide arrows use `rounded-full`).
   - **44px (`min-h-11`)** minimum height for primary controls, inputs, selects, and underline tabs.
3. **Reuse Shared Primitives (`@/shared/ui/primitives`):** Always use `EditorialHeader`, `EyebrowLabel`, `StatusPill`, `StudioButton`, `PrintMatFrame`, `StudioInput`, `StudioTextarea`, `StudioSelect`. Do not wrap pages in a second `<main>` container (`src/app/layout.tsx` already provides the `1360px` frame and editorial footer).
4. **Architecture & Verification:** Keep `src/app/` for route adapters and Next.js special files. Put domain pages, UI, state and feature APIs/types in `src/features/<domain>/`; keep generic transport in `src/shared/api/`, cross-feature types in `src/shared/types/`, app chrome in `src/shared/layout/`, and React providers in `src/providers/`. Keep `src/brand/` limited to Pengu presentation/events. Always verify with `pnpm --filter @storycanvas/web exec tsc --noEmit`.
