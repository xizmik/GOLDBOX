# GOLDBOX

GOLDBOX is an early browser-based creator platform: build 3D scenes, learn programming, and eventually publish playable projects.

## Requirements
- Node.js 20.19+ or 22.12+
- A Supabase project (optional for local UI preview; required for accounts/cloud projects)

## Run locally
```bash
npm install
cp .env.example .env
npm run dev
```
Open the local URL printed by Vite.

## Connect Supabase
1. Create a project at https://supabase.com.
2. In Project Settings → API, copy the Project URL and the publishable/anon key.
3. Put them into `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. In Authentication → Providers → Email, turn off email confirmations for this username-only MVP.
5. Open SQL Editor and run `supabase/schema.sql`.
6. Restart Vite after changing `.env`.

### Important about username-only accounts
Supabase Auth natively supports email/password and phone-based sign-in, not arbitrary username/password. This MVP maps a username to an internal synthetic email alias. Email confirmation must be disabled. There is no password recovery without adding a real email address later. Never expose the Supabase `service_role` key in `.env` or frontend code; only the publishable/anon key belongs in the browser.

## Current prototype scope
- Responsive GOLDBOX shell and navigation
- Three.js 3D viewport with primitive scene objects
- Object hierarchy and editable position/color/name
- Monaco code editor tabs for JavaScript, TypeScript and Lua
- Starter visual-blocks panel
- Basic asset shelf with primitive objects
- Supabase auth wiring and project save/publish data calls
- Local project save fallback

## Not implemented yet
This is the first foundation, not a finished Roblox competitor. Real Blockly workspace, safe isolated script runtime, physics simulation, drag-and-drop transform gizmos, custom model import/export, public game browser/play runtime, and full collaborative asset marketplace are next milestones. The code-run button intentionally does not execute arbitrary user code in the main page.
