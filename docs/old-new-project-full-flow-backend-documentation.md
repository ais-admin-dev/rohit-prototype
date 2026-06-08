# AIS Studio Old And New Project Flow Backend Documentation

Generated: 2026-06-06

Repository: `/Users/ais2/Desktop/Rohit/Dev/ai-music-video`

Purpose: document the original root app ("old project") and the standalone `new-ui` app with their full production flow, backend ownership, state model, implemented backend features, bridge-ready backend features, and migration gaps.

## Executive Summary

The old project is the root Next.js application. It owns the authenticated product surface, Supabase project persistence, generation APIs, billing/profile pages, the 10-step music-video workflow, and the Python Shotstack render sidecar integration.

The new project is the standalone `new-ui` Next.js app. It is a screen-by-screen rewrite of the user experience. It runs separately on port 3002 and calls the old backend through a proxy route, while adding a small set of new additive backend routes under `/api/studio/*` in the root app. The backend remains the source of truth for Supabase, model credentials, Stripe, generated media storage, and Python service integration.

Current migration shape:

| Area | Old project | New project |
| --- | --- | --- |
| Runtime | Root Next.js app on port 3000 | `new-ui` Next.js app on port 3002 |
| Main workflow | 10-step StageRail create flow | Route-based canvas flow with hamburger workflow menu |
| Backend ownership | Root app owns APIs, Supabase admin, Stripe, model SDKs, Python sidecar calls | New UI proxies to root backend through `/api/backend/*` |
| Project state | `projects.project_state` JSONB plus `projects.audio_url` | Hydrates slices from old backend; some canvas layout state is localStorage |
| Current new UI coverage | N/A | Dashboard, audio, player, audio analysis, script upload, script analysis, brain hub, characters, locations, shots canvas shell |
| Biggest remaining gap | N/A | Full auth/profile/billing, old project loader parity, wardrobe, shot plan, media generation, clips, editor, full KB status controls |

## System Boundaries

| Boundary | Old project | New project |
| --- | --- | --- |
| Frontend app | `src/app/*`, `src/components/*` | `new-ui/src/app/*`, `new-ui/src/components/*` |
| API routes | `src/app/api/**/route.js` | Proxy only: `new-ui/src/app/api/backend/[...path]/route.js`; feature list: `/api/backend/features` |
| Persistent database | Supabase tables in `supabase_schema.sql` | Same backend database through old API routes |
| Media storage | Supabase public `assets` bucket | Same storage through old API routes |
| Auth | Supabase auth and cookies in root app | No native auth yet; forwards localhost cookies or bearer token to old backend |
| Model providers | Google Gemini/GenAI, ByteDance image, Seedance/Veo video through backend routes | No model provider directly in new UI |
| Rendering | Shotstack through Python sidecar via `runShotstackPython` | Bridge-ready only, no editor UI completed |

# Part 1 - Old Project

## Old Runtime

The old project is the root Next.js app. It contains both frontend workflow screens and backend route handlers.

Key entry points:

| Responsibility | File |
| --- | --- |
| Public auth landing | `src/app/page.js` |
| Dashboard | `src/app/dashboard/page.js` |
| Create workflow route | `src/app/create/[projectId]/page.js` |
| Billing | `src/app/billing/page.js` |
| Profile | `src/app/profile/page.js` |
| Payment placeholder | `src/app/payment/page.js` |
| Old API routes | `src/app/api/**/route.js` |
| Supabase browser client | `src/utils/supabase.js` |
| Supabase server client | `src/utils/supabase-server.js` |
| Supabase admin client | `src/utils/supabase-admin.js` |
| Python Shotstack bridge | `src/utils/shotstack-python.js` |

The create flow is a single client route at `/create/[projectId]`. It loads the project row by id, loads the authenticated user profile, keeps the active screen in localStorage as `activeScreen`, and passes `projectData.project_state` into each workflow screen.

## Old High-Level Flow

1. User signs in or signs up from `src/app/page.js`.
2. Authenticated user is redirected to `/dashboard`.
3. Dashboard loads projects from Supabase `projects` for the logged-in user.
4. User creates or opens a project.
5. Old create route `/create/[projectId]` loads:
   - `projects.*`
   - `profiles.*`
   - `projects.project_state`
   - `projects.audio_url`
6. StageRail controls the 10-step flow:
   - Home
   - Audio
   - Brain
   - Cast
   - Sets
   - Looks
   - Plan
   - Shots
   - Clips
   - Editor
7. Screens call backend routes or Supabase directly, then write merged data back into `projects.project_state`.
8. Key project-state updates trigger a debounced knowledge-base rebuild.
9. Generated shots and clips are assembled through Shotstack and the Python sidecar.

## Old StageRail Workflow

| Step | Screen | Old screen file | Main persisted data | Main backend/API surface |
| --- | --- | --- | --- | --- |
| 1 | Home | `src/components/screens/LandingScreen.js` | No direct backend state | Navigation only |
| 2 | Audio | `src/components/screens/UploadAudioScreen.js` | `projects.audio_url`, `project_state.analysis`, `project_state.audio_duration_seconds` | Supabase storage, `/api/analyze` |
| 3 | Brain | `src/components/screens/BrainDumpScreen.js` | `script`, brain-dump inputs, style notes, refined entities | `/api/extract-script-file`, `/api/generate-script`, `/api/process-wardrobe-brain-dump`, `/api/build-knowledge-base` |
| 4 | Cast | `src/components/screens/CharactersScreen.js` | `characters`, anchor images, reference sheets, library imports | `characters_library`, `/api/generate-character-anchor`, `/api/generate-character-pose`, `/api/split-character-sheet` |
| 5 | Sets | `src/components/screens/LocationsScreen.js` | `locations`, sheet crops, generated locations, library imports | `locations_library`, `/api/generate-location-image`, `/api/split-location-sheet` |
| 6 | Looks | `src/components/screens/WardrobeScreen.js` | `wardrobe`, wardrobe approvals, outfit image metadata | `/api/generate-wardrobe-outfit`, `/api/generate-wardrobe-image` |
| 7 | Plan | `src/components/screens/GenerateShotListScreen.js` | `shot_list`, `shot_list_meta`, coverage notes | `/api/generate-shot-list` |
| 8 | Shots | `src/components/screens/ShotListScreen.js` | normalized shots, frame images, prompts, errors, approvals | `/api/generate-shot-image` |
| 9 | Clips | `src/components/screens/VideosScreen.js` | video URLs, replacement clips, prompt rewrites, generation status | `/api/generate-shot-video`, `/api/rewrite-shot-prompt`, Supabase storage |
| 10 | Editor | `src/components/screens/AssembleScreen.js` | `shotstack_export`, render id/status/url/errors | `/api/shotstack/render`, `/api/shotstack/render/[renderId]` |

## Old Create Route State Machine

File: `src/app/create/[projectId]/page.js`

Key behaviors:

- Reads `projectId` from route params.
- Loads the matching `projects` row with Supabase.
- Loads the authenticated user and the matching profile row.
- Stores active workflow step in localStorage as `activeScreen`.
- Normalizes legacy persisted steps after the old Frames step was retired:
  - old step 9 -> current step 8
  - old step 10 -> current step 9
  - old step 11 -> current step 10
- Uses dynamic imports for screens and prefetches the next two screens when idle.
- Provides `updateProjectData(updates)` to screens.
- Merges updates into `projectData.project_state`.
- Writes merged `project_state` back to Supabase.
- Schedules a debounced knowledge-base rebuild when updates touch:
  - `characters`
  - `locations`
  - `wardrobe`
  - `script`
  - `analysis`
  - `style_bible`

The old workflow shell is therefore project-state centric: the root create route owns generic persistence and screens own the screen-specific data shape.

## Old Data Model

The core database schema is defined in `supabase_schema.sql`.

| Table | Purpose | Important columns |
| --- | --- | --- |
| `profiles` | User identity and credits | `id`, `full_name`, `email`, `credits`, `created_at` |
| `projects` | One music-video project per row | `id`, `user_id`, `title`, `audio_url`, `project_state`, `status`, timestamps |
| `credit_transactions` | Credit purchase/deduction audit trail | `user_id`, `amount`, `action`, `reference_id` |
| `characters_library` | User global reusable character library | `name`, `description`, `images`, `source`, `sheet_url`, `metadata` |
| `locations_library` | User global reusable location library | `name`, `description`, `images`, `source`, `sheet_url`, `metadata` |
| `storage.objects` in bucket `assets` | Public media assets | paths under project id folders |

Default `projects.project_state` starts with:

```json
{
  "current_step": 1,
  "script": null,
  "characters": [],
  "locations": [],
  "shot_list": [],
  "images": [],
  "videos": []
}
```

Important expanded `project_state` fields used by the current old app:

| Field | Meaning |
| --- | --- |
| `analysis` | Audio analysis result, BPM, genre, summary, line lyrics, word timing, transcript end, model |
| `audio_duration_seconds` | Browser-measured or analysis-derived duration |
| `script` | Raw/uploaded/generated story data, scenes, summary, file metadata, detected entities |
| `characters` | Project-specific characters, images, wardrobe references, anchor/canonical state |
| `locations` | Project-specific locations, references, generated sheets, canonical state |
| `wardrobe` | Character x location wardrobe matrix and generated outfit assets |
| `style_bible` | Visual style, references, global notes |
| `knowledge_base` | Generated prompt locks for project, characters, locations, and style |
| `shot_list` | Approved shot list with image/video prompt data and timing |
| `shot_list_meta` | Shot-list generation metadata and coverage notes |
| `images_approved` | Legacy frame approval state |
| `videos_approved` | Clip approval state |
| `shotstack_export` | Final render state: request payload, render id, status, URL, errors |
| `current_step` | Workflow progression marker |

## Old Storage Model

All media is written to the public Supabase storage bucket named `assets`.

Common path families:

| Asset type | Example path pattern |
| --- | --- |
| Audio upload | `<projectId>/audio/<timestamp>-<file>` |
| Script upload | `<projectId>/scripts/<timestamp>-<file>` |
| Character references | `<projectId>/characters/<name>/reference/<timestamp>-<file>` |
| Character wardrobe | `<projectId>/characters/<name>/wardrobe/<timestamp>-<file>` |
| Location references | `<projectId>/locations/<name>/reference/<timestamp>-<file>` |
| Generated character/location sheets | `<projectId>/generated/<timestamp>-...png` |
| Character anchors | `<projectId>/anchors/<slug>-anchor-<timestamp>.<ext>` |
| Shot images | `<projectId>/images/shot-###-<timestamp>.<ext>` |
| Shot videos | `<projectId>/videos/shot-###-<timestamp>.<ext>` |

Project deletion deletes nested asset paths before deleting the project row through the dashboard project routes.

## Old Backend Route Inventory

### Account, Dashboard, Billing

| Route | Method | Responsibility |
| --- | --- | --- |
| `/api/dashboard/projects` | GET | Authenticate dashboard user and list their projects ordered by `updated_at`. |
| `/api/dashboard/projects` | POST | Create a new project row for the authenticated user. |
| `/api/dashboard/projects` | DELETE | Delete a project id from query/body and remove nested Supabase assets. |
| `/api/dashboard/projects/[projectId]` | GET | Load one authenticated project row and summary. |
| `/api/dashboard/projects/[projectId]` | DELETE | Delete one authenticated project and nested assets. |
| `/api/checkout/session` | POST | Create a Stripe Checkout Session for credit top-up. |
| `/api/webhooks/stripe` | POST | Verify Stripe webhook and add purchased credits through Supabase RPC. |

### Audio And Script

| Route | Method | Responsibility |
| --- | --- | --- |
| `/api/analyze` | POST | Fetch uploaded audio, run Gemini transcript/song analysis, require word-level timing, persist `project_state.analysis`. |
| `/api/extract-script-file` | POST | Read PDF/TXT/Markdown script or creative brief, extract raw text, summary, mood keywords, visual notes, detected entities. |
| `/api/generate-script` | POST | Generate creative plan/script through `geminiAgent.generateScript`. |

### Brain, Knowledge, Style

| Route | Method | Responsibility |
| --- | --- | --- |
| `/api/process-wardrobe-brain-dump` | POST | Refine brain-dump inputs into structured project state and optionally KB output. |
| `/api/build-knowledge-base` | POST | Build and persist `project_state.knowledge_base` from script, characters, locations, wardrobe, style. |
| `/api/generate-style-bible` | POST | Generate style bible and persist into project state. |

### Characters And Locations

| Route | Method | Responsibility |
| --- | --- | --- |
| `/api/generate-character-anchor` | POST | Generate a single locked portrait/anchor for a character and persist into project characters. |
| `/api/generate-character-pose` | POST | Generate character pose/reference angles from description and optional reference image. |
| `/api/split-character-sheet` | POST | Split a generated/uploaded character sheet into usable panels/crops. |
| `/api/generate-location-image` | POST | Generate location image/reference sheet, including time-of-day variants. |
| `/api/split-location-sheet` | POST | Split a generated/uploaded location sheet into location panels/crops. |

### Wardrobe

| Route | Method | Responsibility |
| --- | --- | --- |
| `/api/generate-wardrobe-outfit` | POST | Generate outfit descriptions per character/location using KB context when available. |
| `/api/generate-wardrobe-image` | POST | Generate outfit imagery using project, character, outfit, and location context. |

### Shot Planning And Media

| Route | Method | Responsibility |
| --- | --- | --- |
| `/api/generate-shot-list` | POST | Generate and normalize a shot list from project state, respecting audio duration. |
| `/api/generate-shot-image` | POST | Generate a native 16:9 shot frame with model selection, references, identity quality checks, upload to storage. |
| `/api/generate-shot-video` | POST | Generate a shot clip through Veo or Seedance, validate source image/video dimensions, upload to storage. |
| `/api/rewrite-shot-prompt` | POST | Rewrite image/video prompts with project and KB context. |

### Final Render

| Route | Method | Responsibility |
| --- | --- | --- |
| `/api/shotstack/render` | POST | Submit final edit payload to Python Shotstack sidecar. |
| `/api/shotstack/render/[renderId]` | GET | Poll render status from Python Shotstack sidecar. |

### Additive Studio Routes

These routes live in the root backend, but were added for the new UI bridge. They are backend routes in the old app runtime, not in `new-ui`.

| Route | Method | Responsibility |
| --- | --- | --- |
| `/api/studio/upload-audio` | POST | Bridge-friendly audio upload, storage write, `projects.audio_url` update, previous audio cleanup. |
| `/api/studio/extract-script` | POST | Store script file, call frozen extractor, merge into `project_state.script`. |
| `/api/studio/generate-script` | POST | Reuse old script generation and persist script, characters, locations, shot list. |
| `/api/studio/save-character` | POST | Upload character reference/wardrobe images and merge bio/images into `project_state.characters`. |
| `/api/studio/generate-character` | POST | Reconcile character template into canonical identity prompt lock and update KB; placeholder credit debit. |
| `/api/studio/save-location` | POST | Upload location reference/angle images and merge bio/images into `project_state.locations`. |
| `/api/studio/generate-location` | POST | Reconcile location template into canonical spatial prompt lock and update KB; placeholder credit debit. |
| `/api/studio/build-knowledge-base` | POST | Load latest project state and reuse the frozen KB builder. |

## Old Generation Architecture

The old backend's generation path is organized around small route handlers that:

1. Validate request payload.
2. Gather project state and reference assets.
3. Build a model prompt.
4. Resolve model option.
5. Run the provider call.
6. Normalize result.
7. Upload output to Supabase storage.
8. Return generated URL/path/metadata to the screen.
9. Let the screen persist merged shot/project state through `onDataUpdate`, or persist directly in the route when that route owns the state write.

Important utilities:

| Utility | Role |
| --- | --- |
| `src/utils/geminiAgents.js` | Script and shot-list agents. |
| `src/utils/googleModelFallbacks.js` | Model lists and retry classification. Current helper intentionally uses the first configured/default model and logs fallback classification. |
| `src/utils/generationModels.js` | Image/video model option registry and provider selection. |
| `src/utils/shotList.js` | Shot normalization, duration normalization, generated image/video field retention. |
| `src/utils/knowledgeBase.js` | Reads KB prompt locks and builds rich shot brain context. |
| `src/utils/shotOrchestration.js` | Canonical shot context and validation/referee helpers. |
| `src/utils/shotstack-python.js` | Calls the Python sidecar for render/status. |

## Old Knowledge Base

The old project uses a per-project knowledge base at `project_state.knowledge_base`.

Minimum usable shape:

| KB key | Meaning |
| --- | --- |
| `v` | Version, currently `1`. |
| `built_at` | ISO timestamp. |
| `project.preamble` | Global narrative context paragraph. |
| `characters[NAME].prompt_lock` | Locked character identity spec. |
| `locations[NAME].prompt_lock` | Locked location spec. |
| `style.global_lock` | Global visual style lock. |

The create route schedules KB rebuilds after changes to character, location, wardrobe, script, analysis, or style data. The KB is consumed downstream by:

- shot-list generation
- shot image generation
- shot video generation
- prompt rewriting
- wardrobe generation
- consistency checks

The KB is a central bridge between creative planning and generated media. Without it, later image/video prompts have less identity and style consistency.

## Old Account And Billing

Old account surfaces are root app pages:

| Page | Backend behavior |
| --- | --- |
| `src/app/page.js` | Supabase email/password sign-in and sign-up with full-name metadata. |
| `src/app/dashboard/page.js` | Authenticated project list/create/delete. |
| `src/app/profile/page.js` | Load user/profile, update `profiles.full_name`, display credits and member-since. |
| `src/app/billing/page.js` | Load credits and transactions, create Stripe checkout session. |
| `src/app/payment/page.js` | Auth-gated placeholder for payment methods. |

Credit data model:

- `profiles.credits` stores the current balance.
- `credit_transactions` stores purchase and deduction records.
- Stripe checkout metadata carries `userId` and `credits`.
- Stripe webhook uses `add_credits` RPC and writes an audit transaction.
- `src/utils/credits.js` includes a `deduct_credits` RPC helper, but not every newer route uses real profile credits yet.

## Old Final Assembly

The old Editor screen builds a final edit from generated clips/images and project audio.

Backend path:

1. `AssembleScreen` prepares edit settings and timeline payload.
2. `/api/shotstack/render` calls `runShotstackPython('render', payload)`.
3. Python sidecar submits to Shotstack and returns render id/status.
4. Screen stores `project_state.shotstack_export`.
5. `/api/shotstack/render/[renderId]` calls `runShotstackPython('status', { renderId })`.
6. Screen polls and stores completed status/render URL/errors.

This is backend-owned by the root app and Python service. The new UI currently has no completed editor page.

# Part 2 - New Project

## New Runtime

The new project is the standalone `new-ui` app.

Key runtime facts:

| Item | Value |
| --- | --- |
| App directory | `new-ui/` |
| Dev command | `cd new-ui && npm run dev` |
| Dev port | `3002` |
| Backend target | Root app, default `http://localhost:3000` |
| Backend origin env | `STUDIO_BACKEND_ORIGIN`, fallback `BACKEND_ORIGIN`, fallback `NEXT_PUBLIC_STUDIO_BACKEND_ORIGIN` |
| Optional bridge secret | `STUDIO_BACKEND_SHARED_SECRET` |
| Backend proxy | `new-ui/src/app/api/backend/[...path]/route.js` |
| Catch-all route | `new-ui/src/app/[[...slug]]/page.js` |

The new UI is intentionally separate from the backend repository/runtime. It forwards requests to the root app instead of embedding Supabase admin, model providers, Stripe, or Python sidecar logic.

## New UI Shell

Main files:

| Responsibility | File |
| --- | --- |
| Client-only app entry | `new-ui/src/components/CanvasAppClient.js` |
| Main screen orchestration | `new-ui/src/components/CanvasApp.js` |
| Route transition engine | `new-ui/src/lib/canvasRouter.js` |
| Workflow hamburger menu | `new-ui/src/components/WorkflowStepMenu.js` |
| Backend hook/state adapter | `new-ui/src/hooks/useStudioBackend.js` |
| Backend client calls | `new-ui/src/lib/backendClient.js` |
| Dashboard client calls | `new-ui/src/lib/dashboardClient.js` |
| Bridge proxy route | `new-ui/src/app/api/backend/[...path]/route.js` |

The new UI uses DOM route changes plus a catch-all Next route:

- `/dashboard`
- `/`
- `/<projectId>/brain`
- `/<projectId>/audio`
- `/<projectId>/player`
- `/<projectId>/analysis`
- `/<projectId>/script`
- `/<projectId>/script-analysis`
- `/<projectId>/characters`
- `/<projectId>/locations`
- `/<projectId>/shots`

## New Current Flow

| Order | New screen | Route | State gate | Backend ownership |
| --- | --- | --- | --- | --- |
| 1 | Dashboard | `/dashboard` | none | `/api/backend/dashboard/projects` |
| 2 | Brain Hub / start | `/` or `/<projectId>/brain` | none, but nodes appear after analysis/script | Local UI plus hydrated state |
| 3 | Audio Upload | `/<projectId>/audio` | project id required for backend save | `/api/backend/studio/upload-audio` |
| 4 | Music Player | `/<projectId>/player` | saved or local audio | `/api/backend/analyze` on analyze |
| 5 | Audio Analysis | `/<projectId>/analysis` | `analysisStatus === ready` or retained analysis | hydrated `project_state.analysis` |
| 6 | Script Upload | `/<projectId>/script` | analysis preferred for lyric generation | `/api/backend/studio/extract-script`, `/api/backend/studio/generate-script` |
| 7 | Script Analysis | `/<projectId>/script-analysis` | script exists | hydrated `project_state.script`, characters, locations |
| 8 | Brain Hub | `/<projectId>/brain` | analysis or script | unlocks character/location choices; shots has warning gate |
| 9 | Characters Canvas | `/<projectId>/characters` | script entities or saved characters | `/api/backend/studio/save-character`, `/api/backend/studio/generate-character`, KB build |
| 10 | Locations Canvas | `/<projectId>/locations` | script entities or saved locations | `/api/backend/studio/save-location`, `/api/backend/studio/generate-location`, KB build |
| 11 | Shots Canvas | `/<projectId>/shots` | script scenes/shot list | local canvas board/timeline now; media generation not wired |

The hamburger menu also lists pending surfaces:

- Looks
- Shot Plan
- Clips
- Editor

Those are visible in the flow menu but disabled/pending.

## New Backend Bridge

File: `new-ui/src/app/api/backend/[...path]/route.js`

The proxy maps:

```text
new-ui /api/backend/<path>
-> root backend /api/<path>
```

Bridge behavior:

| Behavior | Detail |
| --- | --- |
| Methods | GET, POST, PUT, PATCH, DELETE |
| Request body | Forwarded for non-GET/HEAD as array buffer |
| Forwarded headers | `Accept`, `Authorization`, `Content-Type` |
| Cookie forwarding | Always for dashboard project routes; optionally all routes with `STUDIO_BACKEND_FORWARD_COOKIES=true` |
| Bridge secret | Adds `x-studio-backend-key` if `STUDIO_BACKEND_SHARED_SECRET` is set |
| Backend unavailable | Returns 502 JSON with backend origin and detail |
| Caching | `no-store` |

This lets the new UI reuse old backend route contracts without exposing backend secrets to the browser.

## New Backend State Hook

File: `new-ui/src/hooks/useStudioBackend.js`

This hook is the new UI's adapter between screens and backend state.

It owns:

- current project id
- demo vs authenticated project mode
- audio upload status
- analysis status
- retained analysis hydration
- script status
- characters and locations slices
- shot list slice
- placeholder studio credits
- upload/generation errors
- audio artwork object URLs

Hydration sources:

- `?projectId=...`
- first non-screen path segment
- `NEXT_PUBLIC_STUDIO_PROJECT_ID`
- dashboard project open event
- `/api/backend/dashboard/projects/[projectId]`

Retained project state read from the backend:

- `projects.audio_url`
- `project_state.analysis`
- `project_state.audio_duration_seconds`
- `project_state.script`
- `project_state.characters`
- `project_state.locations`
- `project_state.shot_list`
- `project_state.studio_credits`

## New Implemented Backend Features

| Feature | New UI surface | Root backend route(s) | Persisted data |
| --- | --- | --- | --- |
| Project dashboard list/create/open/delete | Dashboard | `/api/dashboard/projects`, `/api/dashboard/projects/[projectId]` | `projects` rows and asset cleanup |
| Audio upload | Audio Upload | `/api/studio/upload-audio` | `projects.audio_url`, storage asset |
| Retained audio hydration | Dashboard -> Player | dashboard project GET | `projects.audio_url` |
| Audio analysis | Player -> Analysis | `/api/analyze` | `project_state.analysis`, `audio_duration_seconds` |
| Full lyrics and word timing render | Analysis | `/api/analyze` output | local render from retained analysis |
| Script upload/extraction | Script Upload | `/api/studio/extract-script` -> `/api/extract-script-file` | `project_state.script`, uploaded script asset |
| Script generation from lyrics | Script Upload | `/api/studio/generate-script` -> `geminiAgent.generateScript` | `script`, `characters`, `locations`, `shot_list` |
| Script analysis preview | Script Analysis | retained state | full script, scene summaries, extracted character/location names |
| Character canvas seeding | Characters | retained `project_state.characters` and script entities | local canvas nodes plus backend entities |
| Location canvas seeding | Locations | retained `project_state.locations` and script entities | local canvas nodes plus backend entities |
| Character upload/bio save | Characters | `/api/studio/save-character` | `project_state.characters`, storage assets |
| Location upload/bio save | Locations | `/api/studio/save-location` | `project_state.locations`, storage assets |
| Character prompt-lock generation | Characters | `/api/studio/generate-character` | `characters[i].canonical`, `knowledge_base.characters`, placeholder credits |
| Location prompt-lock generation | Locations | `/api/studio/generate-location` | `locations[i].canonical`, `knowledge_base.locations`, placeholder credits |
| Knowledge-base rebuild after entity save | Characters/Locations | `/api/studio/build-knowledge-base` | `project_state.knowledge_base` |
| Entity canvas tooling | Characters/Locations/Shots | local | localStorage canvas positions, viewport, history |
| Shots scene boards and timeline | Shots | local, using retained script/shot list | local scene positions and durations |

## New Canvas System

The new UI introduces infinite canvas behavior for entity and shots screens.

### Character And Location Canvas

Files:

- `new-ui/src/components/EntityCanvasScreen.js`
- `new-ui/src/components/canvas/EntityTemplate.js`
- `new-ui/src/components/canvas/EntityCard.js`
- `new-ui/src/hooks/useInfiniteEntityCanvas.js`
- `new-ui/src/hooks/entityCanvasModel.js`
- `new-ui/src/hooks/entityCanvasSelection.js`

Capabilities:

- one template per extracted character/location
- draggable templates and output cards
- links from templates to output cards
- reference image upload
- wardrobe/angle image upload
- bio/name editing
- selected template agent bubble
- generation actions
- pan and zoom
- box selection
- group movement
- Delete/Backspace removal
- undo/redo
- fit view
- minimap toggle
- compact rearrange
- localStorage persistence per project and entity type

Local storage key:

```text
aisStudio:canvas:<projectId>:<characters|locations>
```

### Shots Canvas

Files:

- `new-ui/src/components/ShotsScreen.js`
- `new-ui/src/components/ShotSceneContainer.js`
- `new-ui/src/components/SceneArea.js`
- `new-ui/src/components/ShotCard.js`
- `new-ui/src/components/ShotTimeline.js`
- `new-ui/src/hooks/useShotsCanvas.js`

Capabilities:

- scene boards derived from script scenes and shot list
- visual shot-board container
- selectable shot cards
- timeline under selected shot
- adjustable scene durations
- draggable scene boards
- pan and zoom
- fit view
- compact rearrange
- localStorage persistence per project

Local storage key:

```text
aisStudio:shots:<projectId>
```

Shots currently organize and preview scene/shot structure. Full old backend shot image/video generation is not wired into the new shots canvas yet.

## New Bridge-Ready But Pending Features

These old backend routes are reachable through `/api/backend/*`, but the new UI does not yet have full matching controls/screens.

| Backend capability | Old route(s) | New UI status |
| --- | --- | --- |
| Brain-dump refinement | `/api/process-wardrobe-brain-dump` | Not surfaced |
| Style bible generation | `/api/generate-style-bible` | Not surfaced |
| Character anchor/pose sheet generation | `/api/generate-character-anchor`, `/api/generate-character-pose`, `/api/split-character-sheet` | Partially superseded by new prompt-lock generation; old sheet controls pending |
| Location image/sheet generation | `/api/generate-location-image`, `/api/split-location-sheet` | Pending controls |
| Wardrobe text/image generation | `/api/generate-wardrobe-outfit`, `/api/generate-wardrobe-image` | Looks/Wardrobe screen pending |
| Shot-list generation | `/api/generate-shot-list` | Shot Plan screen pending |
| Shot image generation | `/api/generate-shot-image` | Shot generation controls pending |
| Prompt rewrite | `/api/rewrite-shot-prompt` | Pending |
| Shot video generation | `/api/generate-shot-video` | Clips screen pending |
| Final render/status | `/api/shotstack/render`, `/api/shotstack/render/[renderId]` | Editor screen pending |
| Real auth/profile/billing | Supabase pages and Stripe routes | Not present in new UI |

## New Left-Out Areas

| Area | Why it is currently left out |
| --- | --- |
| Native auth | Dashboard can forward old localhost cookies or bearer token, but no new login/signup UI exists. |
| Profile | No new profile route/screen. |
| Billing and Stripe checkout | No billing UI in current new app. |
| Real profile credits | Character/location generation uses placeholder per-project `studio_credits`. |
| Old global libraries | New canvases do not yet expose full `characters_library` and `locations_library` import/save/update/delete workflows. |
| Full project-state shell parity | New UI hydrates slices but does not yet expose generic `updateProjectState` to every screen. |
| Current-step persistence | New UI route state and local canvas storage differ from old `current_step` and `activeScreen` behavior. |
| Python sidecar management | New UI never launches or owns Python service. |
| Clips/editor production path | Backend is available through bridge, but screens are not done. |

## New Data Persistence Summary

| Data | New storage owner | Notes |
| --- | --- | --- |
| project list | backend `projects` table | via dashboard proxy |
| project title | backend `projects.title` | create/list/delete implemented; rename not currently documented as new UI feature |
| audio URL | backend `projects.audio_url` | uploaded through `/api/studio/upload-audio` |
| audio analysis | backend `project_state.analysis` | generated through old `/api/analyze` |
| script upload metadata | backend `project_state.script` | new studio extract route stores file and extracted text |
| generated script/creative plan | backend `project_state.script`, `characters`, `locations`, `shot_list` | new studio generate-script route |
| character images/bio | backend `project_state.characters` and storage | new save-character route |
| location images/bio | backend `project_state.locations` and storage | new save-location route |
| prompt locks | backend `project_state.knowledge_base` | generate-character/location and KB build routes |
| entity canvas layout | browser localStorage | not yet in `project_state` |
| shots canvas layout/durations | browser localStorage | not yet in `project_state` |

# Part 3 - Old vs New Comparison

## Flow Comparison

| Concern | Old project | New project |
| --- | --- | --- |
| Navigation model | StageRail numeric steps | URL-like canvas routes plus hamburger menu |
| Resume model | `activeScreen` localStorage and `project_state.current_step` | URL route, hydrated project slices, canvas localStorage |
| Generic state writes | `updateProjectData(updates)` in create route | Specific backend actions in `useStudioBackend` and entity routes |
| UI structure | Workflow shell with StageRail/top strip/three-pane screens | Full-screen animated canvas with floating workflow menu and tools pill |
| Backend calls | Direct fetch from old screens to `/api/*`, direct Supabase in some screens | `/api/backend/*` proxy plus additive `/api/studio/*` backend routes |
| Knowledge base | Auto scheduled in old create route after key updates | Debounced after character/location save; full status UI pending |
| Entity generation | Old anchor/pose/sheet generation and global library flows | New prompt-lock based templates/cards plus reference uploads |
| Media generation | Old Shots/Clips screens call image/video generation routes | Not wired into new Shots/Clips yet |
| Final render | Old Editor calls Shotstack sidecar | Pending |

## Backend Transfer Status By Old Step

| Old step | New parity status |
| --- | --- |
| Home | Mostly replaced by new Dashboard/Brain start. |
| Audio | Transferred for upload, player, analysis, retained hydration, transcript display. |
| Brain | Partially transferred for script upload/generation/analysis and extracted entities; full refinement pending. |
| Cast | Partially transferred with templates, upload, bio, prompt-lock generation; old global library and pose/sheet controls pending. |
| Sets | Partially transferred with templates, upload, bio, prompt-lock generation; old global library and generated sheets pending. |
| Looks | Pending. |
| Plan | Pending. |
| Shots | Visual canvas/timeline exists; old image generation/edit persistence pending. |
| Clips | Pending. |
| Editor | Pending. |
| Billing/Profile | Pending. |

## Migration Risks

| Risk | Why it matters | Suggested handling |
| --- | --- | --- |
| Split persistence model | Some new UI layout state is localStorage while old workflow state lives in Supabase | Decide which canvas state should become durable `project_state` before collaboration/multi-device use. |
| Placeholder credits | New entity generation deducts `project_state.studio_credits`, not real profile credits | Migrate to `profiles.credits` and `credit_transactions` when billing UI returns. |
| Auth dependency | New dashboard can depend on old localhost session cookie | Add native new UI auth/session or formal token handoff. |
| Old route shape drift | New UI proxies old routes, so old backend changes affect new UI | Keep a bridge contract document and route tests. |
| KB rebuild parity | Old route auto-rebuilds from a central state writer; new UI schedules from specific handlers | Add a shared project-state update bridge or central KB scheduler in new UI. |
| Global library parity | Old character/location libraries are deep workflows, not just uploads | Rebuild library UX intentionally on canvas rather than copy old sidebars blindly. |
| Shot media gap | New Shots canvas organizes boards but does not call image/video generation | Define shot selection, batch generation, status, retry, and persistence before wiring routes. |
| Python sidecar opacity | New UI cannot render final video without root backend and Python service | Keep editor docs clear: new UI forwards only; root app owns sidecar runtime. |

# Appendices

## Appendix A - Root Backend Route Map

| Group | Routes |
| --- | --- |
| Dashboard | `/api/dashboard/projects`, `/api/dashboard/projects/[projectId]` |
| Audio | `/api/analyze`, `/api/studio/upload-audio` |
| Script | `/api/extract-script-file`, `/api/generate-script`, `/api/studio/extract-script`, `/api/studio/generate-script` |
| Brain and KB | `/api/process-wardrobe-brain-dump`, `/api/build-knowledge-base`, `/api/studio/build-knowledge-base` |
| Characters | `/api/generate-character-anchor`, `/api/generate-character-pose`, `/api/split-character-sheet`, `/api/studio/save-character`, `/api/studio/generate-character` |
| Locations | `/api/generate-location-image`, `/api/split-location-sheet`, `/api/studio/save-location`, `/api/studio/generate-location` |
| Wardrobe and style | `/api/generate-style-bible`, `/api/generate-wardrobe-outfit`, `/api/generate-wardrobe-image` |
| Shots and clips | `/api/generate-shot-list`, `/api/generate-shot-image`, `/api/generate-shot-video`, `/api/rewrite-shot-prompt` |
| Render | `/api/shotstack/render`, `/api/shotstack/render/[renderId]` |
| Billing | `/api/checkout/session`, `/api/webhooks/stripe` |

## Appendix B - New UI Route Map

| Route | Screen |
| --- | --- |
| `/dashboard` | Project dashboard |
| `/` | Dashboard boot or Brain alias depending router state |
| `/<projectId>/brain` | Brain hub |
| `/<projectId>/audio` | Audio upload |
| `/<projectId>/player` | Music player and analyze entry |
| `/<projectId>/analysis` | Audio analysis |
| `/<projectId>/script` | Script upload/generation |
| `/<projectId>/script-analysis` | Script analysis |
| `/<projectId>/characters` | Character infinite canvas |
| `/<projectId>/locations` | Location infinite canvas |
| `/<projectId>/shots` | Shots scene canvas |

## Appendix C - Important Documentation Files

| File | Purpose |
| --- | --- |
| `obsidian/50_Engineering/Architecture.md` | Maintained architecture memory and new UI changelog. |
| `obsidian/30_Resources/Codebase-Graph-Snapshot/Codebase Graph Snapshot - 2026-05-15.md` | Archived graph snapshot and cross-module notes. |
| `new-ui/docs/backend-feature-transfer.md` | Backend feature transfer inventory. |
| `new-ui/docs/old-ui-backend-feature-checklist.md` | Screen-by-screen old backend migration checklist. |
| `supabase_schema.sql` | Database, RLS, storage bucket, and library table schema. |

## Appendix D - Runbook

Old backend/root app:

```bash
npm run dev
```

New UI app:

```bash
cd new-ui
npm run dev
```

Expected local URLs:

- Old backend/root app: `http://localhost:3000`
- New UI: `http://localhost:3002`

When the backend app is not on `http://localhost:3000`, set:

```bash
STUDIO_BACKEND_ORIGIN=http://localhost:<port>
```

Optional trusted bridge settings:

```bash
STUDIO_BACKEND_SHARED_SECRET=<secret>
STUDIO_BACKEND_FORWARD_COOKIES=true
```

## Appendix E - Source Cross-Check

This document was cross-checked against:

- old route shell: `src/app/create/[projectId]/page.js`
- old workflow rail: `src/components/StageRail.js`
- old screens: `src/components/screens/*.js`
- old API route tree: `src/app/api/**/route.js`
- database schema: `supabase_schema.sql`
- KB utilities: `src/utils/knowledgeBase.js`
- model fallback utilities: `src/utils/googleModelFallbacks.js`
- new UI shell: `new-ui/src/components/CanvasApp.js`
- new UI backend hook: `new-ui/src/hooks/useStudioBackend.js`
- new UI proxy: `new-ui/src/app/api/backend/[...path]/route.js`
- new UI backend client: `new-ui/src/lib/backendClient.js`
- new UI dashboard client: `new-ui/src/lib/dashboardClient.js`
- new UI feature catalog: `new-ui/src/lib/backendCatalog.js`
- migration docs: `new-ui/docs/backend-feature-transfer.md`, `new-ui/docs/old-ui-backend-feature-checklist.md`
