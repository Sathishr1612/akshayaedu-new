# Setup, deployment, onboarding and recovery

## A. Create the Supabase project (customer-owned account)
1. supabase.com → New project (region: Mumbai `ap-south-1`). Save the database password in a password manager.
2. **Authentication → Providers → Email**: enable, *Confirm email* ON, minimum password length 10.
3. **Authentication → URL configuration**: Site URL `https://<your-domain>/portal/`; Redirect URLs `https://<your-domain>/portal/login`, `https://<your-domain>/portal/reset-password` (and the localhost equivalents for dev).
4. **Authentication → SMTP**: configure your own SMTP (the built-in sender is rate-limited and not for production). Credentials stay in the dashboard, never in git.
5. Apply the schema:
   ```bash
   npm i -g supabase            # or: npx supabase
   supabase login
   supabase link --project-ref <ref>
   supabase db push             # applies supabase/migrations/*.sql in order
   ```
   (Alternative: paste the five files, in order, into the SQL editor.)
6. Settings → API: copy **Project URL** and the **anon (public)** key into `portal/.env.local`. Keep the **service_role** key out of the repo and the frontend.
7. Deploy the function: `supabase functions deploy invite-user` and `supabase secrets set APP_URL=https://<your-domain>`.

## B. Create the first administrator (one time)
1. Supabase → Authentication → Users → *Add user* → *Send invitation* (or create with a strong password and *Auto confirm*).
2. SQL editor (runs as owner): `select public.bootstrap_first_admin('owner@yourdomain.in');`
   It refuses to run again once any admin exists and cannot be called from the app.
3. Sign in at `/portal/login?as=management`. No password is stored in the repository.

## C. Admin onboarding order
Classes (6-12 seeded) → Subjects (8 seeded) → Batches → Invite faculty (`invite-user`, role `teacher`) → Assign teachers (`teacher_assignments`: a course, or subject+class) → Create & publish courses → Add class schedules → Payment settings (Phase 7) → Open student registration. *(Management screens for these steps are Phase 4-5; until then use the Supabase Table editor or SQL.)*

## D. Environment variables
| Variable | Where it lives | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_URL`, `VITE_WHATSAPP_NUMBER`, `VITE_RAZORPAY_KEY_ID` | `portal/.env.local` locally; Cloudflare Pages → Settings → Environment variables (build time) | No (public by design) |
| `SUPABASE_SERVICE_ROLE_KEY` | Injected into Edge Functions by Supabase; never anywhere else | **Yes** |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | `supabase secrets set …` (Phase 7) | **Yes** |
| `APP_URL` | `supabase secrets set` | No |
Use separate Supabase projects (and Razorpay test vs live keys) for development and production.

## E. Deploy (Cloudflare Pages, recommended)
1. Push the repo to GitHub. Cloudflare → Pages → Connect repository.
2. Build command: `cd portal && npm ci && cd .. && node scripts/build-site.mjs` · Output directory: `dist` · Env vars: the `VITE_*` values.
3. Custom domain + automatic SSL under *Custom domains*.
4. Verify after deploy: `/` and `/courses.html` load; `/portal/login` loads and **refreshing** `/portal/management` or `/portal/student/courses` still shows the app (served via `dist/_redirects`).
Hostinger: upload the contents of `dist/` (including the hidden `.htaccess`) to `public_html`, enable SSL, check that `mod_rewrite` is on.
Rollback: Cloudflare Pages → Deployments → *Rollback* to a previous build. Database changes roll forward only: write a corrective migration; never edit applied migrations.

## F. Backups and recovery
* **Database**: Supabase Pro has daily backups, but do not rely on that alone. Weekly (and before every migration):
  `supabase db dump --linked -f backup-$(date +%F).sql` and `supabase db dump --linked --data-only -f data-$(date +%F).sql`; store copies off-platform (encrypted drive / second cloud). Test a restore quarterly into a scratch project: `psql "$NEW_DB_URL" -f backup.sql`.
* **Study materials**: the `course-materials` bucket is not part of a SQL dump. Periodically download it (Storage API / `rclone` with the S3-compatible endpoint) to a second location.
* **Configuration recovery**: keep a password-manager entry listing Supabase project ref, Cloudflare project, Razorpay merchant account, domain registrar, SMTP provider. The repo contains everything else (migrations, functions, build).
* **Account recovery**: users use *Forgot password*. If the only admin is locked out, reset their password in the Supabase dashboard (Authentication → Users). If the admin role was lost, run `bootstrap_first_admin` again only after confirming no admin row exists.
* **Destructive migrations**: always take a dump first; apply to a staging project; then production.
* **Monitoring**: Supabase → Reports (DB size, storage, egress, function invocations, MAU). Free tier limits are small (500 MB database, 1 GB storage); check monthly and upgrade before exceeding.

## G. Production payment checklist (Phase 7)
Razorpay account with KYC/merchant verification completed; live keys only in `supabase secrets`; webhook URL `https://<project>.functions.supabase.co/payment-webhook` with events `payment.captured`, `payment.failed`; test with test-mode keys first; reconcile `payments` against the Razorpay dashboard weekly.

## H. Optional hardening
Add Cloudflare Turnstile in front of `submit_enquiry` and signup; enable Supabase CAPTCHA protection; schedule `select public._finalize_expired()` with `pg_cron` every 5 minutes (the app already finalises lazily).
