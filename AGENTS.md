# AGENTS.md — GoldBox

## Commands
- `npm install` — install dependencies (Node 20.19+ / 22.12+).
- `npm run dev` — Vite dev server (proxies `/api` to `http://localhost:8787`).
- `npm run server` — AI/static Node server on `PORT` (default 8787).
- `npm run build` — `tsc -b && vite build`.
- `npm start` — production server (serves `dist` + API).
- `npm test` — vitest (`tests/**/*.test.ts`, jsdom).
- Typecheck only: `npx tsc -b`.

## Project layout
- `src/app.tsx` — shell: nav, auth, autosave, publish, play overlay.
- `src/pages/` — Studio, Play, AI creator, Discover, Projects modal.
- `src/components/` — CharacterEditor, DialogueEditor, SettingsModal, AuthModal.
- `src/game/` — data model, defaults/normalization, character model, play runtime, block interpreter, audio, storage.
- `src/engine.ts` — Three.js editor scene (objects, NPC previews, trigger zones, spawn marker, transform gizmos).
- `src/blocks.ts` — Blockly definitions, toolbox, block catalog, dropdown providers.
- `src/runtime.ts` — JS Web Worker and Lua (fengari) sandboxes for editor scripts.
- `src/backend.ts` — Supabase auth/project/publish API.
- `server/` — dependency-free Node HTTP server; API key stays server-side.
- `supabase/schema.sql` + `supabase/migrations/` — database schema.
- `tests/` — vitest unit/integration tests.

## Invariants
- Project name is **GoldBox** everywhere; never reintroduce "MAVORA" in user-facing strings.
- `GameProject.version` is `3`. Any new persisted field must be normalized in `normalizeProject()` with safe defaults.
- `aiGenerated` must survive edits, saves and republishing. It is stored in `data.aiGenerated` and the `ai_generated` column.
- Do not add UI-only blocks, buttons or settings. Every control must be wired to real behavior.
- Blockly dropdown values may reference entity ids that are not yet loaded. Use `loadBlocksXml()` / `collectSerializedDropdownValues()` when importing schemas.
- Server-side secrets (`OPENAI_API_KEY`) must never be exposed via `VITE_*` variables.
- AI output is untrusted: validate actions with `validateAiActions()`/`sanitizeActions()` and apply via `applyAiActions()`.

## Testing
- Add tests for interpreter semantics, AI action application, normalization/migrations and template generation.
- Use headless `Blockly.Workspace` + `loadBlocksXml()`; do not rely on DOM rendering.
- `npm test` must stay green; `npm run build` must stay green before committing.

## Styling
- Dark, minimal GoldBox palette: `#090b10`, `#111620`, `#252d3b`, gold accent `#b58b3c` / `#d5b56b`.
- New UI styles go to `src/ui.css` (the legacy `src/styles.css` is minified).
