# Akshaya Education: Technical Documentation

_Audience: developers and internal technical reference. Written 2026-12-10 from the actual repository (branch `dev`, commit base `2157fb2` plus the documentation work). Every statement below was checked against source code, SQL migrations, test output or official vendor pages. Where something could not be verified it says so._

**Status legend used throughout**

| Mark | Meaning |
|---|---|
| ✅ SQL-tested | Implemented in the database and exercised by the 70 SQL tests on a real PostgreSQL engine (PGlite). |
| 🟦 UI implemented | Screen/code exists and was exercised in a browser against a **mocked or simulated** backend only. Never run against a real Supabase project. |
| 🟨 Demo only | Exists only in the local demo / public preview simulator. Absent from production code. |
| 🔌 Needs Supabase | Cannot work without a real Supabase project (auth, storage, email, Edge Functions). Not yet verified live. |
| ⛔ Not implemented | No working code. |

> **Headline:** the database layer is built and well tested. The two portals are built and browser-tested against a mock. **Nothing has been run against a real Supabase project, and no Razorpay gateway code exists.** The customer demo runs entirely on a simulator.

---

## 1. Repository map

```
*.html, style.css, script.js, assets/   Existing public website (preserved; +Login button, +2 scripts, +footer links)
assets/js/live.js, portal-config.js     Progressive enhancement: live courses + enquiry → Supabase RPC (static fallback if unconfigured)
portal/                                 React 18 + Vite + TypeScript + Tailwind app (base path /portal/)
  src/pages/{auth,management,student}   Screens             src/features/…  auth, materials upload, exam rules
  src/demo/                             DEMO ONLY simulator (never in production builds)
supabase/migrations/ (5 files, 2,078 SQL lines)   schema, RLS, functions, views, storage policies, seed
supabase/functions/invite-user/         The only Edge Function implemented
scripts/build-site.mjs                  Website + portal → dist/ (+ _redirects, _headers, .htaccess); runs check-no-demo.mjs
scripts/build-demo-preview.mjs          Separate public DEMO PREVIEW → preview/
scripts/docs/                           Doc tooling: schema extraction, diagrams, screenshots
tests/db/run.mjs                        70 database/RLS/business-logic tests (PGlite)
tests/live/verify-live.mjs              Live-Supabase verification script (written, NEVER RUN)
e2e/                                    Playwright: production (mocked API), demo, preview suites
preview/, 404.html                      Public demo preview artifact + GitHub-Pages-only redirect
```
Size: ≈2,900 dense lines of portal TypeScript/TSX (excluding demo), ≈870 lines demo simulator, 2,078 lines SQL.

---

## 2. Application review (based on the source code)

### 2.1 Fully implemented (code present **and** verified at the level stated)

| Feature | Evidence | Level |
|---|---|---|
| Schema: 35 tables, constraints, indexes, triggers | `supabase/migrations/*.sql` | ✅ SQL-tested |
| Row Level Security on all 35 tables, 80 policies (75 table + 5 storage), deny-by-default function grants | migration 3, 5 | ✅ SQL-tested (storage on a stub) |
| Role model: signup always = student; roles only via SQL/Edge Function; first admin bootstrap | `handle_new_user`, `admin_set_user_role`, `bootstrap_first_admin` | ✅ SQL-tested |
| Teacher scoping by assignment (course, or subject+class rule) | `teaches_course()` | ✅ SQL-tested |
| Enrolment rules: consent, window, batch, seats, duplicates, revoke | `request_enrollment`, `_create_enrollment`, `set_enrollment_status` | ✅ SQL-tested |
| Offline payment approval + activation | `approve_offline_payment` | ✅ SQL-tested |
| Online payment **database side**: price from DB, idempotent capture, amount/currency check, single activation | `prepare_online_payment`, `capture_payment`, `mark_payment_failed` | ✅ SQL-tested (never called by a real gateway) |
| Server-side exams: timing, autosave, grading, negative marking, hidden answers, result gating, attempt limits | `start_attempt` … `get_attempt_result` | ✅ SQL-tested |
| Rule-based performance: accuracy bands, minimum-data guard, comparable-only improvement, recommendations, practice tests, retests, revision | `get_performance`, `get_improvement`, … | ✅ SQL-tested |
| Enquiry intake with validation, honeypot, rate limit | `submit_enquiry` | ✅ SQL-tested |
| Notifications and audit triggers | triggers in migrations 3–4 | ✅ SQL-tested |
| Production build + SPA routing files + demo-leak guard | `scripts/build-site.mjs`, `check-no-demo.mjs` | verified by build runs |

### 2.2 Implemented as UI, verified only against a mock/simulator (🟦)

Management Portal: dashboard (live counts + 4 charts), classes & subjects, courses (create/edit/publish/unpublish/archive) + batches, faculty (invite, subject+class/course assignment, deactivate), students (search, filter, export, deactivate), enrolments (offline payment approval, cancel/revoke), study materials (validated upload with progress, chapters, publish, signed-URL open, delete), class schedule (IST, Meet link, conflict errors), attendance (mark/save/export), question bank, test builder (online MCQ + offline paper), results, offline-marks entry, retests, student performance (class-wide weak chapters, per-student, assign revision), announcements, 8 Excel reports, settings (performance thresholds), my students, payments list/export, enquiries (status, notes, export).
Student Portal: registration with guardian consent, login/reset, browse + filter + enrol request, my courses, course page (materials by chapter, classes, Join button window), materials, online classes, timetable, attendance %, payment history, timed tests (server clock, autosave, auto-submit), results review, performance charts, recommended revision, practice tests, announcements/notifications, profile.
Public website: Login button, live courses (`courses.html`), enquiry form → RPC (falls back to the original `mailto:` if backend not configured).

### 2.3 Partially implemented

| Feature | What exists | What is missing |
|---|---|---|
| Online payment | DB functions (✅) and an enrolment request that stays `pending` | **No Razorpay Edge Functions, no checkout code**, no receipts PDF (jsPDF not installed). In production the enrolment dialog says online checkout is not enabled; staff activate via "Record payment & approve". |
| Student management | list, search, filter, export, (de)activate | **No "Add student" form, no edit of class/guardian by staff UI**; `admin_create_enrollment` RPC exists but has **no screen** |
| Curriculum | chapters can be added on the Materials page | **No UI to create/edit topics** (topics exist only via SQL/seed); topic-level analytics and recommendations depend on topics. No chapter rename/delete UI. |
| Course thumbnails | `thumbnail_path` column, public bucket created | **No upload UI**; website cards show no images |
| Enrolment expiry | `valid_until` is enforced on every read (`is_enrolled`) | status is **not** flipped to `expired` automatically (no scheduled job; `_finalize_expired` for exams is lazy and "safe to cron" but no cron is configured) |
| Notifications | rows created by triggers; student sees them on Announcements page | management bell shows an **unread count only** (not clickable); no management notification list; no email/SMS/WhatsApp |
| Google Meet | link stored, validated (`meet.google.com`), shown only to enrolled students, Join button window | links are pasted by hand; **no Google API/meeting creation** |
| Settings | exam performance thresholds | institute profile, payment settings, audit-log viewer not built |
| Reports | 8 Excel exports (formula-injection-safe) | no on-screen tables with sort/date filters beyond the per-page filters; no attendance by date range UI |
| Staff role | full backend support (permissions, RLS, tests) | **hidden in UI and demo by design** (future optional) |
| Data retention | FKs use `ON DELETE RESTRICT`, deactivation instead of deletion | no archive/retention UI or purge policy implemented |

### 2.4 Works only in demo mode (🟨)

One-click Admin/Teacher/Student logins; fictional data (66 students, 7 faculty, 13 courses…); **"Request and pay (SIMULATED)"** and `demo_simulate_payment`; simulated invitation emails; fake PDFs for seeded materials; "Reset demo data"; yellow DEMO banner. None of this exists in a production build (see §8).

### 2.5 Requires real Supabase connectivity (🔌), none verified live

Sign-in/registration/email verification/password reset; every data screen; invite-user Edge Function; private storage uploads and signed URLs; storage policies on the real `storage.objects`; SMTP; the website's live courses and enquiry form. The script `tests/live/verify-live.mjs` is written to verify these but **has never been run** (no credentials were available).

### 2.6 Still pending (⛔)

Razorpay Edge Functions (create-payment, verify-payment, payment-webhook) and checkout; PDF receipts; admin "add/edit student" screens; topic management UI; thumbnail upload; scheduled jobs (enrolment expiry, exam finalisation); management notification centre; audit-log viewer; site asset optimisation (videos); Supabase-generated TypeScript types; real-device and accessibility audits; load testing; custom domain, Cloudflare deployment, SMTP, and all live-environment verification.

### 2.7 Non-functional buttons and unfinished pages (audit result)

* **Unfinished routes:** none. Every sidebar item maps to a page (checked against `routes/index.tsx` and `features/auth/navigation.ts`). `ModulePlaceholder.tsx` still exists but no navigation item uses it any more.
* **Decorative element:** the notification **bell** in the Management Portal header is a non-interactive indicator (count only).
* **Menu aliasing:** "Batches" opens the Courses page (batches are managed inside a course dialog); "My Courses" (teacher) opens the same page as admin Courses without edit actions.
* **Features advertised but not in the UI:** add/edit student, topic management, thumbnail upload, receipt download (see §2.3).
* **Cosmetic:** badge text such as "5 Student(S) Weak" (CSS `capitalize`) on the teacher performance page.
* **Production-only behaviours users will see until Razorpay exists:** the "Online payment checkout is not enabled yet" notice in the enrolment dialog.

---

## 3. Architecture

![System architecture](images/architecture.png)

### 3.1 Components

| Layer | Technology | Notes |
|---|---|---|
| Public website | HTML, CSS, JS (existing, unchanged design) | `live.js` adds live courses and enquiry storage; falls back to static content on failure |
| Portal | React 18, Vite 5, TypeScript, Tailwind 3, React Router 6, TanStack Query 5, React Hook Form + Zod, Recharts, ExcelJS (lazy) | One SPA at `/portal/`, two layouts (Management, Student) sharing one `AppShell` |
| Auth | Supabase Auth (email + password) | Session in browser; role read from `user_roles` |
| Database | PostgreSQL (Supabase) | RLS is the authority; UI hiding is convenience only |
| Storage | Supabase Storage: `course-materials` (private, 25 MB, PDF/DOCX/JPG/PNG), `course-thumbnails` (public, 2 MB) | Signed URLs, 60 s |
| Edge Functions | Deno | `invite-user` implemented; payment functions **planned** |
| Payments | Razorpay | DB side done; gateway integration **not built** |
| Hosting | Cloudflare Pages (static) | `dist/` from `scripts/build-site.mjs` |

### 3.2 Roles and portals

![Access model](images/access-model.png)

* **Admin** → Management Portal, full access.
* **Teacher** → Management Portal, restricted menu **and** restricted data (assigned courses/subjects only). Typing a forbidden URL redirects home (UI) and returns no rows (database).
* **Student** → Student Portal only; a student URL under `/management` redirects to `/student`.
* **Staff** (future, optional) → permission codes in `user_permissions`; backend ready, hidden in UI.

### 3.3 How data moves (frontend → database → frontend)

1. Browser loads the SPA; `AuthProvider` reads the Supabase session (JWT) and fetches `profiles`, `user_roles`, `user_permissions` for the current user.
2. Screens call `supabase.from(table).select(...)` or `supabase.rpc(fn, args)` with the **anon key + user JWT**. PostgREST runs the query as the `authenticated` role; PostgreSQL evaluates RLS using `auth.uid()`.
3. Reads return only permitted rows (e.g. a student sees only their enrolments). Writes either pass an RLS policy (teacher inserting a material in an assigned course) or go through a `SECURITY DEFINER` function that re-checks the caller (enrolment, payments, exams).
4. TanStack Query caches responses; mutations invalidate keys and re-fetch. Errors are mapped to safe messages (`lib/errors.ts`).
5. Files: upload goes browser → Storage REST with the user's token (progress via XHR); the path `<course_id>/<uuid>-<name>` is authorised by storage policies; downloads use a 60-second signed URL created under the same policies.

---

## 4. Functional workflows

Each item states how it works and what is verified.

| # | Workflow | How it works | Status |
|---|---|---|---|
| 1 | **Admin login** | `signInWithPassword` → `loadState` reads role → `Navigate` to `/management`. Deactivated/role-less accounts are signed out with a message. First admin created once via SQL `bootstrap_first_admin(email)` (refuses if an admin exists; not callable by clients). | 🔌 + ✅ bootstrap SQL-tested |
| 2 | **Teacher invitation** | Admin → Faculty → "Invite teacher" → `invite-user` Edge Function: verifies the caller's JWT via `is_admin()`, `inviteUserByEmail`, sets role `teacher`, creates `teacher_profiles`; on any failure the account is deactivated. Invitee sets their own password from the email link. | 🔌 function written, **not deployed/run**; role logic ✅ |
| 3 | **Subject & course assignment** | Faculty → Assignments adds a `teacher_assignments` row: either one course, or **subject + class** (e.g. Physics + Class 10 covers every such course). `teaches_course()` is used by every teacher policy. | ✅ SQL-tested; 🟦 UI |
| 4 | **Student registration** | `/register` collects name, class, guardian, consent; `signUp` with metadata; trigger `handle_new_user` makes every user a **student** (role never read from metadata); registration without consent is rejected. Email verification required (Supabase setting). | ✅ trigger; 🔌 emails |
| 5 | **Student login** | Same flow → `/student`. | 🔌 |
| 6 | **Course creation** | Admin → Courses form (Zod-validated; fee in rupees → integer paise). Status draft→published/unpublished/archived. Published courses appear on the website through `public_course_catalog`. DB check: offline courses need a venue to publish. | ✅ constraints; 🟦 UI |
| 7 | **Online/offline enrolment** | Student → Browse → batch → `request_enrollment` → `pending`. Needs guardian consent, open window, seats, valid batch, no duplicate/revoked. | ✅ SQL; 🟦 UI |
| 8 | **Course payment** | **Offline:** staff/admin "Record payment & approve" → `approve_offline_payment`. **Online:** planned flow in the diagram below; gateway code absent. | offline ✅/🟦; online ⛔ |
| 9 | **Payment verification** | Planned: Edge Function verifies checkout signature (`HMAC_SHA256(order_id|payment_id, key_secret)`) and webhook signature (`X-Razorpay-Signature`, HMAC-SHA256 of the raw body with the webhook secret), then calls `capture_payment`. | DB ✅; Edge ⛔ |
| 10 | **Enrolment activation** | Only `capture_payment` (service role) or `approve_offline_payment` (admin/permitted staff) activate; both run in one transaction, issue a receipt number, notify the student. `capture_payment` is idempotent (`unique(provider,event_id)`), rejects amount/currency mismatch, and a partial unique index allows one captured payment per enrolment. | ✅ SQL-tested |
| 11 | **Teacher material uploads** | Materials page: course → chapter → file (type/size validated: PDF, DOCX, JPG, PNG ≤ 25 MB) → XHR upload to private bucket → row inserted (rolled back/removed on failure) as `draft`; Publish makes it visible to enrolled students and notifies them. | storage RLS ✅ (stub); 🔌 real storage unverified |
| 12 | **PDF storage and access** | Private bucket; storage policies derive the course from the first path segment and call `can_manage_course` / `is_enrolled` (+ material must be `published`). Students get a 60 s signed URL; revoked/expired students lose access immediately. | ✅ on stub; 🔌 |
| 13 | **Google Meet scheduling** | Schedule page: IST datetime → UTC `timestamptz`; link must match `https://meet.google.com/…` (DB check); teacher/batch overlap rejected by exclusion constraints; Join button active from 15 min before start. | ✅ constraints; 🟦 UI |
| 14 | **Attendance** | Per class session and enrolment; `unique(class_schedule_id, enrollment_id)`; trigger checks the enrolment belongs to the session's course; present/late/absent; Excel export; student sees own % . | ✅ constraints; 🟦 UI |
| 15 | **Question bank** | `questions` + `question_options` + `question_answer_keys` (separate table, never readable by students). Teachers limited to subjects they teach. | ✅ RLS; 🟦 UI |
| 16 | **Online examinations** | See diagram below. Timer follows the **server** clock; autosave per answer; auto-submit at zero; attempt limit enforced in SQL. | ✅ SQL; 🟦 UI |
| 17 | **Automatic marks** | `_grade_attempt`: +marks for correct, `−negative_marking × marks` for wrong, 0 unanswered; totals stored on the attempt. | ✅ SQL-tested (e.g. 2+2−0.5=3.5) |
| 18 | **Offline exam marks** | Test with `delivery = offline`; teacher enters marks per student (`offline_marks`, unique per test/student, bounded by total). | ✅ RLS; 🟦 UI |
| 19 | **Student performance analysis** | `get_performance`: accuracy = correct/presented per subject → chapter → topic over submitted attempts; students only see tests whose results are visible. | ✅ SQL-tested |
| 20 | **Weak subject/chapter identification** | Band thresholds in `settings` (default weak < 40, average < 70) and `min_questions_for_classification` (default 5) → `insufficient_data` below the minimum. | ✅ SQL-tested |
| 21 | **Recommendations without AI** | `get_my_recommendations`: weak topic/chapter → **published** teacher materials linked to it (`topic_id`/`chapter_id`) + count of bank questions. Pure SQL joins. | ✅ SQL-tested |
| 22 | **Retests & improvement** | `create_retest` clones a test (same questions/marks, shared `comparison_key`); `get_improvement` compares only attempts with the same key, total marks and negative-marking rule, needs ≥ 2 attempts, and can report a **negative** change. | ✅ SQL-tested |
| 23 | **Excel exports** | ExcelJS (lazy-loaded); cells starting `= + - @ \t \r` are prefixed with `'` (unit-tested). Students, enquiries, payments, attendance, results + 8 reports. | ✅ unit; 🟦 UI |
| 24 | **Admission enquiries** | Website form → `submit_enquiry` (anon-callable RPC: validation, honeypot, 3/hour/phone, 100/hour global) → `enquiries`; staff/admin see them, change status, add notes, export. Without backend config the original `mailto:`/WhatsApp behaviour is untouched. | ✅ SQL; 🔌 website wiring |
| 25 | **Notifications** | DB triggers insert rows (material published, test published, announcement, enrolment active, payment confirmed, revision assigned). Students read them; read-state is the only client-writable column. | ✅ SQL; 🟦 UI (student list, bell count) |

### 4.1 Enrolment and payment

![Payment flow](images/payment-flow.png)

### 4.2 Exams and performance

![Exam flow](images/exam-flow.png)

---

## 5. Database documentation

Source: `supabase/migrations/20260101000001…05`. Counts below were extracted by `scripts/docs/schema-facts.mjs` (tables, foreign keys) and `grep` (policies).

**35 tables · 77 foreign keys · 80 RLS policies (75 table + 5 storage) · 60 SQL functions · 35 triggers · 18 enum types.** RLS is enabled on every table.

### 5.1 Tables and purpose

| Domain | Table | Purpose / key columns |
|---|---|---|
| Identity | `profiles` | PK `id` = `auth.users.id`; name, phone, `is_active` (deactivation flag) |
| | `user_roles` | PK/FK `user_id`; `role` ∈ admin, teacher, staff, student. **No client writes.** |
| | `permissions`, `user_permissions` | Permission-code catalogue; staff grants (composite PK) |
| | `student_profiles` | PK/FK `user_id`; `student_code` (STU-nnnnn), class, guardian, `guardian_consent_at` |
| | `teacher_profiles` | PK/FK `user_id`; `faculty_code` (FAC-nnnn), bio, `show_publicly` |
| Academic | `academic_years`, `academic_classes`, `subjects` | Reference data (classes 6–12 seeded, activatable) |
| | `courses` | PK `id`; FKs class, subject, year; mode online/offline; `fee_paise` (int); status; seats; venue |
| | `chapters`, `topics` | Syllabus tree under a course |
| | `batches` | Per-course batches/timings |
| | `teacher_assignments` | Teacher ↔ course **or** (subject+class); CHECK enforces one form |
| Commerce | `enrollments` | `unique(student_id, course_id)`; status pending/active/expired/cancelled/revoked; validity dates |
| | `payments` | Amount in paise, method, status, Razorpay ids (unique), receipt no.; partial unique: one `captured` per enrolment |
| | `payment_events` | Raw gateway events; `unique(provider,event_id)` = webhook idempotency |
| Learning | `study_materials` | course/chapter/topic, kind, **private** `storage_path` or https link, draft/published |
| | `class_schedules` | UTC `starts_at/ends_at`, Meet link/location, **exclusion constraints** (teacher, batch overlap) |
| | `attendance` | `unique(class_schedule_id, enrollment_id)` |
| Examination | `questions`, `question_options`, `question_answer_keys` | Reusable MCQ bank; keys separate and staff-only |
| | `tests`, `test_questions`, `test_assignments` | Test definition, ordered questions with marks, targeted audiences |
| | `test_attempts`, `test_answers` | Server-set `expires_at`; one in-progress attempt per student/test; graded server-side |
| | `offline_marks`, `revision_assignments` | Paper-test marks; teacher-assigned revision |
| Operations | `enquiries`, `announcements`, `notifications`, `audit_logs`, `settings` | Intake, messaging, append-only audit (no personal values), configuration |

### 5.2 Entity relationship diagrams (generated from the migrations)

![ERD overview](images/erd-overview.png)

![Core relationships](images/erd-core.png)

<details><summary>Mermaid ERD (all 77 foreign keys, renders on GitHub)</summary>

```mermaid
erDiagram
    profiles ||--o{ user_roles : "user_id"
    profiles ||--o{ user_roles : "granted_by"
    profiles ||--o{ user_permissions : "user_id"
    permissions ||--o{ user_permissions : "permission_code"
    profiles ||--o{ user_permissions : "granted_by"
    profiles ||--o{ student_profiles : "user_id"
    academic_classes ||--o{ student_profiles : "class_id"
    academic_years ||--o{ student_profiles : "academic_year_id"
    profiles ||--o{ teacher_profiles : "user_id"
    academic_classes ||--o{ courses : "class_id"
    subjects ||--o{ courses : "subject_id"
    academic_years ||--o{ courses : "academic_year_id"
    profiles ||--o{ courses : "created_by"
    courses ||--o{ chapters : "course_id"
    chapters ||--o{ topics : "chapter_id"
    courses ||--o{ batches : "course_id"
    teacher_profiles ||--o{ teacher_assignments : "teacher_id"
    courses ||--o{ teacher_assignments : "course_id"
    subjects ||--o{ teacher_assignments : "subject_id"
    academic_classes ||--o{ teacher_assignments : "class_id"
    student_profiles ||--o{ enrollments : "student_id"
    courses ||--o{ enrollments : "course_id"
    batches ||--o{ enrollments : "batch_id"
    profiles ||--o{ enrollments : "approved_by"
    student_profiles ||--o{ payments : "student_id"
    courses ||--o{ payments : "course_id"
    enrollments ||--o{ payments : "enrollment_id"
    profiles ||--o{ payments : "recorded_by"
    payments ||--o{ payment_events : "payment_id"
    courses ||--o{ study_materials : "course_id"
    chapters ||--o{ study_materials : "chapter_id"
    topics ||--o{ study_materials : "topic_id"
    profiles ||--o{ study_materials : "uploaded_by"
    courses ||--o{ class_schedules : "course_id"
    batches ||--o{ class_schedules : "batch_id"
    teacher_profiles ||--o{ class_schedules : "teacher_id"
    chapters ||--o{ class_schedules : "chapter_id"
    profiles ||--o{ class_schedules : "created_by"
    class_schedules ||--o{ attendance : "class_schedule_id"
    enrollments ||--o{ attendance : "enrollment_id"
    profiles ||--o{ attendance : "marked_by"
    subjects ||--o{ questions : "subject_id"
    chapters ||--o{ questions : "chapter_id"
    topics ||--o{ questions : "topic_id"
    profiles ||--o{ questions : "created_by"
    questions ||--o{ question_options : "question_id"
    questions ||--o{ question_answer_keys : "question_id"
    question_options ||--o{ question_answer_keys : "correct_option_id"
    courses ||--o{ tests : "course_id"
    batches ||--o{ tests : "batch_id"
    chapters ||--o{ tests : "chapter_id"
    topics ||--o{ tests : "topic_id"
    tests ||--o{ tests : "parent_test_id"
    profiles ||--o{ tests : "created_by"
    tests ||--o{ test_questions : "test_id"
    questions ||--o{ test_questions : "question_id"
    tests ||--o{ test_assignments : "test_id"
    student_profiles ||--o{ test_assignments : "student_id"
    profiles ||--o{ test_assignments : "assigned_by"
    tests ||--o{ test_attempts : "test_id"
    student_profiles ||--o{ test_attempts : "student_id"
    test_attempts ||--o{ test_answers : "attempt_id"
    questions ||--o{ test_answers : "question_id"
    question_options ||--o{ test_answers : "selected_option_id"
    tests ||--o{ offline_marks : "test_id"
    student_profiles ||--o{ offline_marks : "student_id"
    profiles ||--o{ offline_marks : "entered_by"
    student_profiles ||--o{ revision_assignments : "student_id"
    study_materials ||--o{ revision_assignments : "material_id"
    topics ||--o{ revision_assignments : "topic_id"
    profiles ||--o{ revision_assignments : "assigned_by"
    profiles ||--o{ enquiries : "assigned_to"
    courses ||--o{ announcements : "course_id"
    batches ||--o{ announcements : "batch_id"
    profiles ||--o{ announcements : "created_by"
    profiles ||--o{ notifications : "user_id"
    profiles ||--o{ settings : "updated_by"
```
</details>

### 5.3 Authentication and role mapping

`auth.users` (Supabase) → trigger `handle_new_user` → `profiles` (same id) + `user_roles` (`student`) + `student_profiles` (only if `signup_source = 'web'` **and** `guardian_consent = 'true'`; otherwise signup is rejected). Role escalation paths: `admin_set_user_role` (admin only, cannot demote self or the last admin) and the `invite-user` Edge Function (service role). Clients have no INSERT/UPDATE/DELETE privilege on `user_roles`.

### 5.4 Permissions

* **Teacher:** `teaches_course(course)` = a `teacher_assignments` row for the course, or a rule row matching the course's subject **and** class. Teacher A cannot see or edit teacher B's courses, materials, tests, attendance, questions (subject-scoped) or students (`teacher_sees_student`). No access to payments, settings, audit log, enquiries.
* **Student:** `is_enrolled(course)` = enrolment `active` and not past `valid_until`. Published materials/schedules/tests of enrolled courses only; own profile, payments, notifications.
* **Staff:** only explicit `user_permissions` codes (`students.read`, `enquiries.manage`, `payments.record`, …); default none.
* **Deactivated users:** every helper joins `profiles.is_active`, so all data access stops immediately even while the JWT remains valid (a user can still read their own profile row so the app can say why).

### 5.5 Row Level Security and privileges (defence in depth)

1. RLS on all 35 tables. 2. Table privileges revoked for `payments`, `payment_events`, `enrollments`, `user_roles`, `audit_logs`, `test_attempts`, `test_answers`, `question_answer_keys` (writes only via SECURITY DEFINER functions or per-table policies). 3. `profiles`: only `full_name, phone, avatar_path` updatable by clients. 4. All functions: `EXECUTE` revoked from `public, anon, authenticated`, then granted per function; service-only functions (`capture_payment`, `prepare_online_payment`, `attach_gateway_order`, `mark_payment_failed`, `bootstrap_first_admin`) are granted to `service_role` only. 5. Public website reads **views** (`public_course_catalog`, `_batches`, `_syllabus`, `_faculty`) exposing only safe columns of published courses.

### 5.6 Storage buckets

| Bucket | Public | Limits | Policies |
|---|---|---|---|
| `course-materials` | **No** | 25 MB; PDF, DOCX, JPEG, PNG | read: admin / teacher of the course / enrolled student **and** material `published`; insert/update/delete: `can_manage_course` of the first path segment |
| `course-thumbnails` | Yes | 2 MB images | write: admin only |

Path convention `<course_id>/<uuid>-<sanitised-name>`; a CHECK on `study_materials` forces `storage_path` to start with the course id. Verified on a **stub** of `storage.objects` only.

### 5.7 Exam answer protection

Students have no SELECT on `questions`, `question_options`, `question_answer_keys`, `test_questions`, `test_attempts`, `test_answers`. They use RPCs: `get_attempt_paper` returns text/options with **no** correctness data (asserted by a test); `my_attempts` returns scores as NULL until results are visible; `get_attempt_result` raises until published. `expires_at` is set by the server; late `save_answer` calls are rejected and the attempt is auto-graded. Questions are locked once any attempt exists.

### 5.8 Payment transaction verification (database side)

`prepare_online_payment` reads the fee from `courses` (never the browser) and reuses an open order; `capture_payment` locks the payment row, stores the event once, compares amount and currency, then captures + activates + issues receipt in one transaction. Replayed webhooks return `duplicate`. **The component that must call it after verifying Razorpay's signature does not exist yet.**

### 5.9 Backup and restoration

* Supabase **Free has no automatic backups and no PITR** (official pricing page, 2026-12-10); **Pro keeps daily backups for 7 days**; PITR is a paid add-on.
* Therefore run your own: `supabase db dump --linked -f backup-YYYY-MM-DD.sql` (schema+data) before every migration and weekly; store off-platform.
* Restore: create a scratch project, `psql "$NEW_DB_URL" -f backup.sql`, verify, then (if needed) re-point the app. Test quarterly.
* Storage objects are **not** in a SQL dump: copy the `course-materials` bucket separately (Storage API / S3-compatible endpoint, e.g. rclone).
* Migrations are forward-only; there are no down-migrations. Recover from a bad migration with a corrective migration or a restore.

### 5.10 Deletion, retention, deactivation

* Foreign keys from academic/financial history use `ON DELETE RESTRICT`; profiles cannot be deleted while enrolments/payments/attempts exist. The intended practice is **deactivation** (`profiles.is_active = false`, `set_user_active`) and archiving (`archived_at`, course `archived`).
* `audit_logs` is append-only for clients and stores column names/status only, never personal values (tested).
* **Not implemented:** a retention schedule, data-subject export/erasure tooling, or a purge job. For a school handling minors' data these should be defined with the institution before launch.

---

## 6. Hosting and deployment guide

> None of the following has been executed against live accounts. Commands are derived from the existing project files.

### 6.1 Accounts and order of work

1. GitHub (exists: `Sathishr1612/akshayaedu-new`; `dev` integration, `main` production).
2. Supabase **development** project first, then production. 3. SMTP provider. 4. Cloudflare account + domain. 5. Razorpay (test, then live after verification).

### 6.2 Supabase

```bash
npm i -g supabase            # or use npx supabase
supabase login
supabase link --project-ref <DEV_PROJECT_REF>     # confirm the ref before pushing
supabase db push                                  # applies supabase/migrations/*.sql in order
supabase functions deploy invite-user
supabase secrets set APP_URL=https://<your-domain>
```
Dashboard settings: Auth → Email provider on, **Confirm email ON**, minimum password length 10; Auth → URL configuration: Site URL `https://<domain>/portal/`, redirect URLs `…/portal/login` and `…/portal/reset-password`; Auth → SMTP: custom SMTP (credentials only in the dashboard).
**First administrator:** Authentication → Users → add user (confirm email); SQL editor: `select public.bootstrap_first_admin('owner@yourdomain.in');` (works once; refuses if any admin exists).
Verify: put the URL/anon/service keys in `tests/live/.env.local` (git-ignored) and run `node tests/live/verify-live.mjs` (guards: `TARGET_ENV=development`, `CONFIRM_PROJECT_REF` must match).

### 6.3 Cloudflare Pages

| Setting | Value |
|---|---|
| Repository / branch | `Sathishr1612/akshayaedu-new`, production branch `main` (preview deployments for `dev`) |
| Build command | `cd portal && npm ci && cd .. && node scripts/build-site.mjs` |
| Build output directory | `dist` |
| Root directory | `/` (repo root) |
| Node version | 22 (set `NODE_VERSION=22`) |
| Environment variables (build time) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (also written to `assets/js/portal-config.js`), `VITE_APP_URL`, `VITE_WHATSAPP_NUMBER`, `VITE_RAZORPAY_KEY_ID` |

`build-site.mjs` builds the portal, copies the 8 HTML pages + `style.css`/`script.js`/`assets`, copies the portal to `dist/portal/`, writes `_redirects`, `_headers`, `.htaccess`, then runs `check-no-demo.mjs` (fails if demo code is present) and refuses to start if demo variables are set. `404.html` is deliberately **not** copied.

**SPA routing and existing HTML routing.** `dist/_redirects` lists explicit routes only (`/portal/login`, `/portal/register`, `/portal/forgot-password`, `/portal/reset-password`, `/portal`, `/portal/management[/*]`, `/portal/student[/*]` → `/portal/index.html 200`). There is **no** `/*` rule because Cloudflare's docs state that "redirects are always followed, regardless of whether or not an asset matches the incoming request" (checked 2026-12-10), so a catch-all would shadow real files such as `/courses.html` or `/portal/assets/*.js`. The existing `.html` pages are served as plain static files. Free limits: 2,000 static + 100 dynamic redirect rules; 100 header rules.

**Custom domain + SSL:** Pages project → Custom domains → add `www.<domain>` (and apex via Cloudflare DNS); SSL is automatic; keep "Always use HTTPS" on. `_headers` already sets CSP (restricting to self, Supabase, Razorpay, Google Fonts), `X-Frame-Options: DENY` for `/portal/*`, `nosniff`, referrer policy, and immutable caching for `/portal/assets/*`. **The CSP has not been tested on a real host**; test Razorpay checkout and Supabase calls once configured.

### 6.4 Razorpay (not yet integrated)

* **Test mode:** generate test keys in the dashboard; test payments use a mock bank page with Success/Failure; example test UPI IDs `success@razorpay` / `failure@razorpay`; webhooks have separate test URLs (Razorpay docs, 2026-12-10).
* **Edge Functions to write:** `create-payment` (call `prepare_online_payment`, `POST https://api.razorpay.com/v1/orders` with amount in paise, `attach_gateway_order`), `verify-payment` (`generated_signature = HMAC_SHA256(order_id + "|" + razorpay_payment_id, key_secret)`; use **your** stored order id), `payment-webhook` (verify `X-Razorpay-Signature` = HMAC-SHA256 of the **raw** body with the webhook secret; use `x-razorpay-event-id` for idempotency; return 2xx within 5 s — non-2xx triggers retries for 24 h, after which the webhook is disabled). All end in `capture_payment` / `mark_payment_failed`.
* **Secrets:** `supabase secrets set RAZORPAY_KEY_ID=… RAZORPAY_KEY_SECRET=… RAZORPAY_WEBHOOK_SECRET=…` (never in the repo/frontend). Webhook URL: `https://<project-ref>.supabase.co/functions/v1/payment-webhook`, events `payment.captured`, `payment.failed`; set `verify_jwt = false` for that function only (Razorpay cannot send a JWT) and rely on the signature.
* **Go-live:** switch to live keys (Razorpay warns that going live without replacing keys means no payment is captured), complete Razorpay's account verification (**requirements not confirmed from the pages we could read; confirm with Razorpay**), re-create the webhook in Live mode.
* **Fees (Razorpay pricing page, "Last updated: December 2026"):** 2% platform fee per successful domestic transaction (+18% GST on that fee), no setup/AMC/refund fee, T+2 settlement. Confirm with Razorpay before quoting to the customer.

### 6.5 Branches and release

```bash
git checkout dev && git pull
npm run test:db && npm run test:portal && npm run test:e2e   # all must pass
# open a Pull Request dev → main on GitHub, merge when approved
```
Cloudflare builds `main` automatically. Smoke test: `/`, `/courses.html`, `/portal/login`, refresh on `/portal/management`.

### 6.6 Rollback

* **Code/site:** Cloudflare Pages → Deployments → choose a previous successful deployment → **Rollback** (Cloudflare keeps the 100 most recent deployments for 30 days).
* **Database:** migrations are forward-only. Take `supabase db dump` before each release; to roll back, ship a corrective migration or restore the dump into a scratch project and compare.
* **Edge Functions:** redeploy the previous git revision with `supabase functions deploy <name>`.
* **Secrets:** keep an off-repo record of which secrets exist (not their values) and where they live (password manager).

---

## 7. Free-tier analysis for ≈250 students

Figures below come from the vendors' official pages fetched on **2026-12-10** (Supabase pricing + billing docs; Cloudflare Pages limits + Functions pricing pages; Razorpay pricing page). Quotas change; re-check before committing. Capacity numbers are **estimates from stated assumptions**, not measurements.

| Resource | Free-plan limit (official) | Our expected use (assumption) | Verdict |
|---|---|---|---|
| Supabase projects | 2 active free projects | dev + prod | OK (counts across your orgs) |
| Database size | 500 MB per project | text-only rows. 250 students × 40 tests × 20 answers ≈ 200 k rows ≈ tens of MB; whole year well under 100 MB | **Fits** |
| File storage | 1 GB total; max upload 50 MB (ours: 25 MB) | 7 teachers × ~40 PDFs × ~1–3 MB ≈ 0.3–0.8 GB | **Tight**; compress PDFs; plan for Pro if materials grow |
| Egress (downloads) | 5 GB/month | 250 students × 20 downloads × 1–2 MB ≈ 5–10 GB/month | **Likely exceeded** during exam periods → Pro (250 GB) |
| Auth MAU | 50,000 | ≈ 320 users | Fits |
| Edge Function calls | 500,000/month (CPU/wall-time and size limits **not found** on the pages read) | invites + (future) payment calls: hundreds | Fits |
| Auth emails | Custom SMTP allowed on Free; built-in sender's rate limit **not found** on the pages read | verification + resets + invites for 250 users | **Use your own SMTP**; verify the provider's own limits |
| **Inactivity pausing** | **Free projects are paused after 1 week of inactivity** | school holidays > 7 days with no traffic | **Real risk**: app unavailable until unpaused; Pro projects "aren't paused" |
| **Backups** | **Not included on Free** (no daily backups, no PITR) | student, fee and academic records | **Must self-backup**; Pro gives daily backups kept 7 days |
| Logs | 1 day retention on Free | audit/debug needs | Limited |
| Cloudflare Pages | Free: 500 builds/month, 20,000 files/site, **25 MiB per file**, 100 custom domains; static asset requests "free and unlimited" (Functions pricing page; no bandwidth quota found on the limits page) | site ≈ 167 asset files | Fits |
| Site videos | 17 files, **294 MiB total, largest 19.7 MiB** — each is under the 25 MiB cap | | Fits **now**, but heavy for the repo and mobile users → compress or host on YouTube/R2 |
| Razorpay | no setup/AMC fee; 2% + GST per successful domestic transaction; T+2 | per-fee cost passes to the institute | Business cost, not hosting |

**Conclusion.** The application *can* start on free tiers for 250 students if you accept: (a) self-managed backups, (b) your own SMTP, (c) a risk of Supabase pausing the project after a quiet week, and (d) possible egress/storage overruns. **A paid Supabase Pro plan (from $25/month per the pricing page) is advisable before real fee and student data go live**, because Free has no backups and can pause. Do not promise the customer unlimited or lifetime free hosting.

**Conditions that require a paid upgrade:** needing automatic backups/PITR; projects idle > 1 week; storage > 1 GB or egress > 5 GB/month; more than 2 active projects; longer log retention; custom domain on Supabase is a separate add-on (not reviewed).

---

### 7.1 Running with no monthly cost (zero-monthly-cost plan)

The institute can run without a monthly hosting or database fee **only while usage stays inside the free plans**. This is not a lifetime promise: vendors set and can change limits.

| Service | Plan | Monthly cost | Notes |
|---|---|---|---|
| Cloudflare Pages | Free | ₹0 | website + portal; custom domain; SSL is automatic (confirm in the dashboard) |
| Supabase | Free | ₹0 | database, auth, storage, functions; limits in the table above |
| GitHub | Free | ₹0 | code and deploy trigger |
| Auth emails | the institute's existing mail provider as SMTP | ₹0 extra | check that provider's sending limit |
| Domain | existing `akshayaedu.com` (shown on the current website; **confirm ownership**) or a new one | yearly only | the only purchase |
| Razorpay | no setup fee (pricing page, Dec 2026) | per payment | 2% + GST per successful domestic payment, paid by the institute |

**Safeguards to build before go-live (not built yet):**
1. *Keep-alive:* a scheduled request every few days so the free project is not paused after 1 week of inactivity. Whether Supabase counts such a request as activity is **unverified**; test it.
2. *Weekly backup:* `supabase db dump --linked` plus a copy of the `course-materials` bucket saved to the owner's drive, with written, rehearsed restore steps (Free has no automatic backups).
3. *Size control:* uploads ≤ 25 MB (already enforced), compress PDFs; check the Supabase usage page monthly.

**Move to a paid plan if:** files exceed 1 GB or downloads exceed 5 GB/month; automatic backups are required; a pause during holidays is unacceptable; or more than 2 active projects are needed (Supabase Pro from $25/month per the official pricing page).

**Domain/email caution:** when moving DNS to Cloudflare, keep the existing MX (email) records or `contact@akshayaedu.com` will stop receiving mail.

**Setup order:** open all accounts in the institute's name → Supabase project (Mumbai), `supabase db push`, deploy `invite-user`, bootstrap first admin → Cloudflare Pages (repo `main`, build command and output `dist` from §6.3, env vars) → custom domain → SMTP in Supabase Auth → Razorpay test mode, then live.

---

## 8. Demo and production separation

### 8.1 How the demo works
`npm run demo` starts Vite with `--mode demo` on port 5180 (dev server only). `vite.config.ts` aliases `@/lib/supabase` to `src/demo/client.ts`, a simulator that implements the subset of the Supabase API the app uses (query builder with embedded selects and filters, auth, storage, functions, RPCs) plus a re-implementation of the RLS read/write rules and the SQL functions. Fictional data (66 students, 7 faculty, 13 courses, ~100 payments, 40 MCQs, 4 online + 1 offline test, attempts, enquiries) is generated by a seeded generator and persisted in the browser's `localStorage`; the yellow banner offers "Reset demo data". A dev-only middleware serves the website from the repo root on the same origin so the courses page and enquiry form talk to the same data.

**Accounts (demo only, work nowhere else):** `admin@example.com` / `AdminDemo123!`, `teacher@example.com` / `TeacherDemo123!`, `student@example.com` / `StudentDemo123!` (one-click buttons on the login page; no Staff option).

**Run locally:**
```
npm run demo:install      # once
npm run demo              # or start-demo.cmd
```
Website http://localhost:5180/ · Login http://localhost:5180/portal/login · Management http://localhost:5180/portal/management · Student http://localhost:5180/portal/student

### 8.2 Public demo preview (GitHub Pages)
`node scripts/build-demo-preview.mjs` builds a **separate** hash-routed static copy into `preview/` (requires `PUBLIC_DEMO_PREVIEW=yes-labelled-preview`; refuses to include `service_role`/Razorpay-secret strings). It becomes https://sathishr1612.github.io/akshayaedu-new/preview/ once Pages serves the `dev` branch. Delete `preview/` and `404.html` after customer approval.

![Demo vs production](images/demo-vs-production.png)

### 8.3 Verification that production cannot enable demo auth or simulated payments
* `vite build --mode demo` throws "Demo mode can only run on the local dev server" (tested by the demo suite).
* `isDemo` is `(DEV && MODE==='demo') || MODE==='preview'`; Vite replaces `DEV`/`MODE` at build time, so in `production` it is the constant `false`. The alias to the simulator is not registered in production.
* `scripts/check-no-demo.mjs` scans every `dist/` file for demo credentials (`AdminDemo123`…), `DEMO MODE`, `__demoReset/__demoUpload/__demoAccounts`, `demo_simulate_payment`, `demo-api`, `publicBridge`; **the build fails on any hit**. Last run: *dist is clean*.
* `demo_simulate_payment` exists only in `src/demo/rpc.ts`; there is no such function in any SQL migration, and the real `approve_offline_payment` still requires admin/`payments.record`.
* Limit of this proof: it shows the **built files** are clean and the build refuses demo; it does not replace a review of the final deployed bundle.

---

## 9. Testing and readiness

### 9.1 Actual results (run 2026-12-10 on this machine)

| Suite | Command | Result | What it proves | What it does **not** prove |
|---|---|---|---|---|
| Database / RLS / business logic | `cd tests && npm run test:db` | **70 passed, 0 failed (70 total)** | Migrations apply; RLS, role forging, teacher/student isolation, enrolment, payment capture, exam privacy and grading, performance rules, storage rules (on a stub), audit, deactivation — as 9 different users on a real PostgreSQL engine (PGlite) | Behaviour on Supabase itself (Auth, PostgREST, real Storage) |
| Type check | `cd portal && npm run typecheck` | **clean (exit 0)** | Compile-time correctness | — |
| Portal unit tests | `cd portal && npm test` | **15 / 15 passed (6 test files)** | Role navigation, password rules, Excel injection safety, upload validation, exam clock/improvement text, demo-seed integrity | Rendering |
| Browser (production build, **mocked API**) | `cd e2e && npx playwright test` | **119 passed, 1 failed in the full run: an intermittent iPhone-WebKit timing failure in exam.spec (passed 20/20 on two isolated reruns; its assertion timeout was then raised)** | Layout at 8 widths, role menus, URL bounce, enrol dialog, exam flow, public pages, SPA refresh via `_redirects` — on desktop Chrome, iPad (Chromium), Pixel 5 (Chromium), iPhone 13 (WebKit) | Real backend; real devices |
| Browser (demo mode) | `cd e2e && npm run test:demo` | **40 passed, 0 failed (rerun after fixing the suite’s server start-up directory)** | Whole customer workflows on the simulator incl. teacher restriction, upload→publish→student sees, exam create→take→publish results→review, performance/practice, 3 one-click logins; desktop Chrome + Pixel 5 | That the simulator matches Supabase |
| Browser (public preview, under `/akshayaedu-new/preview/`) | `cd e2e && npx playwright test -c playwright.preview.config.ts` | **18 passed, 0 failed** | Static hash-routed build works on a sub-path host; logos load; no failed requests | The real GitHub Pages deployment (not yet live) |
| Production build + demo guard | `node scripts/build-site.mjs` | **passes; check-no-demo: dist is clean** | No demo code/credentials in `dist/` | — |

### 9.2 Responsiveness
Automated checks assert **no horizontal scroll** on the 8 public pages at 320/360/375/390/414/768/1024/1440 px, and on every portal page (admin and student) at desktop and Pixel 5 sizes; the demo suite additionally checks the exam, performance and login screens on a phone profile. Screenshots in §10 are real captures. Android/iOS are **emulated device profiles**, not physical phones. No formal accessibility audit has been done (basic measures only: 44 px targets, labels, `aria-label`s, native `<dialog>`).

### 9.3 Authorisation tests
Database (real engine): signup cannot forge a role; students cannot write `user_roles`, change class/consent, or read others' data; teacher A/B isolation across courses, materials, questions, tests, attendance, storage; staff limited to granted codes; anon sees only published catalogue views; deactivated users lose access. Browser: teacher menu has no Payments/Settings/Faculty/Enquiries/Reports and forbidden URLs bounce; students cannot enter `/management`. These browser checks are UI-level; **the authority is the SQL tests**.

### 9.4 Real backend verification status
**Not verified.** No Supabase project was available. `tests/live/verify-live.mjs` is written (anon denial, consent, role forging, enquiry RPC, teacher upload/denial, signed URL for enrolled/unenrolled/revoked/anon, invite-user rejection) and **has never run**.

### 9.5 Payment verification status
Database capture logic is SQL-tested (wrong amount rejected, replay idempotent, single activation, failed→retry). **No gateway code exists**, so end-to-end payment verification is **not done** and cannot be claimed.

### 9.6 Remaining security issues and risks
1. No live verification of RLS/storage on Supabase (highest priority).
2. Payment Edge Functions missing; signature verification code unwritten.
3. CSP/headers untested on a real host; `unsafe-inline` styles are allowed.
4. Free-plan risks: no backups, pausing, built-in email limits unverified.
5. Public GitHub repository contains the demo credentials (fictional, simulator-only) — acceptable, but the repo must never receive real secrets (`.env*` is git-ignored).
6. No retention/erasure process for minors' data; legal wording of the guardian-consent text is unreviewed.
7. No rate limiting on login beyond Supabase defaults; CAPTCHA/Turnstile for signup/enquiry is not integrated.
8. Enrolment `expired` status not auto-set; exam auto-finalisation is lazy (no cron).
9. Dependency audit (`npm audit`) has not been run or reviewed.

### 9.7 Production readiness checklist

| Item | Status |
|---|---|
| Schema, RLS, functions, tests | ✅ done |
| Create Supabase dev project, apply migrations, deploy `invite-user` | ⛔ not done |
| Run `verify-live.mjs` and fix findings | ⛔ not done |
| SMTP configured, email templates, redirect URLs | ⛔ not done |
| First admin bootstrapped | ⛔ not done |
| Razorpay functions + test-mode end-to-end | ⛔ not built |
| Admin add/edit student, topic management UI | ⛔ not built |
| Cloudflare project, env vars, custom domain, SSL | ⛔ not done |
| Backups scheduled + restore rehearsal | ⛔ not done |
| Video/image optimisation | ⛔ not done |
| Privacy/consent review with the institution | ⛔ not done |
| Pro plan decision (backups, no pausing) | open |
| Remove demo artifacts (`preview/`, `404.html`) after approval | open |

---

## 10. Screenshots (captured with Playwright from the demo/preview build; fictional data)

| Desktop | Mobile |
|---|---|
| ![](images/screens/website-desktop.png) | ![](images/screens/website-mobile.png) |
| ![](images/screens/admin-dashboard-desktop.png) | ![](images/screens/admin-dashboard-mobile.png) |
| ![](images/screens/teacher-tests-desktop.png) | ![](images/screens/student-dashboard-mobile.png) |
| ![](images/screens/student-performance-desktop.png) | ![](images/screens/student-test-mobile.png) |

---

## 11. Appendices

### A. SQL functions (60)
Helpers/RLS: `auth_role, is_admin, is_management, has_perm, teaches_course, can_manage_course, teaches_subject, is_enrolled, my_batch, teacher_sees_student, results_visible, student_can_access_test, try_uuid`.
Accounts: `handle_new_user, set_user_active, admin_set_user_role, bootstrap_first_admin, accept_guardian_consent, student_profiles_guard`.
Enrolment/payments: `request_enrollment, admin_create_enrollment, set_enrollment_status, approve_offline_payment, prepare_online_payment, attach_gateway_order, capture_payment, mark_payment_failed, _create_enrollment, _activate_enrollment, _next_receipt_no, _today_ist`.
Exams/performance: `start_attempt, get_attempt_paper, save_answer, submit_attempt, get_attempt_result, my_attempts, get_performance, get_improvement, get_my_recommendations, generate_practice_test, create_retest, assign_revision, _grade_attempt, _finalize_expired, _perf`.
Public: `submit_enquiry`. Triggers/utility: `set_updated_at, assign_student_code, assign_faculty_code, courses_publish_stamp, attendance_check_course, audit_changes, tests_recompute_total, test_questions_lock, tests_publish_guard, tests_notify_published, materials_notify_published, announcements_notify, _notify`.

### B. Vendor sources (fetched 2026-12-10)
Supabase: https://supabase.com/pricing · https://supabase.com/docs/guides/platform/billing-on-supabase. Cloudflare: https://developers.cloudflare.com/pages/platform/limits/ · https://developers.cloudflare.com/pages/functions/pricing/ · https://developers.cloudflare.com/pages/configuration/redirects/. Razorpay: https://razorpay.com/pricing/ · https://razorpay.com/docs/webhooks/ · https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/. Figures not found on those pages (Supabase Edge Function CPU/wall limits and built-in email rate limit, free-project restore steps; Cloudflare Pages bandwidth quota; Razorpay activation requirements) are marked as unverified above.

### C. Regenerating this documentation's artefacts
```
node scripts/docs/schema-facts.mjs > scripts/docs/facts.json
node scripts/docs/make-diagrams.mjs          # docs/images/*.png|svg (ERD from the migrations)
node scripts/docs/capture-screens.mjs        # docs/images/screens/*.png (needs the preview served on :4201 and the site on :4203)
node scripts/docs/build-pptx.mjs             # presentations/Akshaya_Education_Technical_Documentation.pptx
```
