# Architecture

## 1. Existing website analysis (verified against the repo)
* Repo `Sathishr1612/akshayaedu-new`, branch `main` (2 commits). The local working folder is **identical** to it (only CRLF/LF differs).
* 8 static pages sharing one header/footer, `style.css` (brand tokens: navy `#12324a`, gold `#e0a82e`, cream `#fbf7ec`; fonts Plus Jakarta Sans + Nunito Sans) and `script.js` (menu, reveal animations, carousel, lightbox, WhatsApp/mailto enquiry).
* Courses are **hard-coded HTML** (Board+NEET, Board+JEE, Grade 8 Foundation, Regular 9-12). The enquiry form only opens `mailto:` / WhatsApp; nothing is stored.
* The site describes grades **8-12 (PU-I/II)**; the brief says **6-12**. Classes 6-12 are seeded as data; admin can deactivate any.
* `assets/videos` is ≈300 MB (each file ≈20 MB). Cloudflare Pages allows 25 MiB per file; Hostinger needs enough disk quota. Consider moving videos to YouTube/R2 later.
* None of the existing files were modified.

## 2. Runtime architecture
```
Browser ──► Cloudflare Pages / Hostinger (static: website + /portal/ SPA)
   │
   └──► Supabase (anon key + user JWT)
          ├─ Auth (email+password, verification, reset)
          ├─ PostgreSQL: tables + Row Level Security + SECURITY DEFINER functions (the real API)
          ├─ Storage: private `course-materials`, public `course-thumbnails`
          └─ Edge Functions: invite-user (done); create/verify payment, webhook (Phase 7)
```
The browser never holds a privileged key. Anything that must be trusted (grading, price, enrollment activation, role assignment) is a database function or Edge Function.

## 3. Authentication & authorization
* **Roles**: one row per user in `user_roles` (`admin|teacher|staff|student`). Clients have no write privilege on it.
* **Signup**: any `auth.users` insert fires `handle_new_user()` → profile + role **student**. The role is never read from user-supplied metadata (tested). Web signup requires guardian consent or the signup is rejected.
* **Privileged accounts**: only the `invite-user` Edge Function (admin JWT verified via `is_admin()`) or `admin_set_user_role()` can create/promote them. The first admin: `bootstrap_first_admin(email)` run once from the SQL editor.
* **Permissions**: admin = all. Teacher = derived from `teacher_assignments` (a specific course, or a subject+class rule such as "Physics, Class 10"). Staff = explicit codes in `user_permissions` (none by default). Student = active, unexpired enrollments.
* **Deactivation**: `profiles.is_active=false` makes every helper (`auth_role()` …) return null, so all policies deny immediately, even with a still-valid JWT.
* **UI vs. security**: the React app hides links by role, but RLS decides. Tests confirm direct SQL access is denied.

## 4. Data model (35 tables; see migrations 1-2)
identity: `profiles, user_roles, permissions, user_permissions, student_profiles, teacher_profiles` ·
academic: `academic_years, academic_classes, subjects, courses, chapters, topics, batches, teacher_assignments` ·
commerce: `enrollments, payments, payment_events` ·
learning: `study_materials, class_schedules, attendance` ·
examination: `questions, question_options, question_answer_keys, tests, test_questions, test_assignments, test_attempts, test_answers, offline_marks, revision_assignments` ·
operations: `enquiries, announcements, notifications, audit_logs, settings`.

Key constraints: `unique(student_id, course_id)` (no duplicate enrollment) · one `captured` payment per enrollment · `unique(provider,event_id)` on gateway events (idempotent webhooks) · `unique(class_schedule_id, enrollment_id)` on attendance · exclusion constraints stop teacher/batch double-booking · money is integer paise · all times `timestamptz`, displayed in Asia/Kolkata.

Mapping to the brief's table list: `test_answer_keys` → `question_answer_keys` (the key belongs to the reusable question); `chapters`/`topics` were added (needed for chapter/topic analytics).

## 5. Enrollment & payment workflow
1. Student calls `request_enrollment(course, batch)` → **pending** (checks: guardian consent, published, enrollment window, batch, seats, duplicates, revoked).
2. Online: `create-payment` Edge Function (Phase 7) calls `prepare_online_payment()` (price **from the database**) → creates Razorpay order → `attach_gateway_order()`.
3. Checkout → `verify-payment` / `payment-webhook` verify signatures, then call `capture_payment()` which, in one transaction, checks amount+currency, stores the event once, marks the payment captured, issues a receipt number, **activates** the enrollment and notifies the student. Replays are no-ops.
4. Offline: authorised staff/admin call `approve_offline_payment()` (amount must equal the fee unless admin), which records the payment and activates access.
5. Access to materials/schedules/tests is checked by RLS on every request via `is_enrolled()` (status active **and** not expired). `set_enrollment_status()` revokes immediately.

## 6. Examination & performance module (rule-based, no AI)
* Teachers build a reusable bank (`questions` + `question_options` + `question_answer_keys`), compose tests (marks per question, negative marking as a fraction, duration, attempts, window, results visibility), publish (validated: every question has a key; passing ≤ total).
* Students never read bank/answer tables. They use RPCs: `start_attempt` (server fixes `expires_at`), `get_attempt_paper` (no answers), `save_answer` (rejected after expiry), `submit_attempt` (server-side grading), `get_attempt_result` (only after publication), `my_attempts` (scores hidden until published).
* Performance: `get_performance` = accuracy per subject/chapter/topic from submitted attempts, banded by `settings.performance_thresholds`, `insufficient_data` below `min_questions_for_classification`. `get_improvement` only compares attempts with the same `comparison_key`, total marks and negative-marking rule, and ≥2 attempts. `get_my_recommendations` lists published materials for weak topics; `generate_practice_test`, `create_retest`, `assign_revision` close the loop.

## 7. Hosting
Frontend: Cloudflare Pages (or Hostinger) serves `dist/`. Backend: Supabase Cloud. `scripts/build-site.mjs` emits `_redirects` (explicit portal routes → `/portal/index.html`), `_headers` (CSP etc.) and `.htaccess` (Hostinger).

## 8. Future expansion
Nothing here blocks: parent dashboard (new role + `guardian_links` table), recorded video (new bucket), multi-branch (`branch_id` columns), etc. None implemented.
