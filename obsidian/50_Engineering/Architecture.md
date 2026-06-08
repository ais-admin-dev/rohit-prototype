# Architecture

## System Context
- Product: AI music video generation platform (script -> shots -> media -> assembly).
- Primary users: creators operating multi-step generation workflows.
- Constraints: model-provider variance, media normalization, credit/account enforcement, and reliability across Python + Next.js boundaries.

## Module Map
- Frontend: workflow screens and shared layout components (dashboard/create flow, progress/nav surfaces).
- API: multiple `POST()` route handlers bridging generation steps and orchestration.
- Data: Supabase-backed project and asset state, plus helper utilities for model and shot normalization.
- Infra/Services: Python service integration (including Shotstack/editor flows), plus fallback model execution utilities.
- Brain dump: screen 3 captures script/theme, PDF/TXT/Markdown script uploads, character vibe, location vibe, and reference uploads before Cast/Locations/Wardrobe; `/api/extract-script-file` reads uploaded PDFs into usable story text, and `/api/process-wardrobe-brain-dump` refines those inputs into structured character/location/style fields.

## Critical Paths
- Generation orchestration:
  - route `POST()` handlers -> prompt builders (`buildPrompt()`) -> model option resolution -> fallback execution.
- Media normalization:
  - shot normalization + duration normalization + utility compaction helpers.
- Render/integration:
  - Python Shotstack editor helpers (`build_edit()` and related wrappers) with error translation (`ShotstackHelperError`).

## Cross-Module Bridges (From Snapshot)
- `POST()` is the largest bridge node across prompt, normalization, model-resolution, and fallback communities.
- `getFallbackModels()` and `runWithModelFallback()` are central in resilience behavior.
- `buildPrompt()` is a dominant coordination node in the generation context.

## Quality Notes
- Snapshot source: [[30_Resources/Codebase-Graph-Snapshot/Codebase Graph Snapshot - 2026-05-15]]
- Snapshot is stale versus current HEAD at migration time; verify inferred edges before using as implementation truth.

## Per-Project Knowledge Base

Every project has a persistent knowledge base stored at `project_state.knowledge_base` (built by the master agent at `POST /api/build-knowledge-base`).

### What it stores
- **`project.preamble`** — global narrative context paragraph injected into every generation prompt
- **`characters[NAME].prompt_lock`** — dense 80–130 word visual specification for each character (physique, face, outfit) ready to paste into any prompt
- **`locations[NAME].prompt_lock`** — dense 60–90 word visual spec for each location
- **`style.global_lock`** — cinematography + colour + mood paragraph enforcing visual consistency

### How agents consume it
- `knowledgeBase.js` utility exposes: `getKBContextForShot(kb, shot)`, `getKBContextForShotList(kb)`, `getKBEntityLocksForShot(kb, shot)`, `getStyleLock(kb)`, `isKBUsable(kb)`
- `knowledgeBase.js` also exposes `getShotBrainContext(kb, shot, scene)`, which composes project locks, character wardrobe identity, location locks, style, story beats, lyric/musical cues, and per-shot wardrobe overrides for generation prompts.
- `geminiAgents.generateShotList` — prepends full KB context block before project JSON
- `generate-shot-image buildPrompt` and `generate-shot-video buildPrompt` — inject shot brain context plus hard no-invention rules into generation prompts
- `rewrite-shot-prompt` — injects shot brain context, entity locks, and style lock into the rewriter prompt
- `shotOrchestration.js` — server-side helper for canonical `ShotContext`, agent JSON validation, and a consistency referee before expensive generation paths.

### When to rebuild
Rebuild after: characters added/updated, locations added/updated, wardrobe assigned, style bible generated. The `KnowledgeBaseStatus` component (rendered in the Shot Plan right panel) shows build age and triggers rebuild.

### Files
- `src/app/api/build-knowledge-base/route.js` — master agent (multimodal, uses reference images)
- `src/utils/knowledgeBase.js` — all KB read utilities
- `src/components/KnowledgeBaseStatus.js` — UI panel with status + rebuild action

## CSS Unit Convention
**All CSS length values must use `rem` (layout/spacing/typography) or `em` (media query breakpoints). `px` is banned project-wide.**
- Conversion base: 16px = 1rem. Common: 8px→0.5rem, 12px→0.75rem, 14px→0.875rem, 16px→1rem, 24px→1.5rem.
- Media queries use `em` (e.g. `max-width: 48em`) not `rem` — browser-default-relative, not root-font-relative.
- `1px solid` borders: convert to `0.0625rem solid`. No px exceptions.
- Inline JSX styles: use rem strings (`'0.75rem'` not `'12px'`).
- Completed 2026-05-19: full codebase refactor — globals.css, components.css, and all screen/component JS files converted.

## New UI App (`new-ui/`)

A standalone Next.js app separate from the backend/root app, used to build and validate the new design direction screen-by-screen while keeping backend execution in the root app.

### Structure
- `new-ui/src/app/[[...slug]]/page.js` — Catch-all new UI route that mounts the canvas through a client-only wrapper so deep-linked canvas screens do not SSR a stale route tree.
- `new-ui/src/components/CanvasAppClient.js` — `next/dynamic` client-only entrypoint for the browser-driven canvas.
- `new-ui/src/components/CanvasApp.js` — Canvas shell and route orchestration for Dashboard, Start/Brain, Audio Upload, Player, Analysis, Script Upload, Script Analysis, Characters, Locations, and Shots.
- `new-ui/src/components/BrainHubScreen.js` — Brain/orb hub that marks audio/script done and unlocks next-step floating nodes.
- `new-ui/src/components/DashboardScreen.js` — Project library UI for list/create/delete, with demo-mode fallback until auth is native.
- `new-ui/src/components/EntityCanvasScreen.js` — Shared character/location infinite canvas screen, seeded from retained script/project entities into draggable empty templates. Character templates include location-based wardrobe slots in their own wardrobe section.
- `new-ui/src/hooks/useInfiniteEntityCanvas.js` — Pan/zoom/drag/box-select/history/minimap hook for entity canvases.
- `new-ui/src/components/ShotsScreen.js` — Infinite shots canvas, with a visual shot-board container, scene boards, selectable/editable shot cards, an explicit Shot Plan gate, and an adjustable scene-duration timeline anchored under the selected shot.
- `new-ui/src/components/ShotSceneContainer.js` — Visual shot-board frame that contains all scene boards and reports scene/shot/duration totals from current canvas bounds.
- `new-ui/src/hooks/useShotsCanvas.js` — Shots canvas pan/zoom/drag/persist hook, including scene-duration layout and selected-shot timing state.
- `new-ui/src/components/ScriptUploadScreen.js` — Script upload surface with generate-from-lyrics, explicit Analyse Script, and return-state Next actions.
- `new-ui/src/components/ScriptAnalysisScreen.js` — Script analysis surface showing the full script, editable high-level scene cards, and extracted character/location names; scene edits persist through `/api/studio/save-script-analysis`.
- `new-ui/src/components/WorkflowStepMenu.js` — Hamburger dropdown that imports old UI workflow step semantics and maps available steps to new UI canvas routes.
- `new-ui/src/hooks/useDashboardProjects.js` — Dashboard state hook backed by `new-ui/src/lib/dashboardClient.js`.
- `new-ui/src/lib/canvasRouter.js` — GSAP transition engine for dashboard/start/audio/player/analysis routing, orb movement, cat assembly, and screen build-in.
- `new-ui/src/app/api/backend/[...path]/route.js` — Backend bridge proxy. Maps new UI `/api/backend/:path*` to backend app `/api/:path*`.
- `new-ui/src/lib/backendCatalog.js` — Machine-readable backend feature transfer catalog exposed at `GET /api/backend/features`.
- `new-ui/src/lib/dashboardClient.js` — Client helpers for the copied project dashboard backend (`list/create/delete` projects).
- `new-ui/docs/backend-feature-transfer.md` — Permanent transferred/left-out backend feature inventory.
- `new-ui/docs/old-ui-backend-feature-checklist.md` — Screen-by-screen old UI backend migration checklist with checkboxes for implementation parity.
- `new-ui/package.json` — `npm run dev` → `next dev --port 3002`.

### Design tokens (shared with main app)
Same 8-shade palette (`--jaffa-*`, `--mine-*`) and typefaces (Raleway / Catamaran / Mukta Vaani) from `ui/palette.md`.

### Sidebar pattern
Two independent floating systems (`position: fixed`, left-anchored) — **not** a full-height app sidebar column:
- **Workflow hamburger menu** (top-left): profile pill plus hamburger badge. Tapping the badge opens a dropdown from that origin; tapping again closes it. It follows the current new UI flow: Dashboard -> Audio Upload -> Music Player -> Audio Analysis -> Script Upload -> Script Analysis -> Brain Hub -> Characters -> Locations -> Shots, then pending production surfaces (Clips, Editor).
- **Tools pill** (bottom-left): undo, redo, fit-to-screen, rearrange, minimap, zoom-in, zoom-out. These publish route-scoped canvas tool events and become functional on Characters, Locations, and Shots canvases.

### Background
`public/bg-pattern.png` tiled with `background-size: 25vw auto` (4 columns, infinite y) so the grain scales with browser zoom and tiles downward as content grows.

### Mascot / companion
Fox SVG fixed bottom-right. Planned: Phase 1 — CSS keyframe idle/hover/click animations on the SVG; Phase 2 — Rive state machine (idle → talking → thinking → celebrate) driven by chatbot events.

### How to run
```
npm run dev                # backend/root app on http://localhost:3000
cd new-ui && npm run dev   # new UI on http://localhost:3002
```

Set `STUDIO_BACKEND_ORIGIN` in `new-ui/.env.local` when the backend app is not on `http://localhost:3000`. Current transferred backend features are project dashboard list/create/delete/detail (`/api/dashboard/projects`, `/api/dashboard/projects/[projectId]`), audio upload (`/api/studio/upload-audio`), retained audio/analysis hydration, audio analysis (`/api/analyze`), script extraction/generation, editable script-scene persistence (`/api/studio/save-script-analysis`), character/location save and generate bridges, location-based wardrobe persistence (`/api/studio/save-wardrobe`), knowledge-base rebuild (`/api/studio/build-knowledge-base`), shot-list generation (`/api/generate-shot-list`), and explicit draft shot-plan persistence (`/api/studio/save-shot-plan`). The dashboard boots first and imports existing projects by forwarding the old backend localhost session cookie for dashboard routes; bearer token query/local storage/env remains available until a native auth/session surface exists.

## Change Log
- 2026-06-08: Implemented the reviewed old-backend feature migration slice in the new UI: script analysis now has editable/insertable/reorderable high-level scenes saved through `/api/studio/save-script-analysis`; script generation no longer promotes draft shot ideas into the real `shot_list`; character templates now persist per-location wardrobe slots to `project_state.wardrobe` through `/api/studio/save-wardrobe`; `/shots` now opens an explicit upload/paste/generate Shot Plan gate, rebuilds KB before AI shot generation, saves draft plans through `/api/studio/save-shot-plan`, and allows selected shot title/prompt/duration edits on the canvas.
- 2026-06-06: Added a shared bottom-left rearrange tool. Characters/Locations now compactly reflow template/output pairs while preserving links, and Shots saves a compact stacked production-board layout without changing scene timing.
- 2026-06-06: Wrapped new UI Shots scene boards in a dynamic visual `ShotSceneContainer` with per-scene slots/headers so scenes read as contained sections inside the production board while preserving pan, drag, fit-view, selected-shot timeline, and duration persistence.
- 2026-06-06: Added selectable shot cards on the new UI Shots canvas. Selecting a shot opens an anchored scene timeline below the card; timeline boundary drags and keyboard nudges update the same per-scene duration state that drives board layout and start-time cascading.
- 2026-06-05: Added mouse-first box selection to the new UI entity canvases. Quick empty-canvas drag still pans, press-hold drag draws a marquee selection, Shift/Alt drag forces marquee selection, selected groups can be moved together, and Delete/Backspace removes selected nodes.
- 2026-06-05: Made `/brain` the canonical new UI Brain Hub route while preserving `/` as a legacy alias, and allowed retained script-derived character/location state to keep the Brain Hub populated when returning from entity canvases.
- 2026-06-03: Tightened character canvas state reconciliation so retained reference/wardrobe images from `project_state.characters` sync into templates after project hydration or route returns, and character saves immediately refresh the new UI studio character slice.
- 2026-06-02: Replaced character/location name-preview screens with reusable infinite canvases. Each canvas seeds one empty draggable template per extracted script entity, supports pan/zoom, undo/redo, fit view, minimap, zoom controls, and an add-template bottom action pill.
- 2026-06-02: Updated Brain Hub progression after Script Analysis. Once `project_state.script` exists, the Brain Hub marks script done, unlocks floating Characters and Locations nodes, and routes to entity canvases backed by retained project/script entities.
- 2026-06-02: Fixed the new UI `/script` route so cat-upload screens reveal their `[data-anim]` action bubbles on direct load and animated entry; uploaded scripts now expose Analyse Script / Next instead of looking like a dead end.
- 2026-06-02: Made the new UI catch-all route mount the canvas client-only through `CanvasAppClient` to avoid hydration mismatches between server-rendered route trees and client-side canvas routing.
- 2026-06-02: Reworked the new UI workflow navigation into `WorkflowStepMenu`, a hamburger-triggered dropdown from the profile badge origin. It follows the current new UI flow from Dashboard through Script Analysis and Brain Hub, with future production surfaces visible as pending.
- 2026-06-02: Split Script Upload and Script Analysis into focused new UI components, changed audio-analysis Next to route into `/script`, and made script upload/generation wait for an explicit Analyse Script click before navigating to `/script-analysis`.
- 2026-06-02: Added retained project hydration for the new UI so opening a saved project fetches `/api/dashboard/projects/[projectId]`, restores `projects.audio_url` and `project_state.analysis`, and routes directly to Player or Analysis when appropriate.
- 2026-06-02: Added `new-ui/docs/old-ui-backend-feature-checklist.md` as the permanent checkbox tracker for old UI backend behavior by screen, checked against current new UI dashboard/audio/analysis implementation.
- 2026-06-02: Updated the new UI backend bridge/dashboard hook so project dashboard routes import existing projects from the old backend session cookie before falling back to demo data.
- 2026-06-02: Built the new UI project dashboard screen, made `/dashboard` the canvas boot route, wired list/create/delete through `useDashboardProjects`, and added demo-mode project rows when auth is unavailable.
- 2026-06-02: Copied the project dashboard backend into route handlers: `/api/dashboard/projects` lists and creates authenticated user projects, `/api/dashboard/projects/[projectId]` deletes a project and nested Supabase assets, and `new-ui/src/lib/dashboardClient.js` exposes the bridge client for the future dashboard UI.
- 2026-06-01: Added the `new-ui` backend bridge to the separate backend app, wired the current Audio/Player/Analysis screens to audio upload and `/api/analyze`, created `new-ui/docs/backend-feature-transfer.md`, and added the bridge-only backend route `/api/studio/upload-audio`.
- 2026-05-29: Started `new-ui/` standalone prototype (port 3002) for the new design direction. Starting Screen: full-viewport layout, two floating dark pills (profile top-left + tools bottom-left), `brain_loop_alpha.webm` orb centred with breathing glow, `bg-pattern.png` tiled 4-across infinite-y background, fox mascot placeholder bottom-right (Phase 2 will be a Rive animated companion).
- 2026-05-21: Implemented the Brain Dump workflow for screen 3 with script/theme, PDF/TXT/Markdown script upload extraction via `/api/extract-script-file`, character and location tabs, Supabase reference uploads, KB status/rebuild controls, and `/api/process-wardrobe-brain-dump` for multimodal wardrobe/location/style summarisation. Added `getShotBrainContext` and `shotOrchestration.js`, and wired shot image/video/rewrite prompts to the richer brain context with explicit no-new-entity and wardrobe-continuity rules.
- 2026-05-20: Hardened `generate-shot-video` Veo failure recovery for filtered/audio-triggered responses: added explicit non-fallback classification for safety-filter errors, one-time prompt sanitization retry mode (`buildAudioSafePrompt`) after audio-filter failures, and aligned retryability classification in `googleModelFallbacks` so provider "try again" wording no longer mislabels non-retryable filtered failures.
- 2026-05-19: Polished screen 1 (Home) into the shared app shell pattern (StageRail + center workspace + right quick-start panel), keeping format selection behavior unchanged while aligning spacing/interaction patterns with migrated workflow screens.
- 2026-05-19: Migrated screen 4 (Cast/Characters) and screen 6 (Wardrobe) to the shared `WorkflowThreePaneShell` with `showLeftPanel=false`, keeping StageRail as the only left app rail and moving screen-specific controls into the shell right panel.
- 2026-05-19: Updated screen 5 (Sets/Locations) to the same 3-column app composition (StageRail + center content + right controls panel), moved controls to the right side, and removed duplicate in-screen navigation CTA.
- 2026-05-19: Removed redundant in-screen navigation buttons on screens 4/5/6 (`Continue to ...`, `Open cast`, `Open locations`) so progression navigation is owned by StageRail/top strip only.
- 2026-05-19: Added shared frontend `WorkflowThreePaneShell` foundation component (collapsed-left sidebar with hamburger toggle, draggable panel dividers, persisted widths) and shared `three-pane-*` styling tokens in `components.css` to standardize upcoming screen-level layout migrations.
- 2026-05-19: Migrated workflow screens 2 (Audio), 3 (Story), 7 (Shot Plan), 8 (Shots), and 9 (Clips) onto the shared 3-pane shell (`WorkflowThreePaneShell`), preserving existing generation/edit handlers while relocating primary action clusters into the shell right pane.
- 2026-05-19: Converted `StageRail` from hover-to-expand behavior to explicit hamburger click expand/collapse, with rail width now driving `workflow-app` grid column width via `--stage-rail-current-width` so panel 1 behaves as a true layout column.
- 2026-05-18: Migrated Graphify architecture memory into Obsidian snapshot + normalized architecture map.
- 2026-05-18: Embedded frame generation directly into the Shots workflow (thumbnail previews + shot+frame editing in one panel) while preserving step 9 for dedicated frame operations.
- 2026-05-18: Reworked Shots row interaction layout and expanded the edit panel information density (grouped controls, improved action placement) without removing any shot or frame operations.
- 2026-05-18: Fixed Shots edit-mode split layout collapse by enforcing balanced flex sizing between main list and edit panel; added responsive breakpoints to prevent right-side dead space on wide screens and stacked mode on narrower screens.
- 2026-05-18: Converted Shots edit-open mode to a strict two-column containerized workspace (main list + editor), with screen-level overflow disabled and scroll delegated to bounded internal containers (`shot-list-viewport`, edit panel).
- 2026-05-18: Reorganized the Shots screen information architecture to reduce wasted space: header now uses explicit containers (context block, action cluster, status strip), coverage notes are bounded in their own scrollable container, and shot rows were resized for better text/thumbnail balance.
- 2026-05-18: Refined Shots header hierarchy again so the main title stays on a dedicated full-width line (no squeeze/wrap from action controls), with action controls moved to their own row for cleaner scan and lower visual clutter.
- 2026-05-18: Fixed dashboard project library layout regression by replacing multicolumn masonry (`columns`) with deterministic responsive CSS grid and expanding the dashboard content max width for better use of widescreen space.
- 2026-05-18: Removed the standalone Frames workflow step from navigation and flow control; production path is now `Shots (with integrated frame generation) -> Clips -> Editor`, with legacy step-state remapping to prevent users from landing on the retired Frames screen.
- 2026-05-18: Smoothed StageRail expand/collapse motion by replacing spring-like `all` transitions with explicit `ease-in-out` transitions (rail width, labels, and connector fade), eliminating wobble during sidebar hover open/close.
- 2026-05-18: Corrected StageRail collapsed/expanded layout logic after animation tuning: restored centered compact step geometry in collapsed mode, expanded row layout on hover, and anchored status dots to a dedicated right-side lane to prevent icon overlap.
- 2026-05-18: Reworked StageRail row composition to stabilize hover animation math: introduced a dedicated `stage-rail-step-main` container, constrained label width with `max-width` transitions instead of layout jumps, and kept dot lane independent of icon/label flow.
- 2026-05-18: Reorganized Clips tab container architecture: structured header into explicit copy/actions/status regions, converted clip gallery to full-width adaptive grid containers, and added bounded split-layout behavior for open clip editor panels.
- 2026-05-18: Fixed Clips screen blank right-side space. Root cause: CSS cascade conflicts (globals.css loaded after components.css, same-specificity rules winning) meant grid layout properties couldn't be reliably set via CSS classes. Final fix: rewrote VideosScreen JSX return to use inline styles for all layout-critical properties (flex container, grid template, overflow, padding) — same pattern as ShotListScreen. CSS classes are now used only for visual styles (shadows, borders, colors). Also deleted the dead `.video-gallery-grid` block from globals.css that was the source of cascade conflicts.
- 2026-05-18: Fixed StageRail status dot overlap in collapsed mode. Root cause: rail is 3.75rem wide, step inner width ~2.25rem — not enough room for num+gap+icon (≈2.125rem) AND an absolutely-positioned right dot (0.5rem) without overlap. Fix: dot is hidden (opacity:0) in collapsed state and revealed only on hover/expand, where the rail has room. Collapsed active state is communicated by the cyan ::before bar + tinted icon/num. All stage-rail px values converted to rem throughout.
- 2026-05-18: Replaced static home workflow info cards with four large actionable cards (`Track`, `Plan`, `Generate`, `Assemble`) plus a centered hero panel, aligned to Aura styling and wired to real workflow navigation steps.
- 2026-05-18: Updated Home format selection cards per product scope: replaced workflow-step cards with `Music Video`, `Short`, `Movie`, `TV Series`; only `Music Video` is active/navigable, while other formats are explicitly disabled as coming-soon.
- 2026-05-18: Introduced a unified triadic color-token system for UX consistency across screens (Ink + Cyan + Violet, 8 controlled shades) and rewired glow/scroll/progress/gradient accents to palette-driven CSS variables.
- 2026-05-18: Completed palette hardening pass across app UI surfaces: replaced remaining hardcoded hex/RGB colors in frontend screens, dashboards, auth/billing/profile/payment views, and shared CSS with the fixed 8-shade token system; updated style-bible fallback palette defaults to the same system.
