# Customer demonstration (local demo mode)

A self-contained copy of the application running on **fictional sample data**, with **no Supabase, Razorpay or internet backend**. It exists only for presentations. Production authentication, database security and payment verification are untouched.

## Start
```
npm run demo:install      # once (installs portal dependencies)
npm run demo              # or double-click start-demo.cmd
```
Wait for "ready", then open:

| What | URL |
|---|---|
| Public website (existing site, linked to demo data) | http://localhost:5180/ |
| Courses page (published demo courses) | http://localhost:5180/courses.html |
| Admission enquiry form | http://localhost:5180/admission.html |
| Login (student) | http://localhost:5180/portal/login |
| Login (admin / teacher / staff) | http://localhost:5180/portal/login?as=management |
| Management dashboard | http://localhost:5180/portal/management |
| Student dashboard | http://localhost:5180/portal/student |

## Accounts (demo only; they work nowhere else)
| Role | Email | Password |
|---|---|---|
| Admin | admin@example.com | AdminDemo123! |
| Teacher (Physics, Class 10 and 12) | teacher@example.com | TeacherDemo123! |
| Student (Aarav Menon, Class 10) | student@example.com | StudentDemo123! |

The login page shows three buttons (**Admin Login**, **Teacher Login**, **Student Login**): one click signs in with that demo account. You can also type the credentials. There is no Staff option in this release; Staff support remains in the backend (database roles and policies) as an optional future feature.

## Sample data
66 students (Classes 6-12) · 7 faculty · 13 courses (online and offline, one draft that stays off the public site) · 8 subjects · materials and question papers · class schedules (past and upcoming) · attendance records · ~100 payments (every online one is marked **simulated**) · question bank (40 MCQs) · 4 online tests + 1 offline paper · attempts for ~14 students · 12 enquiries · announcements.
Aarav's story is built in: he is **weak in Refraction**, **improved on the Maths test** (same test, two attempts), has Refraction revision notes recommended, and can generate a practice test from the bank. He is **not** enrolled in Chemistry Class 10 so you can enrol live.

## Suggested 10-minute walkthrough
1. **Website**: open `courses.html` (live courses) → `admission.html`, send an enquiry.
2. **Admin** (`?as=management`): dashboard (real counts and charts) → Enquiries (the one just sent is there) → Courses (create/publish; it appears on the website) → Enrollments → Payments (note "simulated") → Reports (Excel).
3. **Student**: Browse courses → Chemistry Class 10 → choose batch → **Request and pay (SIMULATED)** → My Courses shows it active → Payment history.
4. **Teacher**: only Physics 10/12 courses; try a forbidden URL (it bounces back). Materials → upload any PDF → Publish → log in as student: it is there.
5. **Exam creation**: Teacher → Question bank → Add question → Tests → Create test (pick the questions) → Publish. Student → Tests → take it (timer, autosave, submit). Answers stay hidden. Teacher → **Publish results**. Student → Review answers.
6. **Improvement**: Student → My Performance (chart, weak chapters, "are you improving", recommended revision, **practice test** button). Teacher → Student performance (class-wide weak chapters, assign revision) and Tests → **Retest**.

## Controls
* **Reset demo data** (yellow banner) restores the original data. Data lives in the browser's localStorage, so it survives refreshes but not "clear site data". Use a normal window; a private window starts fresh each time.
* Every screen shows the yellow **DEMO MODE** banner; simulated payments are labelled "simulated" and receipts start with `DEMO-`.

## What is simulated (be upfront with the customer)
Email verification and invitation emails (no email is sent), Razorpay checkout and webhook (replaced by a "SIMULATED" button), file storage (uploaded files exist only in your browser session; downloads of seeded files are generated sample PDFs), the database and its security rules (re-implemented in the browser for the demo). The real versions are the SQL migrations, Edge Functions and Razorpay integration, which are tested separately and will be connected after approval.

## Why it cannot reach production
1. `vite build --mode demo` **throws**; demo mode exists only on the dev server (`vite.config.ts`).
2. The demo client is swapped in by a Vite alias that is only registered in that mode; `isDemo` is the compile-time constant `false` in production, so demo branches are removed.
3. `scripts/build-site.mjs` runs `scripts/check-no-demo.mjs`, which **fails the build** if demo credentials, banner text or demo function names appear anywhere in `dist/`, and refuses to start if demo settings are in the environment.
4. Tests assert all three (`e2e/demo`, last test; the production e2e suite builds with the check).

## Public demo preview (GitHub Pages)
For customers who cannot reach your computer there is a **separate, labelled, static preview** of the demo portal in `preview/` (built by `node scripts/build-demo-preview.mjs`; fictional data, simulated payments, hash routing so refresh works on a static host). It is **not** the production application: the production build (`scripts/build-site.mjs`) still refuses demo code and fails if any reaches `dist/` (it also excludes `404.html`).

Link once GitHub Pages serves the `dev` branch (Repo → Settings → Pages → Source: *Deploy from a branch* → branch `dev`, folder `/ (root)`):
**https://sathishr1612.github.io/akshayaedu-new/preview/**
Website links such as `portal/login` on the Pages site are redirected to the preview by the root `404.html`. When `dev` is merged into `main`, the same link works from `main`. After the customer approves, delete `preview/` and `404.html`.

Tested (e2e/preview, served under `/akshayaedu-new/preview/` like Pages): the three one-click logins, refresh on a deep link, teacher restrictions, simulated enrolment, no horizontal scroll, logo loads, no failed requests; desktop Chrome, iPhone 13 WebKit, Pixel 5: 18/18.
Rebuild after changing the portal: `node scripts/build-demo-preview.mjs`, then commit `preview/`.
