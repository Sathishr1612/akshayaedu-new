# Akshaya Education: website + learning platform

One repository, one domain, one backend:

| Part | Tech | Where |
|---|---|---|
| Public website (existing, unchanged) | HTML / CSS / JS | repo root (`index.html`, `courses.html`, …, `assets/`) |
| Management Portal (admin, teacher, staff) + Student Portal | React 18, Vite, TypeScript, Tailwind | `portal/` → served at `/portal/` |
| Database, auth, storage, authorization | Supabase (PostgreSQL + RLS) | `supabase/migrations/` |
| Server-side functions | Supabase Edge Functions (Deno) | `supabase/functions/` |

Current status: **Phases 1-2 complete, Phase 3 foundation in place.** See [docs/STATUS.md](docs/STATUS.md).

## Technical documentation
Full developer reference: [docs/TECHNICAL_DOCUMENTATION.md](docs/TECHNICAL_DOCUMENTATION.md). Slide deck: `presentations/Akshaya_Education_Technical_Documentation.pptx` (rebuild with `node scripts/docs/build-pptx.mjs`).

## Customer demo (no backend needed)
`npm run demo:install && npm run demo` then open http://localhost:5180/portal/login. Accounts and walkthrough: [docs/DEMO.md](docs/DEMO.md).

## Quick start (local)
```bash
# 1. database tests (no Supabase account needed; runs all migrations on an in-process PostgreSQL)
cd tests && npm install && npm run test:db

# 2. portal
cd ../portal && npm install
cp .env.example .env.local        # fill in VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
npm run dev                       # http://localhost:5173/portal/
npm run typecheck && npm test

# 3. production bundle = website + portal
cd .. && node scripts/build-site.mjs   # output in ./dist
```
Backend setup: [docs/SETUP_AND_DEPLOYMENT.md](docs/SETUP_AND_DEPLOYMENT.md). Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Repository layout
```
*.html, style.css, script.js, assets/   existing public website (untouched)
portal/                                 React app (base path /portal/)
supabase/migrations/                    5 ordered SQL migrations (schema, RLS, functions, views, storage, seed)
supabase/functions/invite-user/         admin-only account invitations
scripts/build-site.mjs                  website + portal -> dist/, SPA fallback files for Cloudflare/Hostinger
tests/db/run.mjs                        migration + RLS + business-logic tests (PGlite)
docs/                                   architecture, setup/deploy/backup, status & test report
```
