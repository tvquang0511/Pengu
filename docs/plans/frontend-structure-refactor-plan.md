# Frontend Structure Refactor Plan

> Status: **Planning**  
> Scope: Restructure `apps/web/src` so product code is organized by feature, route files stay thin, and shared code remains genuinely reusable. This plan is structural; it does not prescribe a visual redesign or product behavior change.

## 1. Goals

- Make it clear where to find and add code for each product area.
- Reduce oversized route and component files by extracting cohesive pieces of UI and state.
- Standardize the current mix of `components/<domain>` and `features/<domain>`.
- Keep Next.js App Router route conventions in `app/` while moving feature implementation into feature folders.
- Keep shared UI, API transport, layout, and utilities independent from product-specific features.
- Make the refactor incremental, reviewable, and behavior-preserving.

## 2. Current state and observations

The frontend is a Next.js App Router application under `apps/web/src`. It already has a partial feature-first area for comics, shared UI primitives, API modules, general components, and route pages. The main inconsistency is that domain UI is split between `components/` and `features/`, while many route `page.tsx` files contain substantial page implementation.

Files that warrant review before splitting include:

| Area | Current examples | Observation |
|---|---|---|
| Discovery | `components/discovery/SourcesManager.tsx`, `CollectorInbox.tsx` | Large components; inspect whether forms, filters, list/detail state and API orchestration can be separated into cohesive pieces. |
| Stories | `app/stories/page.tsx`, `app/stories/[id]/page.tsx` | Route files are relatively large and likely combine route concerns with page UI/state. |
| Comics | `app/comics/page.tsx`, `app/comics/[id]/storyboard/page.tsx`, `components/comics/ComicWorkspaceContext.tsx` | Comic-related implementation spans route pages, `components/`, and `features/comics/`. |
| Settings / guide | `app/settings/page.tsx`, `app/guide/page.tsx` | Large pages; split only where distinct responsibilities emerge. |
| Social / studio | `components/social/*`, `components/studio/*` | Group by product capability; determine whether studio components belong to comics, social export, or a separate studio feature. |
| API | `lib/api/*.api.ts`, `lib/api/client.ts`, `types/api.ts` | API transport is shared, but feature endpoints and response types should live close to their domain where that improves discoverability. |

File size is a signal for inspection, not an automatic split criterion. Avoid creating tiny one-use files simply to lower line counts.

## 3. Target structure

```text
apps/web/src/
├── app/                              # Next.js routing, layouts, loading/error boundaries
│   ├── (studio)/                     # Optional route group; no URL prefix
│   │   ├── dashboard/page.tsx
│   │   ├── stories/page.tsx
│   │   ├── stories/[id]/page.tsx
│   │   ├── comics/page.tsx
│   │   ├── comics/[id]/layout.tsx
│   │   ├── comics/[id]/storyboard/page.tsx
│   │   ├── comics/[id]/artwork/page.tsx
│   │   ├── comics/[id]/render/page.tsx
│   │   ├── comics/[id]/publish/page.tsx
│   │   ├── collector/page.tsx
│   │   ├── art-styles/page.tsx
│   │   └── settings/page.tsx
│   ├── guide/page.tsx
│   ├── layout.tsx
│   ├── globals.css
│   ├── icon.png
│   └── apple-icon.png
├── features/
│   ├── stories/
│   │   ├── components/
│   │   ├── pages/                    # Route-level feature entry components, if useful
│   │   ├── hooks/
│   │   ├── api/
│   │   └── types.ts
│   ├── comics/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── api/
│   │   ├── config/
│   │   └── types.ts
│   ├── discovery/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── api/
│   │   └── types.ts
│   ├── social/
│   ├── art-styles/
│   ├── settings/
│   └── dashboard/
├── shared/
│   ├── ui/                            # Product-agnostic UI primitives
│   ├── layout/                        # Shared application chrome
│   ├── hooks/                         # Generic hooks only
│   ├── api/                           # HTTP client, errors, request utilities
│   ├── types/                         # Truly cross-feature types
│   └── utils/                         # Generic pure helpers
├── brand/
│   ├── components/                    # Pengu mascot and brand presentation
│   └── events/                        # Brand interaction bus/scripts
└── providers/                         # App-wide React providers
```

The `(studio)` route group is optional. Because route groups do not affect URLs, moving routes into it should preserve paths, but it changes filesystem placement and needs careful validation of relative imports and route conflicts. Do not introduce the group solely for visual organization if it adds churn; the critical boundary is that `app/` route files remain thin adapters.

## 4. Placement rules

### `app/`

- Contains Next.js special files and URL-to-feature wiring: `page.tsx`, `layout.tsx`, route handlers, `loading.tsx`, `error.tsx`, metadata and route-specific not-found UI.
- A page should parse route/search parameters, apply route-level metadata and render a feature entry component.
- Avoid putting large forms, lists, domain state machines, API orchestration or reusable feature UI directly in a route page.
- Keep global CSS and app shell setup here.

### `features/<domain>/`

- Owns components, hooks, state/context, API calls and domain types specific to that product capability.
- May expose a small public entry point such as `index.ts` only where it improves imports; do not export every internal file by default.
- One feature may use another feature's public API, but should not reach deep into its private component tree.
- Avoid cycles. If two features need the same genuinely generic behavior, move the small shared piece to `shared/` rather than creating cross-feature import webs.

### `shared/`

- Contains code used by multiple unrelated features and independent of any single product domain.
- `shared/ui` should hold the existing editorial primitives and generic components.
- `shared/api` should own the configured HTTP client, auth/error handling and generic transport behavior.
- Do not move a domain-specific component to `shared/` just because it is reused twice within that same feature.

### `brand/` and `providers/`

- `brand/` owns Pengu-specific mascot components and brand event behavior; it is not a general UI dumping ground.
- `providers/` owns React providers needed across the application. Feature-only context stays within that feature.

## 5. Current-to-target mapping

| Current path | Target path | Notes |
|---|---|---|
| `components/discovery/*` | `features/discovery/components/*` | Move discovery-specific screens/widgets together. |
| `components/social/*` | `features/social/components/*` | Social account and publishing UI. Keep social publishing out of scope for unrelated feature moves. |
| `components/studio/PanelUploadControls.tsx` | `features/comics/components/*` | Confirm ownership from imports/behavior; likely comic artwork workflow. |
| `components/studio/TikTokExportBar.tsx` | `features/social/components/*` or `features/comics/components/*` | Decide based on whether it is export/presentation or comic editing UI; avoid a generic `studio` bucket. |
| `components/comics/ComicWorkspaceContext.tsx` | `features/comics/context/ComicWorkspaceContext.tsx` | Keep workspace-specific state with comics. Extract providers/hooks only if there are separable responsibilities. |
| `features/comics/components/*` | Keep under `features/comics/components/*` | This is the existing model to extend. |
| `features/comics/hooks/*`, `config/*` | Keep under comics feature | Maintain local ownership. |
| `components/layout/TopNav.tsx` | `shared/layout/TopNav.tsx` | Shared app navigation. |
| `components/ui/ToastProvider.tsx` | `providers/ToastProvider.tsx` or `shared/ui/` | Provider setup belongs in `providers`; toast primitives can remain in shared UI. |
| `components/brand/*` | `brand/components/*`, `brand/events/*` | Split visual mascot from event bus/scripts. |
| `lib/api/client.ts` | `shared/api/client.ts` | Shared transport, base URL, error and request behavior. |
| `lib/api/<domain>.api.ts` | `features/<domain>/api/*` | Move feature endpoints alongside feature; keep compatibility wrappers during migration if needed. |
| `types/api.ts` | Split feature response types into feature `types.ts`; generic transport types into `shared/api` or `shared/types`. | Avoid one global API type file becoming a second domain registry. |

Do not mechanically move `app/**/page.tsx` into feature folders. Leave route adapters in place and import feature entry components. If a group has a truly useful page-level component, put it in `features/<domain>/pages/` or `components/` based on its role.

## 6. Refactor sequence

### Phase 0 — Baseline and dependency map

1. Record current routes and verify their public URL paths.
2. Inventory imports for `components/`, `features/`, `lib/api/`, `types/api.ts`, and route pages.
3. Identify shared components versus same-feature reuse; identify import cycles and deep cross-feature imports.
4. Capture current TypeScript/build baseline and note pre-existing failures before moving files.
5. Decide whether to use an `(studio)` route group; default recommendation is **keep current route paths and avoid a route-group move during the initial cleanup**.

**Exit criteria:** Agreed target tree and dependency map; no user-visible behavior scope has been added.

### Phase 1 — Establish conventions and aliases

1. Confirm the existing TypeScript path alias and use it consistently for imports.
2. Document placement rules in a frontend architecture note or `apps/web/AGENTS.md` only if the team wants these rules enforced for future contributions.
3. Establish feature public entry points only where needed; keep internal imports explicit.
4. Keep current UI design primitives and design token requirements intact.

**Exit criteria:** New code has a clear location; import paths do not rely on fragile deep relative traversal.

### Phase 2 — Move existing domain components

Move in small batches, updating imports in the same change:

1. `components/discovery/*` → `features/discovery/components/*`.
2. `components/social/*` → `features/social/components/*`.
3. `components/comics/ComicWorkspaceContext.tsx` → `features/comics/context/*`.
4. Classify and move `components/studio/*` to comic or social feature ownership.
5. Move TopNav and Toast provider to their shared layout/provider homes.
6. Split brand mascot UI and event helpers into `brand/components` and `brand/events`.

After each batch, search for old paths, remove empty folders, and check that imports remain acyclic.

**Exit criteria:** No product-specific UI remains in the generic `components/<domain>` tree; generic components remain under `shared/`.

### Phase 3 — Thin route pages and extract feature entry components

Work from highest value/complexity, not from a line-count target:

1. Discovery routes and large discovery components: separate page shell, filter/toolbars, list/inbox, detail pane, and focused state hooks where each has a coherent role.
2. Story list/detail routes: keep route parameter parsing in `app`, move story workflow UI and data orchestration to `features/stories`.
3. Comic list and comic workspace routes: move route-specific UI into comics feature entry components; keep dynamic route IDs supplied as props.
4. Storyboard and artwork routes: separate major UI sections and state transitions where boundaries are clear.
5. Settings, guide and dashboard: extract sections only when independently understandable or reusable.

Do not split a component merely because it exceeds an arbitrary line count. Prefer boundaries that have one data contract, one visual responsibility, or one meaningful state lifecycle.

**Exit criteria:** Most route pages are adapters; the largest domain screens have understandable component boundaries; behavior and URLs are unchanged.

### Phase 4 — API and types by feature

1. Keep generic HTTP configuration, request execution, error normalization and auth/session behavior in `shared/api`.
2. Move stories/comics/discovery/social endpoint functions next to their owning feature.
3. Move domain DTO/response interfaces next to feature code.
4. Keep only cross-domain primitives in `shared/types`.
5. Update call sites and remove the old API/type locations after usage reaches zero.

**Exit criteria:** Feature API and types are discoverable from their feature folder; shared transport has no product-domain business logic.

### Phase 5 — Cleanup and architecture guardrails

1. Remove empty legacy `components/` and `lib/api/` folders only after import searches show they are unused.
2. Add lightweight import-boundary lint rules if the current lint setup can support them without disproportionate configuration.
3. Document exceptions for Next.js special files and cross-feature public APIs.
4. Review dependency direction: `app` → `features`/`shared`; features → `shared`; `shared` does not depend on features.
5. Update project documentation and onboarding references to the final tree.

**Exit criteria:** Final tree matches the agreed ownership boundaries; no stale imports or duplicate APIs/types remain.

## 7. Suggested incremental PR/commit slices

Keep each slice reviewable and behavior-preserving:

1. Add target folders and move brand/provider/layout pieces.
2. Move discovery UI and extract its largest component responsibilities.
3. Move social UI and classify studio export components.
4. Move comic context and establish comics feature entry points.
5. Thin story and comics route pages one workflow at a time.
6. Move feature API modules and types.
7. Remove legacy folders and add architecture documentation/guardrails.

For a solo workflow, these can be sequential commits on one branch rather than separate pull requests.

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Broken relative imports after file moves | Prefer the configured path alias; update imports in the same slice; search for old paths before deleting folders. |
| Next.js route behavior changes | Keep `app` route files and route paths stable; avoid route-group or URL changes during component refactor. |
| Oversplitting creates navigation overhead | Split by responsibility/state/data boundary rather than file size alone. |
| `shared/` becomes a dumping ground | Require cross-feature reuse and domain independence before placing code there. |
| Feature import cycles | Enforce dependency direction and expose small public feature APIs. |
| UI behavior changes while extracting state | Keep each slice behavior-preserving and compare existing interaction flows. |
| Large import churn obscures functional changes | Move one domain at a time and avoid unrelated visual edits. |
| Design system rules regress | Continue using `apps/web/AGENTS.md` tokens and shared editorial primitives; do not add new styling conventions as part of a structural move. |

## 9. Verification checklist

- [ ] All existing routes resolve at their existing URLs.
- [ ] No imports point to deleted `components/<domain>`, `lib/api`, or global domain type paths.
- [ ] TypeScript check succeeds for `@storycanvas/web`.
- [ ] Production build succeeds for `@storycanvas/web`.
- [ ] Lint succeeds or remaining issues are confirmed pre-existing and recorded.
- [ ] Key user flows still work: story list/detail, comic list/workspace, storyboard edit, artwork upload, render/export, discovery inbox, settings, and social connection UI.
- [ ] Design tokens, shared primitives, responsive behavior and accessibility semantics remain intact.
- [ ] Shared modules do not import from feature modules.
- [ ] No feature-to-feature deep imports or cycles were introduced.
- [ ] Removed folders are truly unused and not referenced by scripts/docs.

## 10. Out of scope

- Visual redesign, new product features, auth/RBAC implementation, API contract changes, route URL changes, and social publishing behavior changes.
- Rewriting components solely to adopt a different state-management library.
- Splitting every file or requiring a maximum line count.

## 11. Recommended target dependency direction

```text
app routes
  ├── features/<domain>
  └── shared / providers / brand

features/<domain>
  └── shared / providers / brand

shared
  └── framework and low-level libraries only
```

The first practical pass should move discovery and social components out of `components/`, relocate `ComicWorkspaceContext` into the comics feature, and make route files thinner as each screen is touched. Keep current route URLs and visual behavior stable throughout.
