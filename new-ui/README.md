# AIS Studio

The new AI music-video studio, rebuilt on the "new UI" (orb + cat-transform canvas).
Fresh Next.js app — its own git repo, nested inside the legacy project but tracked
independently (the parent repo ignores this folder).

## Stack
- Next.js 16 (App Router) · React 19
- GSAP for the orb / cat-transform transitions
- `@lottiefiles/dotlottie-react` for the cursor animation

## Run
```bash
npm install
npm run dev        # http://localhost:3002
```

Run the backend app separately from the parent repo, normally on `http://localhost:3000`.
Set `STUDIO_BACKEND_ORIGIN` in `new-ui/.env.local` if it lives elsewhere.
The project dashboard boots first and calls `/api/backend/dashboard/projects`.
When the old backend app is already signed in on `localhost:3000`, the bridge
forwards the dashboard session cookie so the new UI imports the same projects.
You can also pass a Supabase access token with `?accessToken=<token>`,
`studioAccessToken` in local storage, or `NEXT_PUBLIC_STUDIO_ACCESS_TOKEN`.
Without a backend session or token, the dashboard renders a local demo library.

## Structure
- `src/app/` — App Router entry (`layout.js`, `page.js`, `globals.css`)
- `src/app/styles/` — design system, ported from the prototype (tokens, background, pills, orb, screens)
- `src/components/CanvasApp.js` — the shell + all screens (Dashboard, Start, Audio, Player, Analysis)
- `src/components/DashboardScreen.js` — project library surface wired to the dashboard backend client
- `src/components/WorkflowStepMenu.js` — hamburger workflow dropdown imported from old UI step semantics, adapted to current new UI routes
- `src/hooks/useDashboardProjects.js` — dashboard load/create/delete state with demo fallback
- `src/lib/canvasRouter.js` — GSAP transition engine (cat assembly, orb morph, screen build-in)
- `src/app/api/backend/[...path]/route.js` — bridge proxy to the separate backend app
- `src/lib/backendCatalog.js` — machine-readable backend transfer inventory
- `src/lib/dashboardClient.js` — project dashboard backend client helpers
- `public/` — `brain_loop_alpha.webm` (orb), `bg-pattern.png`, `mouse-animation-warm.lottie`
- `docs/backend-feature-transfer.md` — permanent transferred/left-out backend feature list
- `docs/old-ui-backend-feature-checklist.md` — screen-by-screen old backend migration checklist
- `reference/` — the original static HTML/CSS/JS prototype, kept for design reference

## Screens (current)
Dashboard → Start → Audio (upload) → Player (pre-analyse) → Analysis (results).
Audio upload and analysis now call the separate backend through `/api/backend/*`.
Open with `?projectId=<existing-project-id>` or set `NEXT_PUBLIC_STUDIO_PROJECT_ID`
to bypass the dashboard for local testing.

The hamburger workflow menu imports the old workflow order (`Home`, `Audio`, `Brain`, `Cast`, `Sets`, `Looks`, `Plan`, `Shots`, `Clips`, `Editor`) and adds new UI-only steps (`Dashboard`, `Player`, `Analysis`). Current screens are clickable; future workflow screens stay visible as pending until they exist in `new-ui`.
