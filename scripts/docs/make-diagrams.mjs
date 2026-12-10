// Renders architecture / flow / ERD diagrams to docs/images/*.png using Playwright (no generated art: SVG drawn from code + parsed schema).
// Usage (from repo root): node scripts/docs/schema-facts.mjs > scripts/docs/facts.json && node scripts/docs/make-diagrams.mjs
import { chromium } from '../../e2e/node_modules/@playwright/test/index.mjs';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'docs', 'images'); mkdirSync(out, { recursive: true });
const facts = JSON.parse(readFileSync(join(root, 'scripts', 'docs', 'facts.json'), 'utf8'));
const NAVY = '#12324a', NAVY2 = '#0c2234', GOLD = '#e0a82e', CREAM = '#fbf7ec', INK = '#1d2b36', MUTED = '#5a6b77', LINE = '#c9c2ad';

const page = (w, h, body) => `<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0;background:#fff;font-family:"Segoe UI",Arial,sans-serif;color:${INK}}svg text{font-family:"Segoe UI",Arial,sans-serif}</style><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><marker id="a" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 z" fill="${NAVY}"/></marker><marker id="g" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0,0 L10,4 L0,8 z" fill="${GOLD}"/></marker></defs><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size ?? 15}" font-weight="${o.w ?? 400}" fill="${o.fill ?? INK}" text-anchor="${o.anchor ?? 'start'}">${esc(s)}</text>`;
const box = (x, y, w, h, title, lines = [], o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${o.fill ?? '#fff'}" stroke="${o.stroke ?? NAVY}" stroke-width="${o.sw ?? 2}"/>` +
  (o.head === false ? '' : `<rect x="${x}" y="${y}" width="${w}" height="34" rx="12" fill="${o.hfill ?? NAVY}"/><rect x="${x}" y="${y + 20}" width="${w}" height="14" fill="${o.hfill ?? NAVY}"/>`) +
  T(x + w / 2, y + 23, title, { size: 15, w: 700, fill: o.hfill === GOLD ? NAVY2 : '#fff', anchor: 'middle' }) + lines.map((l, i) => T(x + 14, y + 58 + i * 21, l, { size: 13, fill: o.tfill ?? INK })).join('');
const arrow = (x1, y1, x2, y2, label = '', o = {}) => `<path d="M${x1},${y1} L${x2},${y2}" stroke="${o.c ?? NAVY}" stroke-width="2.2" fill="none" ${o.dash ? 'stroke-dasharray="7 5"' : ''} marker-end="url(#${o.c === GOLD ? 'g' : 'a'})"/>` + (label ? T((x1 + x2) / 2, (y1 + y2) / 2 - 7, label, { size: 12, fill: MUTED, anchor: 'middle' }) : '');
const title = (s, sub = '') => T(40, 44, s, { size: 26, w: 800, fill: NAVY }) + (sub ? T(40, 70, sub, { size: 14, fill: MUTED }) : '');

const diagrams = {};

// ------------------------------------------------------------------ 1. system architecture
diagrams['architecture'] = [1700, 740, title('System architecture', 'One repository, one domain, one backend. Solid = implemented in code; dashed = planned / not implemented.') +
  box(40, 110, 330, 150, 'Users (browsers)', ['Public visitors', 'Admin · Teacher · Student', '(Staff role: backend only)'], { hfill: GOLD }) +
  box(470, 100, 560, 360, 'Cloudflare Pages (static hosting)', [], {}) +
  box(490, 150, 250, 130, 'Public website', ['index/about/courses/…html', 'style.css · script.js · assets', 'assets/js/live.js (live courses,', 'enquiry form → Supabase RPC)'], { hfill: NAVY2 }) +
  box(760, 150, 250, 130, 'React portal  /portal/', ['Vite + TypeScript + Tailwind', 'Management Portal', 'Student Portal', 'React Router · TanStack Query'], { hfill: NAVY2 }) +
  box(490, 300, 520, 130, '_redirects · _headers (build output)', ['Explicit SPA routes → /portal/index.html (status 200)', 'Security headers + CSP; no /* catch-all', 'dist/ built by scripts/build-site.mjs'], { hfill: '#3b5870' }) +
  box(1130, 100, 530, 560, 'Supabase Cloud (backend)', [], {}) +
  box(1150, 150, 240, 120, 'Auth', ['email + password', 'verification · reset', 'JWT sessions'], { hfill: NAVY2 }) +
  box(1410, 150, 230, 120, 'Edge Functions', ['invite-user  (done)', 'create/verify-payment,', 'payment-webhook (planned)'], { hfill: NAVY2 }) +
  box(1150, 290, 490, 200, 'PostgreSQL  (35 tables, RLS on all)', ['60 SQL functions (SECURITY DEFINER RPCs): enrolment,', 'payments, exam start/save/submit, performance, retest', 'Public views for the website · audit triggers', 'Row Level Security = the real authorisation layer'], { hfill: NAVY }) +
  box(1150, 510, 240, 130, 'Storage (private)', ['course-materials (private)', 'signed URLs, 60 s', 'course-thumbnails (public)'], { hfill: NAVY2 }) +
  box(1410, 510, 230, 130, 'SMTP (own provider)', ['verification, invite,', 'password reset emails', '(to be configured)'], { hfill: '#3b5870' }) +
  box(470, 520, 270, 130, 'Razorpay (planned)', ['Orders API · Checkout', 'Called by Edge Functions', 'DB side done; gateway code not'], { hfill: '#8a6d1d', stroke: GOLD }) +
  box(760, 520, 270, 130, 'Google Meet (links only)', ['Teacher pastes a meet.google.com', 'link; only enrolled students', 'receive it (no API calls)'], { hfill: '#3b5870' }) +
  arrow(370, 185, 470, 185, 'HTTPS') + arrow(1030, 200, 1130, 200, '') + T(1080, 180, 'JWT', { size: 12, fill: MUTED, anchor: 'middle' }) +
  arrow(1270, 270, 1270, 290) + arrow(1525, 270, 1525, 290) + arrow(1270, 490, 1270, 510) +
  box(40, 300, 330, 160, 'Local demo (dev only)', ['npm run demo → port 5180', 'in-browser simulator replaces', 'Supabase; never in production'], { hfill: '#8a2d2d', stroke: '#8a2d2d' }) +
  T(40, 710, 'Source: supabase/migrations, supabase/functions, portal/src, scripts/build-site.mjs. No secret keys appear in the browser bundle.', { size: 13, fill: MUTED })];

// ------------------------------------------------------------------ 2. enrollment & payment flow
diagrams['payment-flow'] = [1700, 780, title('Enrolment and payment workflow', 'Gold steps are not yet implemented in code (Razorpay Edge Functions). The database functions they call are implemented and tested.') +
  ['Student', 'Portal (React)', 'Supabase DB (RPC)', 'Edge Function', 'Razorpay'].map((n, i) => box(40 + i * 330, 90, 290, 44, n, [], { head: false, fill: NAVY, tfill: '#fff' }).replace(/<text[^>]*>[^<]*<\/text>/, T(185 + i * 330, 119, n, { size: 16, w: 700, fill: '#fff', anchor: 'middle' }))).join('') +
  [0, 1, 2, 3, 4].map((i) => `<line x1="${185 + i * 330}" y1="134" x2="${185 + i * 330}" y2="740" stroke="${LINE}" stroke-width="2" stroke-dasharray="6 6"/>`).join('') +
  (() => { const s = [[0, 1, 'select course + batch', 'Enroll'], [1, 2, 'request_enrollment()', 'checks consent, window, seats, duplicates → status "pending"'], [1, 3, 'create-payment (planned)', 'with user JWT'], [3, 2, 'prepare_online_payment()', 'price read from DB, never from browser'], [3, 4, 'POST /v1/orders (planned)', 'amount in paise'], [1, 4, 'Razorpay Checkout (planned)', 'student pays'], [4, 3, 'webhook + checkout signature', 'HMAC-SHA256 verified (planned)'], [3, 2, 'capture_payment()', 'amount+currency check, idempotent, activates enrolment'], [2, 1, 'enrolment "active" + receipt no.', 'student sees course']]; return s.map(([a, b, l, sub], i) => { const y = 175 + i * 62; const planned = /planned/.test(l) || /planned/.test(sub); return arrow(185 + a * 330, y, 185 + b * 330 + (b > a ? -6 : 6), y, '', { c: planned ? GOLD : NAVY, dash: planned }) + T((185 + a * 330 + 185 + b * 330) / 2, y - 24, l, { size: 14, w: 700, fill: planned ? '#8a6d1d' : NAVY, anchor: 'middle' }) + T((185 + a * 330 + 185 + b * 330) / 2, y - 8, sub, { size: 12, fill: MUTED, anchor: 'middle' }); }).join(''); })() +
  box(40, 715, 1620, 40, 'Offline route (implemented): admin/staff → approve_offline_payment(enrolment, amount, method) → payment recorded + enrolment activated in one transaction', [], { head: false, fill: CREAM, stroke: GOLD, sw: 2 }).replace(/<text[^>]*>[^<]*<\/text>/, T(850, 741, 'Offline route (implemented): admin → approve_offline_payment(enrolment, amount, method) → payment recorded + enrolment activated in one transaction', { size: 14, w: 700, fill: NAVY, anchor: 'middle' }))];

// ------------------------------------------------------------------ 3. exam flow
diagrams['exam-flow'] = [1700, 620, title('Examination and performance workflow', 'Marks are calculated and enforced on the server (SQL). Students never receive answer keys before results are published.') +
  box(40, 100, 360, 190, 'Teacher / Admin', ['Question bank (MCQ + explanation)', 'Create test: marks, duration,', 'negative marking, attempts', 'Publish → students notified', 'Publish results (manual / auto)'], { hfill: GOLD }) +
  box(470, 100, 360, 190, 'Server (PostgreSQL RPC)', ['start_attempt: expiry fixed by server', 'get_attempt_paper: NO answer data', 'save_answer: rejected after expiry', 'submit_attempt: server-side grading', 'results hidden until published'], { hfill: NAVY }) +
  box(900, 100, 360, 190, 'Student', ['Timed test, autosave, auto-submit', 'Result + correct answers +', 'explanations (after publish)', 'Attempt history', 'Offline marks (entered by teacher)'], { hfill: NAVY2 }) +
  box(1330, 100, 330, 190, 'Rules, not AI', ['accuracy = correct / presented', 'bands: weak <40, average <70,', 'strong ≥70 (configurable)', 'min 5 questions before a band', 'improvement: comparable tests only'], { hfill: '#3b5870' }) +
  arrow(400, 195, 470, 195) + arrow(830, 195, 900, 195, '') + arrow(1260, 195, 1330, 195) +
  box(40, 350, 530, 220, 'Per-student analysis (get_performance)', ['Accuracy per subject → chapter → topic', 'Weak topic = banded "weak" with enough data', 'get_my_recommendations: teacher-uploaded', 'materials linked to the weak topic/chapter', 'practice questions available in the bank'], { hfill: NAVY }) +
  box(640, 350, 500, 220, 'Close the loop', ['generate_practice_test: random questions from', 'the bank for the weak topic (limit 10/day)', 'create_retest: same questions (comparable)', 'assign_revision: material + note + notification', 'get_improvement: needs 2+ comparable attempts'], { hfill: GOLD }) +
  box(1210, 350, 450, 220, 'Teacher view', ['Class-wide weak chapters', 'Per-student chapter accuracy chart', 'Retest button on any published test', 'Offline paper: marks entry per student', 'Excel export of results'], { hfill: NAVY2 }) +
  arrow(305, 290, 305, 350, '', { dash: true }) + arrow(890, 290, 890, 350, '', { dash: true })];

// ------------------------------------------------------------------ 4. demo vs production
diagrams['demo-vs-production'] = [1700, 700, title('Demo mode vs production: separation', 'Three independent guards keep demo authentication and simulated payments out of production.') +
  box(40, 100, 760, 300, 'Production build  (scripts/build-site.mjs → dist/)', ['vite build (mode "production")', "Alias to the in-browser demo client does NOT exist", 'isDemo = constant false  →  demo branches removed', 'Real Supabase client · real auth · RLS enforced by PostgreSQL', 'Payments: only SQL capture_payment() after verified gateway data', 'scripts/check-no-demo.mjs fails the build if "DemoXXX123",', '"demo_simulate_payment", "DEMO MODE", "__demo*" appear in dist/'], { hfill: NAVY }) +
  box(900, 100, 760, 300, 'Local demo  (npm run demo → vite --mode demo, port 5180)', ['Dev server only: vite build --mode demo THROWS', 'Alias @/lib/supabase → src/demo/client.ts (simulator)', 'Fictional data in browser localStorage; reset button', 'One-click Admin / Teacher / Student logins', 'demo_simulate_payment RPC exists ONLY in the simulator', 'Yellow DEMO MODE banner on every screen'], { hfill: '#8a2d2d', stroke: '#8a2d2d' }) +
  box(40, 450, 1620, 200, 'Public demo preview  (scripts/build-demo-preview.mjs → preview/)  — separate artifact for customers', ['Hash-routed static build, same simulator, requires PUBLIC_DEMO_PREVIEW=yes-labelled-preview to build.', 'Contains no Supabase URL, no keys (checked at build). Lives in preview/ and is NOT copied into dist/ (production).', 'Root 404.html (GitHub Pages only) redirects website "portal/…" links to the preview; build-site.mjs excludes 404.html from production.', 'Delete preview/ and 404.html after customer approval.'], { hfill: GOLD })];

// ------------------------------------------------------------------ 5. deployment pipeline
diagrams['deployment'] = [1700, 560, title('Deployment pipeline', 'GitHub → Cloudflare Pages (static) + Supabase (backend). Nothing here has been run against a live project yet.') +
  box(40, 100, 300, 170, 'GitHub', ['repo: akshayaedu-new', 'dev = integration branch', 'main = production', 'PR dev → main when approved'], { hfill: NAVY2 }) +
  box(420, 100, 340, 170, 'Cloudflare Pages build', ['cd portal && npm ci', 'node scripts/build-site.mjs', 'output dir: dist', 'env: VITE_SUPABASE_URL,', 'VITE_SUPABASE_ANON_KEY, …'], { hfill: NAVY }) +
  box(840, 100, 330, 170, 'Cloudflare Pages site', ['website + /portal/', '_redirects + _headers', 'custom domain + SSL', 'rollback = redeploy previous'], { hfill: NAVY2 }) +
  box(1250, 100, 410, 170, 'Supabase (one-time + per release)', ['supabase link --project-ref <ref>', 'supabase db push (migrations)', 'supabase functions deploy invite-user', 'supabase secrets set …', 'bootstrap_first_admin(email)'], { hfill: GOLD }) +
  arrow(340, 185, 420, 185, 'push') + arrow(760, 185, 840, 185, 'deploy') + arrow(1170, 185, 1250, 185, 'anon key', { dash: true }) +
  box(40, 320, 1620, 190, 'Release checklist', ['1  Run: npm run test:db · npm run test:portal · npm run test:e2e   2  Back up DB (supabase db dump) before any migration   3  Apply migration to a dev project first', '4  Merge dev → main (PR)   5  Cloudflare builds main automatically   6  Smoke-test /, /courses.html, /portal/login, refresh /portal/management', '7  Rollback: Cloudflare → Deployments → previous build (code). Database: forward-fix migration or restore from dump (no automatic down-migrations).'], { hfill: '#3b5870' })];

// ------------------------------------------------------------------ 6. ERD overview (auto from facts) + 7. core ERD
const groups = [
  ['Identity', ['profiles', 'user_roles', 'permissions', 'user_permissions', 'student_profiles', 'teacher_profiles']],
  ['Academic', ['academic_years', 'academic_classes', 'subjects', 'courses', 'chapters', 'topics', 'batches', 'teacher_assignments']],
  ['Commerce', ['enrollments', 'payments', 'payment_events']],
  ['Learning', ['study_materials', 'class_schedules', 'attendance']],
  ['Examination', ['questions', 'question_options', 'question_answer_keys', 'tests', 'test_questions', 'test_assignments', 'test_attempts', 'test_answers', 'offline_marks', 'revision_assignments']],
  ['Operations', ['enquiries', 'announcements', 'notifications', 'audit_logs', 'settings']],
];
const gcol = ['#12324a', '#3b5870', '#8a6d1d', '#2d6a4f', '#8a2d2d', '#5a4a8a'];
{
  const colX = [40, 330, 620, 910, 1200, 1570], bw = 230, bh = 40, gap = 16; const pos = {}; let body = '';
  groups.forEach(([g, ts], gi) => {
    const x = colX[gi]; const h = ts.length * (bh + gap) + 50;
    body += `<rect x="${x - 12}" y="92" width="${bw + 24}" height="${h}" rx="14" fill="${gcol[gi]}" fill-opacity="0.07" stroke="${gcol[gi]}" stroke-opacity="0.5"/>` + T(x, 118, g, { size: 17, w: 800, fill: gcol[gi] });
    ts.forEach((t, i) => { const y = 134 + i * (bh + gap); pos[t] = { x, y, c: gcol[gi] }; });
  });
  let lines = '';
  for (const [t, d] of Object.entries(facts.tables)) for (const fk of d.fks) { const a = pos[t], b = pos[fk.table]; if (!a || !b || t === fk.table) continue;
    const ax = a.x + (b.x >= a.x ? bw : 0), bx = b.x + (b.x >= a.x ? 0 : bw), ay = a.y + bh / 2, by = b.y + bh / 2; const mx = (ax + bx) / 2;
    lines += `<path d="M${ax},${ay} C${mx},${ay} ${mx},${by} ${bx},${by}" fill="none" stroke="${a.c}" stroke-opacity="0.45" stroke-width="1.5"/>`; }
  const boxes = Object.entries(pos).map(([t, p]) => `<rect x="${p.x}" y="${p.y}" width="${bw}" height="${bh}" rx="8" fill="#fff" stroke="${p.c}" stroke-width="2"/>` + T(p.x + 12, p.y + 25, t, { size: 14, w: 700, fill: NAVY2 }) + T(p.x + bw - 10, p.y + 25, `${facts.tables[t].columns}c`, { size: 11, fill: MUTED, anchor: 'end' })).join('');
  const fkTotal = Object.values(facts.tables).reduce((s, t) => s + t.fks.length, 0);
  diagrams['erd-overview'] = [1860, 880, title(`Entity relationship diagram: all ${facts.tableCount} tables`, `Generated from supabase/migrations by scripts/docs/schema-facts.mjs. ${fkTotal} foreign keys drawn (child → parent). "Nc" = number of columns.`) + body + lines + boxes];
}
{ // core ERD with key columns
  const core = {
    profiles: { x: 40, y: 100, c: ['PK id → auth.users', 'email · full_name · phone', 'is_active (deactivation)'] },
    user_roles: { x: 40, y: 290, c: ['PK/FK user_id → profiles', 'role: admin|teacher|staff|student'] },
    student_profiles: { x: 40, y: 450, c: ['PK/FK user_id → profiles', 'student_code · class_id → classes', 'guardian_* · guardian_consent_at'] },
    teacher_profiles: { x: 40, y: 640, c: ['PK/FK user_id → profiles', 'faculty_code · show_publicly'] },
    teacher_assignments: { x: 400, y: 640, c: ['FK teacher_id → teacher_profiles', 'FK course_id  OR  subject_id+class_id'] },
    courses: { x: 760, y: 100, c: ['PK id', 'FK class_id · subject_id · year', 'mode · fee_paise · status', 'max_seats · venue'] },
    batches: { x: 1180, y: 100, c: ['PK id', 'FK course_id', 'name · timings · capacity'] },
    enrollments: { x: 400, y: 290, c: ['PK id · UNIQUE(student, course)', 'FK student_id → student_profiles', 'FK course_id · batch_id', 'status · valid_from/until'] },
    payments: { x: 760, y: 330, c: ['PK id · amount_paise (int)', 'FK enrollment_id · student · course', 'UNIQUE razorpay_order/payment_id', 'one captured per enrolment'] },
    payment_events: { x: 1180, y: 330, c: ['UNIQUE(provider, event_id)', 'FK payment_id · payload (jsonb)'] },
    study_materials: { x: 760, y: 560, c: ['FK course_id · chapter_id · topic_id', 'kind · storage_path (private)', 'status draft|published'] },
    tests: { x: 1180, y: 520, c: ['FK course_id · batch_id', 'delivery online|offline', 'negative_marking · max_attempts', 'results_published · comparison_key'] },
    test_attempts: { x: 1180, y: 740, c: ['FK test_id · student_id', 'expires_at (server) · score', 'one in-progress per student/test'] },
    questions: { x: 760, y: 790, c: ['FK subject/chapter/topic', 'question_options · answer_keys (separate)'] },
  };
  const bw = 330; let body = '', lines = '';
  const dims = (k) => ({ w: bw, h: 34 + 14 + core[k].c.length * 21 + 8 });
  const rel = [['user_roles', 'profiles'], ['student_profiles', 'profiles'], ['teacher_profiles', 'profiles'], ['teacher_assignments', 'teacher_profiles'], ['teacher_assignments', 'courses'], ['enrollments', 'student_profiles'], ['enrollments', 'courses'], ['batches', 'courses'], ['payments', 'enrollments'], ['payment_events', 'payments'], ['study_materials', 'courses'], ['tests', 'courses'], ['test_attempts', 'tests'], ['test_attempts', 'student_profiles'], ['questions', 'courses']];
  const used = {}; for (const [a, b] of rel) { const A = core[a], B = core[b], da = dims(a), db = dims(b); const ax = A.x + (B.x > A.x ? bw : 0), bx = B.x + (B.x > A.x ? 0 : bw); const ay = A.y + da.h / 2, by = B.y + db.h / 2; const same = A.x === B.x; const x1 = same ? A.x + bw : ax, x2 = same ? B.x + bw : bx; const k = (used[b] = (used[b] ?? 0) + 1); const mx = same ? x1 + 25 + 22 * k : (x1 + x2) / 2; lines += `<path d="M${x1},${ay} C${mx},${ay} ${mx},${by} ${x2},${by}" fill="none" stroke="${GOLD}" stroke-width="2.4" marker-end="url(#g)"/>`; }
  for (const [k, v] of Object.entries(core)) body += box(v.x, v.y, bw, dims(k).h, k, v.c, { hfill: NAVY });
  diagrams['erd-core'] = [1620, 960, title('Core relationships (curated view of the real schema)', 'Arrow = foreign key, child → parent. Students and teachers are profiles; access flows through enrolments and teacher assignments.') + lines + body];
}

// ------------------------------------------------------------------ 8. RLS access model
diagrams['access-model'] = [1700, 640, title('Authorisation model (enforced in PostgreSQL, not in the UI)', 'Every helper checks profiles.is_active, so deactivation blocks all data access immediately.') +
  box(40, 100, 380, 230, 'Admin', ['is_admin() → full access', 'Roles/permissions via RPC only', 'Audit log, settings, payments', 'Invites users (Edge Function)'], { hfill: GOLD }) +
  box(470, 100, 380, 230, 'Teacher', ['teaches_course(): assignment row', '  = specific course OR subject+class', 'Own materials / schedules / tests', 'Students of own courses only', 'No payments, settings, other courses'], { hfill: NAVY }) +
  box(900, 100, 380, 230, 'Student', ['is_enrolled(): enrolment active', '  and not past valid_until', 'Own profile, payments, attempts', 'Published materials of own courses', 'No question bank / answer keys'], { hfill: NAVY2 }) +
  box(1330, 100, 330, 230, 'Staff (future, optional)', ['user_permissions codes', 'default: none', 'Backend + tests exist', 'Hidden in UI and demo', 'No screens in this release'], { hfill: '#3b5870' }) +
  box(40, 380, 1620, 200, 'Defence in depth', ['1  Signup trigger: every new auth user = student; role is never read from user metadata', '2  Table privileges revoked for payments, enrollments, user_roles, attempts, answers, audit_logs (writes only via SECURITY DEFINER functions)', '3  RLS enabled on all 35 tables; 80 policies (75 table + 5 storage); execute on functions denied by default and re-granted per function', '4  Storage policies derive the course from the first path segment (<course_id>/file) and call the same helpers', '5  Public website reads only published, safe columns through views (public_course_catalog, …)'], { hfill: NAVY })];

const b = await chromium.launch();
for (const [name, [w, h, body]] of Object.entries(diagrams)) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5 });
  await p.setContent(page(w, h, body)); await p.screenshot({ path: join(out, `${name}.png`) }); await p.close();
  writeFileSync(join(out, `${name}.svg`), page(w, h, body).replace(/^[\s\S]*?(<svg)/, '$1'));
  console.log('wrote', name);
}
await b.close();
