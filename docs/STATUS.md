# Status, test results, pending work

## Iteration 3: customer demo mode (see docs/DEMO.md)
Added a local, credential-free demo (`npm run demo`, port 5180) with 66 students, 7 faculty, 13 courses, exams, performance data and simulated payments. New screens built for it (and usable against the real backend): **question bank, test builder (online MCQ + offline paper), results, offline marks, retests, student performance (teacher), announcements, reports (8 Excel exports), settings (performance thresholds), my students, student materials/announcements, richer student dashboard**.

| Suite | Result |
|---|---|
| Demo workflows, desktop Chrome + Pixel 5 (`cd e2e && npm run test:demo`) | **32 / 32** |
| Production e2e (mocked API; 4 device profiles) | **119 / 120** first run; the one failure (iPhone WebKit, a 5 s timeout) passed on 2 reruns alone |
| Portal unit tests | **15 / 15** (added seed integrity) |
| Database / RLS | **70 / 70** (unchanged) |
| Production build | passes; `check-no-demo` confirms no demo code/credentials in dist |

Bugs found and fixed while building the demo: login filters ignored unselected columns (demo engine); demo student id collided with a generated student; materials publish/delete gave no feedback (**real UI bug**); mobile Logout button had no accessible name (**real a11y bug**); dashboard chart axes clipped. The demo engine is NOT the security layer: real access control remains the SQL RLS tested above.

Still pending for production (unchanged): Supabase connection and live verification, Razorpay functions, site asset optimisation. The new management screens have been exercised only against the demo engine, not the real database, so expect small adjustments (e.g. PostgREST embedding) at first live run.


_Updated: 2026-12-08, end of Iteration 2 (branch `dev`). "Tested" means actually run; see the limits of each suite._

## Decisions approved by the owner
Classes 6-12 with admin activate/deactivate · keep website/branding/videos (optimise before launch) · Cloudflare Pages + Supabase Cloud · two portals only · teachers restricted to assigned classes/subjects/courses · rule-based exams (no AI).

## Git
Local repo connected to `origin` = `Sathishr1612/akshayaedu-new`. History verified before branching: `origin/main` = 2 commits (`331567d first commit`, `8fc069f finlal`), working tree was identical. Work is on local branch `dev` (created from `origin/main`). **Nothing pushed; `main` untouched; no force pushes.**

## Implemented and tested (against mocks / in-process PostgreSQL)
| Area | What exists | How it was verified |
|---|---|---|
| Database + RLS + exam/payment functions | 5 migrations (unchanged this iteration) | 70 SQL tests (PGlite) |
| Management: Dashboard (live counts, 4 charts, recent activity, quick actions), Classes & subjects (activate/deactivate), Courses (create/edit/publish/unpublish/archive, batches), Faculty (invite via Edge Function, subject+class/course assignment, public-profile toggle, deactivate), Students (search/filter/export/deactivate), Enrollments (offline payment approval, cancel/revoke), Study materials (validated upload with progress to private bucket, chapters, publish, signed-URL open, delete), Class schedule (IST, Meet link, conflict errors, cancel), Attendance (mark/save/export), Admission enquiries (search/filter/status/notes/export), Payments (filter by status/date, totals, export) | Type-checked; 4 pages exercised in browser against a mocked API (dashboard, enquiries, role menus, URL guard) |
| Student: registration w/ consent, login, browse + filter + details + enrollment request (batch, consent gate), My Courses, course page (materials by chapter, signed links, upcoming classes, Join button window), Online classes, Timetable, Attendance %, Payment history, Tests list, timed test taking (server clock, autosave, auto-submit, negative-marking notice), results review, Performance (subject chart, weak chapters, honest improvement text, recommendations, practice-test generation), Profile | Browser tests with mocked API: browse/enroll dialog, full test flow, auto-submit at zero, results, performance, layouts |
| Teacher restrictions | DB (RLS) + menu + URL bounce | SQL tests (isolation); browser tests (menu, forbidden URL redirect) |
| Public website | Login / Register / Management login / Online & Offline course links on all 8 pages; `courses.html` shows published courses (static programmes remain as fallback + friendly note); `admission.html` stores enquiries via `submit_enquiry` (falls back to the old mailto when no backend is configured) | Browser tests: 8 pages x 8 widths no overflow, live courses, failure fallback, empty fallback, form submit + rate-limit message, SPA refresh via `_redirects` |
| Excel export | ExcelJS, formula-injection safe | unit test |

## Test results (actual runs)
| Suite | Command | Result |
|---|---|---|
| Database / RLS / business logic (9 users) | `cd tests && npm run test:db` | **70 / 70** |
| Portal unit tests | `cd portal && npm test` | **10 / 10** (roles nav, password rules, Excel safety, upload validation, exam clock/improvement rules) |
| Type check | `cd portal && npm run typecheck` | clean |
| Browser (Playwright): desktop Chrome 1440, iPad (chromium), Pixel 5 (chromium), iPhone 13 (WebKit) | `cd e2e && npx playwright test` | **120 / 120** |

**Limits of the browser tests (important):** they run the real production build served with the real `_redirects` rules, but the Supabase API is **mocked** (`e2e/tests/mock.ts`). They prove layout, routing, role-based UI, and that the UI sends the right calls. They do **not** prove the backend behaves (that is covered separately by the SQL tests, and by `tests/live/verify-live.mjs` once credentials exist). Android/iOS are emulated device profiles, not physical phones.

## BLOCKED: needs credentials (none were present in the environment)
No `.env`/`.env.local` with Supabase values was found, so I did **not** connect to or modify any Supabase project. Not yet verified on a real project: migrations apply on Supabase, real signup + email verification, `invite-user`, storage policies on the real `storage.objects`, signed URLs, Razorpay.
Prepared for the moment you supply them: `tests/live/verify-live.mjs` (refuses to run unless `TARGET_ENV=development` and `CONFIRM_PROJECT_REF` matches the URL; creates throw-away users; checks anon denial, consent, role forging, enquiry RPC, teacher upload/denial, signed URL for enrolled vs unenrolled vs revoked vs anon, invite-user rejection).

To unblock, create a **development** Supabase project and put in `portal/.env.local` and `tests/live/.env.local` (both git-ignored): URL, anon key, service-role key (service key only in `tests/live`). Then: `supabase link --project-ref <ref>` → I confirm the ref with you → `supabase db push` → `supabase functions deploy invite-user` → bootstrap admin → `node tests/live/verify-live.mjs`.

## Not built yet (honest list)
* Management: **test builder / question bank UI, offline-marks entry, retest & revision-assignment UI, student-performance view for teachers, reports page, announcements, settings page, "My students" page** (the database functions for all of these exist and are tested; the screens do not). Student **Study Materials** and **Announcements** list pages (materials are reachable from each course page).
* Razorpay: Edge Functions + checkout (needs test keys). Until then online enrollments stay *pending* and are activated by staff via "Record payment & approve"; the UI says so. Receipts (jsPDF) not built.
* Video/image optimisation of the ~300 MB site assets.
* Supabase-generated TypeScript types (queries use hand-written row types).
* Accessibility audit, real-device testing, load testing.

## Credentials / decisions still needed
1. Development Supabase project (URL, anon key, service-role key) and, later, production project.
2. SMTP provider for auth emails.
3. Razorpay test keys (then live keys after KYC).
4. Cloudflare account/domain.
5. Permission to `git push -u origin dev` (not done).

## Iteration 4: simplified roles
Only Admin, Teacher and Student are exposed in the demo login and the invite form; the Staff role, permissions, policies and tests remain in the database/backend for a future release. Demo suite now 40/40 (incl. one-click logins for all three roles, teacher restrictions, no Staff text on the login screen).
