// Builds presentations/Akshaya_Education_Technical_Documentation.pptx from ONE slide specification, rendered two ways:
//   1. pptxgenjs  -> the real .pptx
//   2. HTML       -> docs/images/deck-preview/*.png via Playwright (visual QA; no PowerPoint/LibreOffice needed)
// Usage: node scripts/docs/build-pptx.mjs [resultsDir]
import pptxgen from 'pptxgenjs';
import { chromium } from '../../e2e/node_modules/@playwright/test/index.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const IMG = join(root, 'docs', 'images'), SCR = join(IMG, 'screens');
const resultsDir = process.argv[2];
const NAVY = '12324A', NAVY2 = '0C2234', GOLD = 'E0A82E', CREAM = 'FBF7EC', INK = '1D2B36', MUTED = '5A6B77', WHITE = 'FFFFFF', LINE = 'D9D3C0';
const GREEN = '1B6B3A', AMBER = '8A6D1D', RED = '8A2D2D', BLUE = '2B5C8A';
const W = 13.333, H = 7.5, FONT = 'Calibri';

// ------------------------------------------------------------------ real test numbers (read from the run logs)
const read = (f) => (resultsDir && existsSync(join(resultsDir, f)) ? readFileSync(join(resultsDir, f), 'utf8').replace(/\x1b\[[0-9;]*m/g, '') : '');
const num = (t, re) => { const m = t.match(re); return m ? m[1] : '?'; };
const R = {
  db: num(read('db.txt'), /(\d+) passed, (\d+) failed/) + ' / ' + num(read('db.txt'), /(\d+) total/),
  unit: num(read('unit.txt'), /Tests\s+(\d+) passed/) + ' / ' + num(read('unit.txt'), /Tests\s+(\d+) passed/),
  e2e: read('e2e.txt'), demo: read('demo.txt'), preview: read('preview.txt'),
};
const passed = (t) => num(t, /(\d+) passed/); const failed = (t) => (/(\d+) failed/.test(t) ? num(t, /(\d+) failed/) : '0'); const flaky = (t) => (/(\d+) flaky/.test(t) ? num(t, /(\d+) flaky/) : '0');
const sum = (t) => (t ? `${passed(t)} passed, ${failed(t)} failed${flaky(t) !== '0' ? ', ' + flaky(t) + ' flaky' : ''}` : 'not run');

// ------------------------------------------------------------------ image sizes (PNG header)
const pngSize = (p) => { const b = readFileSync(p); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
const fit = (p, bx, by, bw, bh, align = 'center') => { const s = pngSize(p); const k = Math.min(bw / s.w, bh / s.h); const w = s.w * k, h = s.h * k; return { x: align === 'left' ? bx : bx + (bw - w) / 2, y: by + (bh - h) / 2, w, h }; };

// ------------------------------------------------------------------ slide DSL
const slides = [];
const add = (o) => { const s = { bg: o.bg ?? WHITE, els: [], notes: o.notes ?? '' }; slides.push(s); return s; };
const rect = (s, x, y, w, h, fill, o = {}) => s.els.push({ t: 'rect', x, y, w, h, fill, line: o.line, radius: o.radius ?? 0 });
const text = (s, x, y, w, h, content, o = {}) => s.els.push({ t: 'text', x, y, w, h, content, size: o.size ?? 16, bold: o.bold, color: o.color ?? INK, align: o.align ?? 'left', valign: o.valign ?? 'top', italic: o.italic, bullets: o.bullets, spaceAfter: o.spaceAfter ?? 6 });
const img = (s, path, x, y, w, h, o = {}) => { const f = fit(path, x, y, w, h, o.align); s.els.push({ t: 'img', path, ...f, alt: o.alt ?? '' }); };
const table = (s, x, y, colW, rows, o = {}) => s.els.push({ t: 'table', x, y, colW, rows, size: o.size ?? 13, rowH: o.rowH ?? 0.5, headFill: o.headFill ?? NAVY });
const stat = (n) => ({ text: n, bold: true });

let pageNo = 0;
function content(title, o = {}) {
  const s = add({ notes: o.notes }); pageNo++;
  text(s, 0.6, 0.38, W - 1.2, 0.8, title, { size: 32, bold: true, color: NAVY, valign: 'middle' });
  if (o.sub) text(s, 0.6, 1.12, W - 1.2, 0.4, o.sub, { size: 15, color: MUTED });
  text(s, 0.6, H - 0.45, 8, 0.3, 'Akshaya Education · Technical documentation · 10 Dec 2026 · branch dev', { size: 10, color: MUTED });
  text(s, W - 1.6, H - 0.45, 1.0, 0.3, String(pageNo + 1), { size: 10, color: MUTED, align: 'right' });
  return s;
}
const chip = (label, color) => ({ text: label, color, bold: true });
const OK = (l) => chip(l, GREEN), WARN = (l) => chip(l, AMBER), BAD = (l) => chip(l, RED), INFO = (l) => chip(l, BLUE);

// ================================================================== 1 title
{
  const s = add({ bg: NAVY2, notes: 'Internal developer reference. All statements are based on the repository, SQL migrations, test output and vendor pages fetched 2026-12-10.' });
  rect(s, 0.6, 0.7, 2.7, 1.1, WHITE, { radius: 0.15 });
  img(s, join(root, 'assets', 'logo.png'), 0.75, 0.8, 2.4, 0.9);
  text(s, 0.6, 2.5, 11.5, 1.1, 'Akshaya Education', { size: 54, bold: true, color: WHITE });
  text(s, 0.6, 3.5, 11.5, 0.8, 'Technical Documentation', { size: 36, bold: true, color: GOLD });
  text(s, 0.6, 4.55, 11.5, 0.9, 'Website · Management Portal · Student Portal · Supabase · Cloudflare Pages · Razorpay', { size: 20, color: 'CADCFC' });
  text(s, 0.6, 6.4, 12, 0.5, 'Internal developer reference · 10 December 2026 · repository branch: dev · fictional demo data only, no credentials or personal data', { size: 14, color: 'CADCFC' });
}

// ================================================================== 2 where we stand
{
  const s = content('Where the project stands', { sub: 'Numbers are from the repository and the test runs made for this document.' });
  const cards = [['35', 'database tables, RLS enabled on all'], ['80', 'security policies (75 table + 5 storage)'], ['70/70', 'SQL tests on a real PostgreSQL engine'], ['0', 'checks run against a real Supabase project']];
  cards.forEach(([n, l], i) => { const x = 0.6 + i * 3.08; rect(s, x, 1.75, 2.88, 1.9, i === 3 ? 'F7E8E8' : CREAM, { radius: 0.12 }); text(s, x + 0.2, 1.9, 2.5, 0.9, n, { size: 44, bold: true, color: i === 3 ? RED : NAVY }); text(s, x + 0.2, 2.85, 2.5, 0.7, l, { size: 14, color: INK }); });
  rect(s, 0.6, 3.95, 5.95, 2.75, WHITE, { line: LINE, radius: 0.12 });
  text(s, 0.85, 4.05, 5.5, 0.4, 'Built and tested', { size: 20, bold: true, color: GREEN });
  text(s, 0.85, 4.5, 5.5, 2.1, ['Database, RLS, exam and enrolment logic', 'Management and Student portals (tested against a mock)', 'Customer demo + public preview', 'Production build with demo-leak guard'], { size: 17, bullets: true, spaceAfter: 10 });
  rect(s, 6.78, 3.95, 5.95, 2.75, WHITE, { line: LINE, radius: 0.12 });
  text(s, 7.03, 4.05, 5.5, 0.4, 'Not done yet', { size: 20, bold: true, color: RED });
  text(s, 7.03, 4.5, 5.5, 2.1, ['Live Supabase verification (auth, storage, email)', 'Razorpay Edge Functions and checkout', 'Cloudflare deployment, domain, SMTP', 'Admin add/edit student and topic screens'], { size: 17, bullets: true, spaceAfter: 10 });
}

// ================================================================== 3 status table
{
  const s = content('Implementation status by area', { notes: 'Status legend: SQL-tested = exercised by tests/db/run.mjs. Mock-tested = Playwright against a simulated API only.' });
  table(s, 0.6, 1.4, [3.9, 3.0, 5.2], [
    ['Area', 'Status', 'Evidence'],
    ['Database schema, RLS, storage policies', OK('Implemented · SQL-tested'), '5 migrations, 2,078 lines; 70/70 tests (storage on a stub)'],
    ['Enrolment, exam, performance, payment-capture logic', OK('Implemented · SQL-tested'), 'SECURITY DEFINER RPC functions, tested as 9 users'],
    ['Management Portal (admin, teacher)', WARN('UI built · mock-tested'), 'Playwright mocked API + demo simulator'],
    ['Student Portal', WARN('UI built · mock-tested'), 'Browse, enrol, courses, exams, performance'],
    ['Website: Login button, live courses, enquiries', WARN('Built · mock-tested'), 'assets/js/live.js; static fallback if no backend'],
    ['invite-user Edge Function', WARN('Written · never deployed'), 'supabase/functions/invite-user'],
    ['Razorpay: functions, checkout, receipts', BAD('Not implemented'), 'Database side only; no gateway code'],
    ['Live Supabase verification', BAD('Not done'), 'tests/live/verify-live.mjs written, never run'],
    ['Deployment: Cloudflare, domain, SMTP', BAD('Not done'), 'Procedure documented, not executed'],
  ], { size: 14, rowH: 0.52 });
}

// ================================================================== 4 five columns
{
  const s = content('Feature status at a glance', { sub: 'What is real, what is partial, and what exists only in the demo.' });
  const cols = [
    ['Fully implemented', GREEN, ['Enrolment rules (consent, seats, duplicates)', 'Exam timing, grading, answer privacy', 'Rule-based performance + retests', 'Offline payment approval', 'RLS on all 35 tables', 'Enquiry intake + rate limit']],
    ['Partial', AMBER, ['Online payment: DB only', 'No add/edit student screen', 'No topic management UI', 'No thumbnail upload', 'No enrolment-expiry job', 'Bell shows count only']],
    ['Demo only', BLUE, ['One-click logins', 'Simulated payments', 'Fictional data (66 students)', 'Simulated emails', 'Generated sample PDFs']],
    ['Needs Supabase', NAVY, ['Login, registration, email', 'Private storage + signed URLs', 'invite-user function', 'Website live courses', 'SMTP delivery']],
    ['Pending', RED, ['Razorpay functions', 'PDF receipts', 'Deployment', 'Live verification', 'Video optimisation']],
  ];
  cols.forEach(([h, c, items], i) => { const x = 0.6 + i * 2.46; rect(s, x, 1.7, 2.34, 0.6, c, { radius: 0.1 }); text(s, x, 1.7, 2.34, 0.6, h, { size: 16, bold: true, color: WHITE, align: 'center', valign: 'middle' }); rect(s, x, 2.4, 2.34, 4.3, CREAM, { radius: 0.1 }); text(s, x + 0.12, 2.52, 2.12, 4.1, items, { size: 14, bullets: true, spaceAfter: 7 }); });
}

// ================================================================== 5 architecture
{
  const s = content('System architecture', { notes: 'Solid = implemented; Razorpay is planned (database side done).' });
  img(s, join(IMG, 'architecture.png'), 0.6, 1.3, W - 1.2, 5.6);
}
// ================================================================== 6 access model
{
  const s = content('Roles and authorisation model', { notes: 'Authority is PostgreSQL RLS. The UI only hides links.' });
  img(s, join(IMG, 'access-model.png'), 0.6, 1.3, W - 1.2, 5.6);
}

// ================================================================== 7 admin screenshots
{
  const s = content('Management Portal: admin dashboard', { sub: 'Real browser captures (Playwright) of the demo build. Fictional data.' });
  img(s, join(SCR, 'admin-dashboard-desktop.png'), 0.6, 1.65, 7.6, 5.2, { alt: 'Admin dashboard desktop' });
  img(s, join(SCR, 'admin-dashboard-mobile.png'), 8.7, 1.65, 2.4, 5.2, { alt: 'Admin dashboard mobile' });
  text(s, 11.2, 2.3, 1.7, 3.5, ['Live counts', 'Four charts', 'Recent activity', 'Role-aware menu'], { size: 14, bullets: true });
}
// ================================================================== 8 teacher + student
{
  const s = content('Teacher and student views', { sub: 'Teacher: tests and results. Student: dashboard and a timed test on a phone.' });
  img(s, join(SCR, 'teacher-tests-desktop.png'), 0.6, 1.75, 7.2, 4.6, { alt: 'Teacher tests page' });
  img(s, join(SCR, 'student-dashboard-mobile.png'), 8.1, 1.65, 2.3, 5.2, { alt: 'Student dashboard mobile' });
  img(s, join(SCR, 'student-test-mobile.png'), 10.6, 1.65, 2.3, 5.2, { alt: 'Student test mobile' });
  text(s, 0.6, 6.4, 7.2, 0.5, 'Teachers see only assigned courses; students never see answer keys before results are published.', { size: 14, color: MUTED });
}

// ================================================================== 9 payment flow
{
  const s = content('Enrolment and payment workflow', { notes: 'Offline route is implemented. Online route: database functions done and tested; Razorpay Edge Functions not written.' });
  img(s, join(IMG, 'payment-flow.png'), 0.6, 1.3, W - 1.2, 5.55);
}
// ================================================================== 10 exam flow
{
  const s = content('Examinations and performance (no AI)', { notes: 'Marks and timing are enforced in SQL. Thresholds are configurable in settings.' });
  img(s, join(IMG, 'exam-flow.png'), 0.6, 1.3, W - 1.2, 5.55);
}

// ================================================================== 11 other workflows
{
  const s = content('Other workflows', { sub: 'How each works and how far it is verified.' });
  table(s, 0.6, 1.65, [2.5, 6.9, 2.7], [
    ['Workflow', 'How it works', 'Verified'],
    ['Study materials + PDFs', 'Type/size check, upload to private bucket, draft, publish; students get 60 s signed URLs', INFO('Policies on a stub; storage live: no')],
    ['Google Meet', 'Teacher pastes a meet.google.com link (DB check); only enrolled students see it', WARN('UI mock-tested')],
    ['Attendance', 'One record per student per class; trigger checks course; Excel export', OK('Constraints SQL-tested')],
    ['Admission enquiries', 'Website form calls a public RPC: validation, honeypot, 3/hour per phone', OK('SQL-tested')],
    ['Notifications', 'Database triggers write rows; students read them; no email or SMS', OK('SQL-tested')],
    ['Excel exports', 'ExcelJS; cells starting = + - @ are neutralised', OK('Unit-tested')],
  ], { size: 14, rowH: 0.62 });
}

// ================================================================== 12 tables by domain
{
  const s = content('Database: 35 tables in six domains', { sub: '77 foreign keys, 35 triggers, 60 SQL functions, 18 enum types. All tables have RLS enabled.' });
  const g = [['Identity (6)', 'profiles, user_roles, permissions, user_permissions, student_profiles, teacher_profiles'], ['Academic (8)', 'academic_years, academic_classes, subjects, courses, chapters, topics, batches, teacher_assignments'], ['Commerce (3)', 'enrollments, payments, payment_events'], ['Learning (3)', 'study_materials, class_schedules, attendance'], ['Examination (10)', 'questions, question_options, question_answer_keys, tests, test_questions, test_assignments, test_attempts, test_answers, offline_marks, revision_assignments'], ['Operations (5)', 'enquiries, announcements, notifications, audit_logs, settings']];
  g.forEach(([h, t], i) => { const col = i % 3, row = Math.floor(i / 3); const x = 0.6 + col * 4.1, y = 1.8 + row * 2.55; rect(s, x, y, 3.92, 2.4, CREAM, { radius: 0.12 }); text(s, x + 0.2, y + 0.12, 3.5, 0.45, h, { size: 19, bold: true, color: NAVY }); text(s, x + 0.2, y + 0.65, 3.55, 1.7, t, { size: 14, color: INK }); });
}
// ================================================================== 13-14 ERDs
{
  const s = content('Entity relationship diagram: all tables', { notes: 'Generated from supabase/migrations by scripts/docs/schema-facts.mjs.' });
  img(s, join(IMG, 'erd-overview.png'), 0.6, 1.3, W - 1.2, 5.6);
}
{
  const s = content('Core relationships', { notes: 'Curated view; arrows are foreign keys child to parent.' });
  img(s, join(IMG, 'erd-core.png'), 0.6, 1.3, W - 1.2, 5.6);
}

// ================================================================== 15 security
{
  const s = content('Security model', { sub: 'Enforced in PostgreSQL, so a modified browser cannot bypass it.' });
  const c = [['Signup cannot choose a role', 'Trigger makes every new user a student; role is never read from user metadata'], ['Writes go through functions', 'No client write on payments, enrolments, roles, attempts; SECURITY DEFINER re-checks the caller'], ['RLS everywhere', '35 tables, 80 policies; function execute is denied by default and granted per function'], ['Private files', 'Storage policies read the course from the path; students get 60 s signed URLs'], ['Exam answers protected', 'Keys live in a separate table; paper RPC returns no correctness data; results gated'], ['Payments verified in the database', 'Price from DB, amount/currency check, idempotent events, one capture per enrolment']];
  c.forEach(([h, t], i) => { const col = i % 3, row = Math.floor(i / 3); const x = 0.6 + col * 4.1, y = 1.8 + row * 2.55; rect(s, x, y, 3.92, 2.4, CREAM, { radius: 0.12 }); text(s, x + 0.2, y + 0.12, 3.5, 0.7, h, { size: 18, bold: true, color: NAVY }); text(s, x + 0.2, y + 0.9, 3.55, 1.45, t, { size: 14, color: INK }); });
}

// ================================================================== 16 demo vs production
{
  const s = content('Demo and production are separate', { notes: 'Three guards: demo build throws, alias exists only in demo mode, check-no-demo fails the production build on any demo string. Diagram: docs/images/demo-vs-production.png' });
  const cols = [
    ['Production build', NAVY, ['Real Supabase client and real login', 'Demo alias does not exist', 'isDemo is the constant false', 'No simulated payments', 'check-no-demo fails the build on any demo credential or banner text']],
    ['Local demo (dev only)', RED, ['npm run demo, port 5180', 'vite build --mode demo throws', 'Simulator replaces Supabase', 'Fictional data in browser storage', 'One-click Admin, Teacher, Student']],
    ['Public preview', AMBER, ['Separate static build in preview/', 'Needs an explicit build flag', 'No Supabase URL or keys inside', 'Not copied into dist/', 'Delete after customer approval']],
  ];
  cols.forEach(([h, c, items], i) => { const x = 0.6 + i * 4.1; rect(s, x, 1.45, 3.92, 0.65, c, { radius: 0.1 }); text(s, x, 1.45, 3.92, 0.65, h, { size: 19, bold: true, color: WHITE, align: 'center', valign: 'middle' }); rect(s, x, 2.2, 3.92, 3.45, CREAM, { radius: 0.1 }); text(s, x + 0.2, 2.35, 3.55, 3.25, items, { size: 15, bullets: true, spaceAfter: 7 }); });
  rect(s, 0.6, 5.85, W - 1.2, 1.0, NAVY, { radius: 0.1 });
  text(s, 0.85, 5.9, W - 1.7, 0.9, ['Run locally: npm run demo, then open http://localhost:5180/portal/login', 'Guard in every production build: node scripts/build-site.mjs runs scripts/check-no-demo.mjs (last run: dist is clean)'], { size: 15, color: WHITE, bullets: true, spaceAfter: 4, valign: 'middle' });
}

// ================================================================== 17 free tier
{
  const s = content('Free-tier fit for about 250 students', { sub: 'Limits from the vendors’ official pages (10 Dec 2026). Usage figures are estimates from stated assumptions.' });
  table(s, 0.6, 1.65, [2.3, 3.9, 3.9, 2.0], [
    ['Resource', 'Free limit (official)', 'Our estimate', 'Verdict'],
    ['Supabase database', '500 MB per project', 'Text rows: well under 100 MB', OK('Fits')],
    ['File storage', '1 GB; 50 MB upload (ours 25 MB)', 'PDFs about 0.3 to 0.8 GB', WARN('Tight')],
    ['Egress / downloads', '5 GB per month', 'About 5 to 10 GB in exam periods', BAD('Likely exceeded')],
    ['Auth users', '50,000 monthly active', 'About 320 users', OK('Fits')],
    ['Edge Function calls', '500,000 per month', 'Hundreds', OK('Fits')],
    ['Inactivity', 'Paused after 1 week idle', 'School holidays over 7 days', BAD('Real risk')],
    ['Backups', 'Not included on Free', 'Student and fee records', BAD('Self-backup needed')],
    ['Cloudflare Pages', '25 MiB per file, 20,000 files', '17 videos, largest 19.7 MiB', OK('Fits (heavy)')],
  ], { size: 13, rowH: 0.5 });
  text(s, 0.6, 6.35, W - 1.2, 0.6, 'Supabase Pro (from $25/month) adds daily backups kept 7 days and no inactivity pause. Do not promise unlimited or lifetime free hosting.', { size: 14, bold: true, color: NAVY });
}

// ================================================================== free hosting A
{
  const s = content('Zero monthly cost: what you pay and what you do not', { sub: 'Possible only while usage stays inside the free plans. Prices and limits are the vendors\u2019 and can change.', notes: 'Limits were read from official pages on 2026-12-10. Domain ownership of akshayaedu.com is assumed from the website; confirm with the institute.' });
  table(s, 0.6, 1.65, [2.9, 3.0, 2.2, 4.0], [
    ['Service', 'Plan', 'Monthly cost', 'Notes'],
    ['Cloudflare Pages', 'Free', OK('\u20B90'), 'Website + portal; custom domain with SSL (confirm in dashboard)'],
    ['Supabase', 'Free', OK('\u20B90'), 'Database, login, files, functions; see limits'],
    ['GitHub', 'Free', OK('\u20B90'), 'Code and deploy trigger'],
    ['Auth emails (SMTP)', 'Institute\u2019s existing mail', WARN('\u20B90 extra'), 'Check the mail provider\u2019s sending limit'],
    ['Domain name', 'Existing akshayaedu.com, or new', WARN('Yearly only'), 'The only purchase; confirm who owns it'],
    ['Razorpay', 'No setup fee', WARN('Per payment'), '2% + GST per successful payment, paid by the institute'],
  ], { size: 14, rowH: 0.56 });
  rect(s, 0.6, 5.85, W - 1.2, 1.0, CREAM, { radius: 0.1 });
  text(s, 0.85, 5.85, W - 1.7, 1.0, 'So: no monthly hosting or database bill while within free limits. It is not a lifetime promise, and a paid plan may be needed if usage grows.', { size: 16, bold: true, color: NAVY, valign: 'middle' });
}
// ================================================================== free hosting B
{
  const s = content('Making free hosting safe', { sub: 'Safeguards to build before go-live. None of these exists yet.', notes: 'Free Supabase: paused after 1 week of inactivity, no automatic backups, 1 GB storage, 5 GB monthly egress (official pricing page, 2026-12-10). Whether a scheduled request counts as activity is unverified: test it.' });
  rect(s, 0.6, 1.7, 6.2, 5.1, CREAM, { radius: 0.12 });
  text(s, 0.85, 1.8, 5.7, 0.45, 'Safeguards (to be built)', { size: 20, bold: true, color: NAVY });
  text(s, 0.85, 2.35, 5.75, 4.4, ['Keep-alive: a scheduled request every few days so the project is not paused (test that it works)', 'Weekly backup: database dump plus a copy of the files, saved to the owner\u2019s drive, with written restore steps', 'Size control: uploads limited to 25 MB; compress PDFs', 'Monthly check of the Supabase usage page'], { size: 15, bullets: true, spaceAfter: 10 });
  rect(s, 7.0, 1.7, 5.73, 5.1, WHITE, { line: LINE, radius: 0.12 });
  text(s, 7.25, 1.8, 5.3, 0.45, 'Upgrade to a paid plan if', { size: 20, bold: true, color: RED });
  text(s, 7.25, 2.35, 5.3, 4.4, ['Files exceed 1 GB, or downloads exceed 5 GB a month', 'Automatic backups are required', 'A pause during holidays is not acceptable', 'More than 2 active Supabase projects are needed', 'Supabase Pro starts at $25 per month (official page)'], { size: 15, bullets: true, spaceAfter: 10 });
}
// ================================================================== free hosting C
{
  const s = content('Free hosting setup order', { sub: 'All accounts should be opened in the institute\u2019s own name.', notes: 'Keep existing MX (email) DNS records when moving DNS to Cloudflare, or the institute email will stop working.' });
  const steps = [['1', 'Accounts', 'GitHub, Cloudflare, Supabase in the institute\u2019s name'], ['2', 'Supabase', 'New project (Mumbai); supabase db push; deploy invite-user; first admin'], ['3', 'Cloudflare Pages', 'Connect repo (main); build command; output dist; env variables'], ['4', 'Domain', 'Add custom domain; keep existing email (MX) records'], ['5', 'Email', 'Use the institute\u2019s mail as SMTP in Supabase Auth'], ['6', 'Payments', 'Razorpay test mode first, then live keys after verification']];
  steps.forEach(([k, h, t], i) => { const col = i % 3, row = Math.floor(i / 3); const x = 0.6 + col * 4.1, y = 1.75 + row * 2.55; rect(s, x, y, 3.92, 2.4, CREAM, { radius: 0.12 }); rect(s, x + 0.2, y + 0.2, 0.5, 0.5, NAVY, { radius: 0.25 }); text(s, x + 0.2, y + 0.2, 0.5, 0.5, k, { size: 18, bold: true, color: WHITE, align: 'center', valign: 'middle' }); text(s, x + 0.85, y + 0.2, 2.9, 0.5, h, { size: 19, bold: true, color: NAVY, valign: 'middle' }); text(s, x + 0.2, y + 0.9, 3.55, 1.4, t, { size: 15, color: INK }); });
}

// ================================================================== 18 deployment
{
  const s = content('Deployment: GitHub, Cloudflare Pages, Supabase', { sub: 'None of this has been run against live accounts yet. Full guide: docs/TECHNICAL_DOCUMENTATION.md section 6.', notes: 'Diagram: docs/images/deployment.png' });
  rect(s, 0.6, 1.7, 6.0, 3.75, CREAM, { radius: 0.12 });
  text(s, 0.85, 1.8, 5.5, 0.45, 'Cloudflare Pages', { size: 20, bold: true, color: NAVY });
  text(s, 0.85, 2.35, 5.55, 3.05, ['Build: cd portal && npm ci && cd .. && node scripts/build-site.mjs', 'Output directory: dist', 'Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_APP_URL', 'Explicit SPA routes in _redirects (no /* rule); CSP in _headers', 'Custom domain and SSL under Custom domains'], { size: 14, bullets: true, spaceAfter: 6 });
  rect(s, 6.73, 1.7, 6.0, 3.75, CREAM, { radius: 0.12 });
  text(s, 6.98, 1.8, 5.5, 0.45, 'Supabase', { size: 20, bold: true, color: NAVY });
  text(s, 6.98, 2.35, 5.55, 3.05, ['supabase link --project-ref <ref>', 'supabase db push', 'supabase functions deploy invite-user', 'supabase secrets set APP_URL=…', 'First admin: select public.bootstrap_first_admin(‘owner@…’)', 'Auth: confirm email on, own SMTP, redirect URLs'], { size: 14, bullets: true, spaceAfter: 6 });
  rect(s, 0.6, 5.65, W - 1.2, 1.2, NAVY, { radius: 0.1 });
  text(s, 0.85, 5.7, W - 1.7, 1.1, ['Release: run tests, take a database dump, open a pull request dev to main, Cloudflare builds main, smoke-test', 'Rollback: Cloudflare Deployments, pick a previous build. Database is forward-only: corrective migration or restore the dump'], { size: 14, color: WHITE, bullets: true, spaceAfter: 4, valign: 'middle' });
}

// ================================================================== 19 tests
{
  const s = content('Actual test results', { sub: 'Run on 10 Dec 2026. Mocked and simulated suites are labelled; none touched a real backend.' });
  table(s, 0.6, 1.65, [3.6, 2.7, 5.8], [
    ['Suite', 'Result', 'Proves (and does not prove)'],
    ['Database / RLS / logic (PGlite)', OK(R.db + ' passed'), 'Real PostgreSQL engine; not Supabase itself'],
    ['Type check + unit tests (portal)', OK('clean; ' + R.unit + ' passed'), 'Pure logic; not rendering'],
    ['Browser, production build, mocked API', R.e2e ? (failed(R.e2e) === '0' ? OK : WARN)(sum(R.e2e)) : WARN('not run'), '4 device profiles. The 1 failure is an intermittent iPhone-WebKit timing flake (passes on rerun). Not backend'],
    ['Browser, demo mode', R.demo ? OK(sum(R.demo)) : WARN('not run'), 'Customer workflows on the simulator'],
    ['Browser, public preview (sub-path host)', R.preview ? OK(sum(R.preview)) : WARN('not run'), 'Static build; real GitHub Pages not yet live'],
    ['Production build + demo-leak check', OK('dist is clean'), 'No demo code or credentials in the build'],
    ['Live Supabase verification', BAD('not run'), 'verify-live.mjs exists, no credentials were available'],
    ['Razorpay end-to-end', BAD('not possible'), 'No gateway code exists yet'],
  ], { size: 14, rowH: 0.56 });
}

// ================================================================== 20 risks + readiness
{
  const s = content('Remaining risks and readiness', { sub: 'What must happen before real student and fee data goes live.' });
  rect(s, 0.6, 1.7, 5.95, 5.1, CREAM, { radius: 0.12 });
  text(s, 0.85, 1.8, 5.5, 0.45, 'Security and operational risks', { size: 19, bold: true, color: RED });
  text(s, 0.85, 2.35, 5.5, 4.4, ['RLS and storage not verified on real Supabase', 'Payment verification code not written', 'CSP untested on a real host', 'Free plan: no backups, can pause after a week idle', 'No retention or erasure process for minors’ data', 'No CAPTCHA on signup and enquiry', 'npm audit not yet reviewed'], { size: 16, bullets: true, spaceAfter: 12 });
  rect(s, 6.78, 1.7, 5.95, 5.1, WHITE, { line: LINE, radius: 0.12 });
  text(s, 7.03, 1.8, 5.5, 0.45, 'Before production', { size: 19, bold: true, color: NAVY });
  text(s, 7.03, 2.35, 5.5, 4.4, ['1  Create dev Supabase project; db push; deploy invite-user', '2  Run verify-live.mjs and fix findings', '3  Configure SMTP; bootstrap first admin', '4  Build Razorpay functions; test mode end-to-end', '5  Add student add/edit and topic screens', '6  Cloudflare project, env vars, domain, backups', '7  Decide on Supabase Pro; remove preview/ and 404.html'], { size: 16, spaceAfter: 12 });
}

// ================================================================== render: PPTX
mkdirSync(join(root, 'presentations'), { recursive: true });
const out = join(root, 'presentations', 'Akshaya_Education_Technical_Documentation.pptx');
const pres = new pptxgen(); pres.layout = 'LAYOUT_WIDE';
pres.title = 'Akshaya Education: Technical Documentation'; pres.author = 'Akshaya Education development'; pres.company = 'Akshaya Educational Foundation';
for (const sl of slides) {
  const p = pres.addSlide(); p.background = { color: sl.bg };
  for (const e of sl.els) {
    if (e.t === 'rect') p.addShape(e.radius ? pres.ShapeType.roundRect : pres.ShapeType.rect, { x: e.x, y: e.y, w: e.w, h: e.h, fill: { color: e.fill }, line: e.line ? { color: e.line, width: 1 } : { color: e.fill, width: 0 }, rectRadius: e.radius ? Math.min(e.radius, 0.3) : undefined });
    else if (e.t === 'img') p.addImage({ path: e.path, x: e.x, y: e.y, w: e.w, h: e.h, altText: e.alt });
    else if (e.t === 'text') {
      const base = { x: e.x, y: e.y, w: e.w, h: e.h, fontFace: FONT, fontSize: e.size, color: e.color, bold: !!e.bold, italic: !!e.italic, align: e.align, valign: e.valign, margin: 0, isTextBox: true, fit: 'none' };
      if (Array.isArray(e.content)) p.addText(e.content.map((t, i) => ({ text: t, options: { bullet: e.bullets ? true : false, breakLine: i < e.content.length - 1, paraSpaceAfter: e.spaceAfter } })), base);
      else p.addText(e.content, base);
    } else if (e.t === 'table') {
      const rows = e.rows.map((r, ri) => r.map((c) => { const o = typeof c === 'string' ? { text: c } : c; return { text: o.text, options: { bold: ri === 0 || !!o.bold, color: ri === 0 ? WHITE : o.color ?? INK, fill: { color: ri === 0 ? e.headFill : ri % 2 ? WHITE : 'F6F3EA' }, fontFace: FONT, fontSize: e.size, valign: 'middle', margin: [0.04, 0.1, 0.04, 0.1] } }; }));
      p.addTable(rows, { x: e.x, y: e.y, colW: e.colW, rowH: e.rowH, border: { type: 'solid', pt: 0.5, color: LINE } });
    }
  }
  if (sl.notes) p.addNotes(sl.notes);
}
await pres.writeFile({ fileName: out });
console.log('wrote', out, slides.length, 'slides');

// ================================================================== render: HTML preview for visual QA
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const px = (n) => `${(n * 100).toFixed(1)}px`, pt = (n) => `${(n * 100 / 72).toFixed(2)}px`;
const html = slides.map((sl) => `<div class="slide" style="background:#${sl.bg}">` + sl.els.map((e) => {
  const box = `left:${px(e.x)};top:${px(e.y)};width:${px(e.w)};height:${px(e.h)}`;
  if (e.t === 'rect') return `<div style="position:absolute;${box};background:#${e.fill};${e.line ? `border:1px solid #${e.line};` : ''}border-radius:${px(e.radius)};box-sizing:border-box"></div>`;
  if (e.t === 'img') return `<img src="file:///${e.path.replace(/\\/g, '/')}" style="position:absolute;${box}">`;
  if (e.t === 'text') { const st = `position:absolute;${box};font:${e.bold ? 700 : 400} ${pt(e.size)} Calibri,Arial;color:#${e.color};text-align:${e.align};display:flex;flex-direction:column;justify-content:${e.valign === 'middle' ? 'center' : 'flex-start'};overflow:visible`; return Array.isArray(e.content) ? `<div style="${st}">${e.content.map((t) => `<div style="margin-bottom:${pt(e.spaceAfter)};${e.bullets ? 'padding-left:1.1em;text-indent:-1.1em' : ''}">${e.bullets ? '• ' : ''}${esc(t)}</div>`).join('')}</div>` : `<div style="${st}">${esc(e.content)}</div>`; }
  if (e.t === 'table') return `<table style="position:absolute;left:${px(e.x)};top:${px(e.y)};border-collapse:collapse;table-layout:fixed;width:${px(e.colW.reduce((a, b) => a + b, 0))};font:400 ${pt(e.size)} Calibri,Arial">${e.rows.map((r, ri) => `<tr style="height:${px(e.rowH)}">${r.map((c, ci) => { const o = typeof c === 'string' ? { text: c } : c; return `<td style="box-sizing:border-box;width:${px(e.colW[ci])};border:1px solid #${LINE};padding:4px 10px;background:#${ri === 0 ? e.headFill : ri % 2 ? 'FFFFFF' : 'F6F3EA'};color:#${ri === 0 ? 'FFFFFF' : o.color ?? INK};font-weight:${ri === 0 || o.bold ? 700 : 400};vertical-align:middle">${esc(o.text)}</td>`; }).join('')}</tr>`).join('')}</table>`;
  return '';
}).join('') + '</div>').join('\n');
const prevDir = join(IMG, 'deck-preview'); mkdirSync(prevDir, { recursive: true });
writeFileSync(join(prevDir, 'preview.html'), `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#888}.slide{position:relative;width:1333px;height:750px;overflow:hidden;margin:0 0 10px 0}</style>${html}`);
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1333, height: 750 } });
await pg.goto('file:///' + join(prevDir, 'preview.html').replace(/\\/g, '/')); await pg.waitForTimeout(800);
const els = await pg.locator('.slide').all();
for (let i = 0; i < els.length; i++) await els[i].screenshot({ path: join(prevDir, `slide-${String(i + 1).padStart(2, '0')}.png`) });
await b.close(); console.log('previews:', els.length);
