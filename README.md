# GOLDBOX

GOLDBOX is an early browser-based creator platform: build 3D scenes, learn programming, and eventually publish playable projects.

## Stack
- React + Vite + TypeScript
- Three.js for the 3D viewport
- Supabase for authentication and cloud project storage
- Render Static Site for hosting

## Run locally
```bash
npm install
cp .env.example .env
npm run dev
```

## Deploy on Render
This repository includes a `render.yaml` Blueprint for a Render Static Site.
1. In Render, choose **New → Blueprint** and connect this GitHub repository.
2. Render will install dependencies, run the production build, and publish the `dist` directory.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Render service environment before deploying if cloud accounts and saving are needed.

## Supabase
1. Create a project at https://supabase.com.
2. In Project Settings → API, copy the Project URL and the publishable/anon key.
3. Set them as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Run `supabase/schema.sql` in the SQL Editor.

Never put a database password or the Supabase `service_role` key in frontend environment variables. Only the publishable/anon key belongs in browser code.

## Prototype status
This is an initial foundation, not a finished Roblox competitor. The current prototype includes a 3D viewport with primitive objects, an object hierarchy, editable object properties, code-editor tabs, a starter blocks panel, a basic asset shelf, Supabase wiring, and local project saving.

Real Blockly workspace behavior, secure isolated script execution, physics simulation, transform gizmos, model import/export, public game discovery/playback, and a full asset marketplace remain future milestones. Arbitrary user code is not executed in the main browser page.
