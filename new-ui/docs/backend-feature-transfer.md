# New UI Backend Feature Transfer

Last updated: 2026-06-08

For the permanent screen-by-screen checkbox tracker, use `new-ui/docs/old-ui-backend-feature-checklist.md`.

## Runtime Boundary

The new UI remains a separate Next.js app and talks to the backend app through `new-ui/src/app/api/backend/[...path]/route.js`.

- New UI dev server: `http://localhost:3002`
- Backend app dev server: `http://localhost:3000`
- Backend origin env: `STUDIO_BACKEND_ORIGIN`
- Optional bridge secret: `STUDIO_BACKEND_SHARED_SECRET`

The bridge maps `new-ui /api/backend/<path>` to `backend /api/<path>`, and injects the shared secret server-side when configured.
It forwards selected request headers (`Accept`, `Authorization`, and `Content-Type`) by default. Dashboard project routes also forward cookies so the new UI can import projects from the old backend session when both apps run on `localhost`. Other backend routes forward cookies only when `STUDIO_BACKEND_FORWARD_COOKIES=true`, which should be used only with a trusted backend origin.

## Transferred Into The Current Screens

| Feature | Old backend/source | New UI surface | Status | Notes |
| --- | --- | --- | --- | --- |
| Project dashboard library | `src/app/dashboard/page.js` plus copied `/api/dashboard/projects` routes | Dashboard | Transferred | The new dashboard boots first, imports the same authenticated projects from the old backend session, creates titled projects, deletes projects through the backend cleanup route, and falls back to local demo rows when auth is not connected. |
| Audio upload to Supabase assets | `src/components/screens/UploadAudioScreen.js` plus new `src/app/api/studio/upload-audio/route.js` | Audio Upload | Transferred | Selecting or dropping an audio file uploads it through `/api/backend/studio/upload-audio`, updates `projects.audio_url`, and returns the public audio URL. |
| Retained project audio and analysis | `src/app/api/dashboard/projects/[projectId]/route.js`, `projects.audio_url`, `project_state.analysis` | Dashboard -> Player/Analysis | Transferred | Opening a project now fetches the saved project row, restores `audio_url` and prior analysis, and routes to Player or Analysis instead of forcing another upload/analyse pass. |
| Audio transcript and song analysis | `src/app/api/analyze/route.js` | Player -> Analysis | Transferred | The player calls `/api/backend/analyze` with `projectId`, `audioUrl`, and duration. The backend stores `project_state.analysis`; the new UI renders BPM, duration, lyric count, full lyrics, word-level timing, genre, mood, and summary. |
| Script file extraction | `src/app/api/extract-script-file/route.js` plus new `src/app/api/studio/extract-script/route.js` | Script Upload | Transferred | Dropping a PDF/TXT/MD on the Script screen stores it in `assets/<projectId>/scripts/`, reuses the frozen extractor server-side, and persists `project_state.script` (raw text, summary, mood, visual notes, file metadata). |
| Creative plan/script generation | `src/utils/geminiAgents.js` `generateScript` plus new `src/app/api/studio/generate-script/route.js` | Script Upload | Transferred | "Generate Script From Lyrics" sends the analysed lyrics; the backend runs `geminiAgent.generateScript` and persists `script` + `characters` + `locations` into `project_state`. Generated shot ideas are preserved as `script.draft_shot_ideas` until the user explicitly creates/imports a Shot Plan. |
| Editable high-level script scenes | new `src/app/api/studio/save-script-analysis/route.js` | Script Analysis | Transferred | The Script Analysis screen now supports scene edit, insert, remove, reorder, and saves the prioritized user-edited `project_state.script.scenes` before moving back to Brain. |
| Script-derived character/location templates | `project_state.characters`, `project_state.locations`, `project_state.script.file_detected_entities` | Brain Hub, Characters, Locations | Transferred | After Script Analysis, the Brain Hub marks script done and unlocks floating Characters and Locations nodes. Those screens seed one draggable empty canvas template per extracted entity while full generation/library behavior remains pending. Canvas layout (template positions + viewport) persists to `localStorage` per project+type, and newly detected names are merged in without resetting existing templates. |
| Character reference/wardrobe upload + bio | `src/components/screens/CharactersScreen.js` plus new `src/app/api/studio/save-character/route.js` | Character Brain Dump templates | Transferred | Each character template uploads reference + wardrobe images to `assets/<projectId>/characters/<name>/` and edits a description; all merge into `project_state.characters` (`images`/`wardrobe_images` as `{url,path}`, `description`). Individual images are deletable (sends `removePath`, which filters the slice and removes the storage object). Templates are selectable (click/drag auto-selects; click empty canvas deselects); the selected card shows a translucent toolbar floating above its top edge with delete + fit-to-window controls (room to add more). |
| Character generation (identity lock) | new `src/app/api/studio/generate-character/route.js` (reuses `@google/genai` multimodal, same as the KB master agent) | Character card "Generate Character" | Transferred | A character card linked to a filled template runs a multimodal pass that reconciles the reference + wardrobe images + bio into a canonical **identity prompt-lock** (immutable face/physique/hair separated from mutable wardrobe; self-contained, pronoun-free, injected verbatim downstream), writes it to `project_state.characters[i].canonical/prompt_lock` and `knowledge_base.characters[name]`, and deducts placeholder credits (`project_state.studio_credits`, default 100, cost 20). Each uploaded wardrobe image is also analysed into a prompt-ready outfit `{outfit_name, description, image_url}` stored on `characters[i].wardrobe_outfits` + `knowledge_base.characters[name].wardrobe`; the primary becomes `default_outfit`/`costume`, which the frozen `getCharacterWardrobeContext` injects into shot prompts. Quota/billing (429) is surfaced as a clear "no credits charged" message. Rules: a template may feed many cards; a card takes one input. |
| Location reference/angle upload + generation (spatial lock) | new `src/app/api/studio/save-location/route.js` + `src/app/api/studio/generate-location/route.js` | Location canvas (same node logic as Characters) | Transferred | The Locations screen mirrors Characters via shared, config-driven `EntityTemplate`/`EntityCard`: a location template uploads reference + **angle** images (different viewpoints) + notes to `assets/<projectId>/locations/<name>/`, stored on `project_state.locations[i]` (`images`/`angle_images`). A linked location card's "Generate Location" reconciles the angles into canonical **spatial data** (type, atmosphere, time/light, palette, materials, `spatial_layout`, production notes + an 80–120-word location `prompt_lock`), written to `locations[i].canonical` and `knowledge_base.locations[name]` (the shape `getLocationWardrobeContext`/shot prompts read). Costs the same placeholder credits. |
| Wardrobe-by-location persistence | new `src/app/api/studio/save-wardrobe/route.js` | Character template wardrobe section | Transferred | Each character template builds one outfit slot per saved location, supports multiple outfit image uploads, text notes, and stores the old-backend-compatible `project_state.wardrobe[]` location matrix (`location_name`, `outfits[]`, `character_name`, `outfit_name`, `description`, `image_url`, `image_path`, `images[]`). |
| Generation credits (placeholder) | `project_state.studio_credits` | Credits chip on the Characters + Locations canvases | Transferred (placeholder) | No real billing yet — a per-project balance (default 100) shown as a chip and deducted server-side per generation; the route refuses at < cost (402). |
| Knowledge base build | `src/app/api/build-knowledge-base/route.js` plus new `src/app/api/studio/build-knowledge-base/route.js` | Automatic after character/location/wardrobe saves and before AI shot-plan generation | Transferred | Supported saves schedule a debounced KB rebuild, and the Shot Plan gate rebuilds KB before AI generation. The bridge route loads the latest `project_state` and reuses the frozen master KB agent to write `project_state.knowledge_base` (character/location/style prompt-locks). |
| Draft shot-plan creation | `src/app/api/generate-shot-list/route.js` plus new `src/app/api/studio/save-shot-plan/route.js` | Shots canvas gate | Transferred | Opening Shots without a saved plan shows the cat gate with upload, paste, and generate actions. JSON/TXT upload and pasted loose shot lines are parsed locally; AI generation calls the old shot-list backend with the full project context. Saving writes `project_state.shot_list` plus draft `project_state.shot_list_meta`. |
| Shot-plan canvas editing | new `src/app/api/studio/save-shot-plan/route.js` | Shots canvas | Transferred | Selecting a shot exposes editable title, prompt, and duration fields. Saving renormalizes the full flat shot list with the Veo-safe old backend normalizer and persists it back to `project_state.shot_list`. |
| Separate backend runtime | Root Next backend and `python-service/` stay outside `new-ui` | API bridge | Transferred | The new UI forwards requests only. Backend secrets, model SDKs, Supabase admin, Stripe, and Python sidecar runtime stay in the backend app. |

## Bridge-Ready But Not Yet Surfaced

These backend routes can be reached through `/api/backend/...`, but the current new UI has no matching page/control yet.

| Feature | Backend route(s) | Needs in new UI |
| --- | --- | --- |
| Auth/session UI for dashboard | `/api/dashboard/projects` | Sign-in/session screen or Supabase client session bridge |
| Brain dump refinement | `/api/process-wardrobe-brain-dump` | Character/location/style brain-dump inputs |
| Character anchor/pose generation | `/api/generate-character-anchor`, `/api/generate-character-pose`, `/api/split-character-sheet` | Character generation controls and reference-sheet upload flow |
| Location image/sheet generation | `/api/generate-location-image`, `/api/split-location-sheet` | Location generation controls and reference upload flow |
| Style bible generation | `/api/generate-style-bible` | Style page or story/style side panel |
| Wardrobe text/image generation | `/api/generate-wardrobe-outfit`, `/api/generate-wardrobe-image` | Generate controls inside the character template wardrobe section |
| Shot image generation and prompt rewrite | `/api/generate-shot-image`, `/api/rewrite-shot-prompt` | Shots/storyboard page |
| Shot video generation | `/api/generate-shot-video` | Clips page |
| Final render/status | `/api/shotstack/render`, `/api/shotstack/render/[renderId]` | Editor/assembly page and Python sidecar |

## Left Out For Now

| Feature | Reason |
| --- | --- |
| Auth, signup, login, and profile UI | The dashboard can reuse the old backend localhost session, a bearer token, local storage token, or demo data, but the new UI still needs a real auth/session flow. |
| Billing, credits, and Stripe checkout/webhook UI | There is no billing/account surface in the current dashboard/audio flow. Backend routes remain in the backend app. |
| Character and location library persistence | The new UI now has seeded canvas templates and project-state saves/generation, but old UI global library import/save/update/delete is not transferred yet. |
| PDF shot-list parsing | The Shots gate exposes JSON/TXT upload, paste, and AI generation. PDF parsing is intentionally left for the next pass. |
| Python sidecar process management | The UI bridge does not start or package `python-service`; the backend app still owns `PYTHON_SERVICE_URL` and sidecar orchestration. |
| Full project state navigation and StageRail parity | Current new UI routes cover Dashboard -> Start/Brain -> Audio -> Player -> Analysis -> Script -> Script Analysis -> Characters/Locations canvases. Later workflow steps need new screens before their backend features can be transferred cleanly. |

## Local Test Recipe

1. Start the backend app from the repo root with the usual backend env:
   `npm run dev`
2. Start the new UI:
   `cd new-ui && npm run dev`
3. Open the old dashboard once so the backend session is active:
   `http://localhost:3000/dashboard`
4. Open the new UI:
   `http://localhost:3002`
5. Open or create a project from the dashboard.
6. Drop an audio file, wait for upload, then run analysis from the player screen.

## Source Of Truth

The screen-by-screen migration checklist lives in `new-ui/docs/old-ui-backend-feature-checklist.md`.
The machine-readable feature catalog lives in `new-ui/src/lib/backendCatalog.js` and is exposed at `GET /api/backend/features`.
