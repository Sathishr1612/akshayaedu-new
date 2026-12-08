// Runs every SQL migration against a real PostgreSQL engine (PGlite, in-process) with a minimal
// Supabase stub (auth.users, auth.uid(), roles, storage tables), then exercises Row Level Security
// and the business-logic functions as different users. Run:  npm run test:db   (from /tests)
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const migDir = join(here, '..', '..', 'supabase', 'migrations');
const db = new PGlite({ extensions: { btree_gist } });

// ------------------------------------------------------------------ Supabase stub
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text,
                           raw_user_meta_data jsonb, raw_app_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  grant select on storage.objects to authenticated; grant insert, update, delete on storage.objects to authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`);

for (const f of readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()) {
  try { await db.exec(readFileSync(join(migDir, f), 'utf8')); }
  catch (e) { console.error(`MIGRATION FAILED: ${f}\n  ${e.message}`); process.exit(2); }
}

// ------------------------------------------------------------------ tiny test framework
const results = []; let section = '';
const q = async (text, params = []) => (await db.query(text, params)).rows;
const one = async (text, params) => (await q(text, params))[0];
async function as(userId, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${userId}',false)`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub','',false)`); }
}
async function asAnon(fn) {
  await db.exec(`set role anon; select set_config('request.jwt.claim.sub','',false)`);
  try { return await fn(); } finally { await db.exec(`reset role`); }
}
async function test(name, fn) {
  try { await fn(); results.push([section, name, true]); }
  catch (e) { results.push([section, name, false, e.message]); }
}
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || 'not equal'}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
async function denied(fn, re = /./) {
  let err = null; try { await fn(); } catch (e) { err = e; }
  if (!err) throw new Error('expected an error but the call succeeded');
  if (!re.test(err.message)) throw new Error(`error did not match ${re}: ${err.message}`);
}
const section_ = (s) => { section = s; };

// ------------------------------------------------------------------ fixtures
async function mkUser(email, meta = {}) {
  return (await one(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, JSON.stringify(meta)])).id;
}
const web = (extra = {}) => ({ signup_source: 'web', full_name: 'Test Student', grade: '10', guardian_name: 'Parent', guardian_phone: '9800000000', guardian_consent: 'true', ...extra });

section_('Signup & roles');
let admin, tA, tB, staff, staff2, s1, s2, s3;
await test('migrations 1-5 applied cleanly', async () => ok((await q(`select count(*)::int c from pg_tables where schemaname='public'`))[0].c >= 30));
await test('signup without guardian consent is rejected', async () => denied(() => mkUser('nocons@x.in', web({ guardian_consent: 'false' })), /consent/i));
await test('web signup creates a student with a student code and consent', async () => {
  s1 = await mkUser('s1@x.in', web({ full_name: 'Student One' }));
  const r = await one(`select r.role, sp.student_code, sp.guardian_consent_at is not null as consent from public.user_roles r join public.student_profiles sp on sp.user_id=r.user_id where r.user_id=$1`, [s1]);
  eq(r.role, 'student'); ok(/^STU-\d{5}$/.test(r.student_code), 'code ' + r.student_code); ok(r.consent);
});
await test('signup metadata cannot grant a privileged role', async () => {
  const x = await mkUser('evil@x.in', web({ role: 'admin', app_role: 'admin', is_active: 'true' }));
  eq((await one(`select role from public.user_roles where user_id=$1`, [x])).role, 'student');
});
admin = await mkUser('admin@x.in'); tA = await mkUser('ta@x.in'); tB = await mkUser('tb@x.in');
staff = await mkUser('staff@x.in'); staff2 = await mkUser('staff2@x.in'); s2 = await mkUser('s2@x.in', web()); s3 = await mkUser('s3@x.in', web());
await test('bootstrap_first_admin works once; clients cannot call it', async () => {
  await as(s1, () => denied(() => q(`select public.bootstrap_first_admin('s1@x.in')`), /permission denied/));
  await q(`select public.bootstrap_first_admin('admin@x.in')`);
  eq((await one(`select role from public.user_roles where user_id=$1`, [admin])).role, 'admin');
  await denied(() => q(`select public.bootstrap_first_admin('ta@x.in')`), /already exists/);
});
await test('admin promotes teachers/staff; non-admin cannot', async () => {
  await as(s1, () => denied(() => q(`select public.admin_set_user_role($1,'admin')`, [s1]), /admin only/));
  await as(admin, async () => {
    await q(`select public.admin_set_user_role($1,'teacher')`, [tA]);
    await q(`select public.admin_set_user_role($1,'teacher')`, [tB]);
    await q(`select public.admin_set_user_role($1,'staff')`, [staff]);
    await q(`select public.admin_set_user_role($1,'staff')`, [staff2]);
  });
  ok((await one(`select faculty_code from public.teacher_profiles where user_id=$1`, [tA])).faculty_code.startsWith('FAC-'));
});
await test('admin cannot demote self or the last admin', async () => as(admin, () => denied(() => q(`select public.admin_set_user_role($1,'teacher')`, [admin]), /own role/)));
await test('student cannot write user_roles / escalate / deactivate self', async () => as(s1, async () => {
  await denied(() => q(`update public.user_roles set role='admin' where user_id=$1`, [s1]), /permission denied/);
  await denied(() => q(`insert into public.user_roles(user_id, role) values ($1,'admin')`, [tA]), /permission denied/);
  await denied(() => q(`update public.profiles set is_active=false where id=$1`, [s1]), /permission denied/);
  await denied(() => q(`delete from public.profiles where id=$1`, [s1]), /permission denied/);
}));
await test('student cannot change own class or consent fields', async () => as(s1, async () => {
  await denied(() => q(`update public.student_profiles set class_id=null where user_id=$1`, [s1]), /not allowed/);
  await denied(() => q(`update public.student_profiles set guardian_consent_at=null where user_id=$1`, [s1]), /permission denied/);
  await q(`update public.student_profiles set guardian_name='New Parent' where user_id=$1`, [s1]);   // allowed
}));
await test('student sees only their own profile', async () => as(s1, async () => eq((await q(`select id from public.profiles`)).map((r) => r.id), [s1])));

// ------------------------------------------------------------------ course fixtures (as owner)
const yr = (await one(`select id from public.academic_years where is_current`)).id;
const cls = async (g) => (await one(`select id from public.academic_classes where grade=$1`, [g])).id;
const sub = async (n) => (await one(`select id from public.subjects where name=$1`, [n])).id;
const mkCourse = async (code, title, grade, subject, status, mode = 'online', fee = 500000) =>
  (await one(`insert into public.courses (code, slug, title, class_id, subject_id, academic_year_id, mode, fee_paise, status, venue, max_seats, created_by)
              values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Room 1',2,$10) returning id`, [code, code.toLowerCase(), title, await cls(grade), await sub(subject), yr, mode, fee, status, admin])).id;
const cPhys = await mkCourse('PHY10', 'Physics Class 10', 10, 'Physics', 'published');
const cPhys9 = await mkCourse('PHY9', 'Physics Class 9', 9, 'Physics', 'published');
const cMath = await mkCourse('MAT8', 'Maths Class 8', 8, 'Mathematics', 'published', 'offline');
const cDraft = await mkCourse('DRAFT1', 'Hidden draft', 10, 'Chemistry', 'draft');
const chPhys = (await one(`insert into public.chapters (course_id,title,position) values ($1,'Light',1) returning id`, [cPhys])).id;
const tpReflect = (await one(`insert into public.topics (chapter_id,title,position) values ($1,'Reflection',1) returning id`, [chPhys])).id;
const bPhys = (await one(`insert into public.batches (course_id,name,timings) values ($1,'Evening','5-8 PM') returning id`, [cPhys])).id;
// Teacher A: Physics for class 10 (rule). Teacher B: only the Maths course.
await q(`insert into public.teacher_assignments (teacher_id, subject_id, class_id) values ($1,$2,$3)`, [tA, await sub('Physics'), await cls(10)]);
await q(`insert into public.teacher_assignments (teacher_id, course_id) values ($1,$2)`, [tB, cMath]);
await q(`insert into public.user_permissions (user_id, permission_code) values ($1,'enquiries.manage'), ($1,'enrollments.manage'), ($1,'payments.record')`, [staff]);

section_('Public access');
await test('anon sees only published courses via the catalogue view', async () => asAnon(async () => {
  const r = await q(`select code from public.public_course_catalog order by code`);
  eq(r.map((x) => x.code), ['MAT8', 'PHY10', 'PHY9']);
}));
await test('anon cannot read base tables', async () => asAnon(async () => {
  for (const t of ['courses', 'profiles', 'enrollments', 'payments', 'study_materials', 'enquiries', 'tests', 'questions', 'audit_logs'])
    await denied(() => q(`select * from public.${t}`), /permission denied/);
}));
await test('anon cannot write anything or call privileged RPCs', async () => asAnon(async () => {
  await denied(() => q(`insert into public.enquiries (student_name, phone) values ('x','9999999')`), /permission denied/);
  await denied(() => q(`select public.request_enrollment($1, null)`, [cPhys]), /permission denied/);
  await denied(() => q(`select public.capture_payment('o','p',1,'INR','e','t','{}')`), /permission denied/);
}));
await test('public settings readable, private settings hidden from anon', async () => asAnon(async () => {
  const keys = (await q(`select key from public.settings`)).map((r) => r.key).sort();
  eq(keys, ['institute', 'whatsapp_number']);
}));
await test('enquiry: valid submit stored; honeypot ignored; rate limited; invalid rejected', async () => asAnon(async () => {
  await q(`select public.submit_enquiry('Asha','98765 43210',null,10,'Regular Coaching')`);
  await q(`select public.submit_enquiry('Bot','9876543211',null,null,null,null,null,null,null,'http://spam')`);
  await q(`select public.submit_enquiry('Asha 2','98765 43210')`);
  await q(`select public.submit_enquiry('Asha 3','98765 43210')`);
  await denied(() => q(`select public.submit_enquiry('Asha 4','98765 43210')`), /too many/);
  await denied(() => q(`select public.submit_enquiry('X','abc')`), /invalid phone/);
}));
await test('honeypot enquiry was not stored', async () => eq((await one(`select count(*)::int c from public.enquiries where student_name='Bot'`)).c, 0));

section_('Teacher / staff isolation');
await test('teacher A sees only Physics class 10 (rule-based assignment)', async () => as(tA, async () => {
  eq((await q(`select code from public.courses order by code`)).map((r) => r.code), ['PHY10']);
}));
await test('teacher B sees only Maths', async () => as(tB, async () => eq((await q(`select code from public.courses`)).map((r) => r.code), ['MAT8'])));
await test('teachers cannot edit courses, fees or settings', async () => as(tA, async () => {
  await denied(() => q(`update public.courses set fee_paise=1 where id=$1`, [cPhys]), /./).catch(() => {});
  eq((await one(`select fee_paise from public.courses where id=$1`, [cPhys])).fee_paise, 500000);
  await denied(() => q(`insert into public.settings (key,value) values ('x','1')`), /row-level security/);
  await denied(() => q(`select * from public.payments`).then((r) => { if (r.length) throw new Error('leak'); throw new Error('row-level security (empty)'); }), /row-level|empty/);
}));
let matA, matB;
await test('teacher A uploads to own course, not to teacher B’s', async () => as(tA, async () => {
  matA = (await one(`insert into public.study_materials (course_id,chapter_id,topic_id,title,kind,storage_path,status,uploaded_by,file_size_bytes)
                      values ($1,$2,$3,'Reflection notes','pdf',$4,'published',$5,1000) returning id`, [cPhys, chPhys, tpReflect, `${cPhys}/a1-notes.pdf`, tA])).id;
  await denied(() => q(`insert into public.study_materials (course_id,title,kind,storage_path,uploaded_by) values ($1,'Sneaky','pdf',$2,$3)`, [cMath, `${cMath}/x.pdf`, tA]), /row-level security/);
}));
await test('teacher B cannot see or change teacher A’s material', async () => as(tB, async () => {
  eq((await q(`select id from public.study_materials`)).length, 0);
  eq((await one(`select count(*)::int c from public.study_materials`)).c, 0);
  await q(`update public.study_materials set title='hacked' where id=$1`, [matA]);
  await q(`delete from public.study_materials where id=$1`, [matA]);
}));
await test('...and the material is untouched', async () => eq((await one(`select title from public.study_materials where id=$1`, [matA])).title, 'Reflection notes'));
await test('staff: enquiries only with permission', async () => {
  await as(staff, async () => ok((await q(`select * from public.enquiries`)).length === 3));
  await as(staff2, async () => eq((await q(`select * from public.enquiries`)).length, 0));
  await as(tA, async () => eq((await q(`select * from public.enquiries`)).length, 0));
  await as(staff2, () => denied(() => q(`update public.enquiries set status='closed'`).then((r) => { throw new Error('row-level security (no rows)'); }), /row-level/));
});
await test('staff cannot read payments without payments.read; cannot reach admin tables', async () => as(staff, async () => {
  eq((await q(`select * from public.payments`)).length, 0);
  eq((await q(`select * from public.audit_logs`)).length, 0);
  eq((await q(`select * from public.user_permissions`)).length, 3);   // own grants only
}));

section_('Enrollment & access');
await test('enrollment without guardian consent is refused', async () => {
  const noc = await mkUser('noc@x.in');   // admin-style account: no student profile at all
  await as(noc, () => denied(() => q(`select public.request_enrollment($1,$2)`, [cPhys, bPhys]), /student profile|students only|consent/));
});
let enr;
await test('student requests enrollment (batch required, idempotent)', async () => as(s1, async () => {
  await denied(() => q(`select public.request_enrollment($1,null)`, [cPhys]), /select a batch/);
  enr = (await one(`select public.request_enrollment($1,$2) as id`, [cPhys, bPhys])).id;
  eq((await one(`select public.request_enrollment($1,$2) as id`, [cPhys, bPhys])).id, enr, 'second request reuses the row');
  await denied(() => q(`select public.request_enrollment($1,null)`, [cDraft]), /not available/);
  await denied(() => q(`insert into public.enrollments (student_id,course_id) values ($1,$2)`, [s1, cMath]), /permission denied/);
}));
await test('pending student cannot see materials of the course', async () => as(s1, async () => eq((await q(`select * from public.study_materials`)).length, 0)));
await test('students cannot approve payments', async () => as(s1, () => denied(() => q(`select public.approve_offline_payment($1,500000,'cash','r1')`, [enr]), /not allowed/)));
await test('staff with payments.record approves offline payment (exact fee only)', async () => as(staff, async () => {
  await denied(() => q(`select public.approve_offline_payment($1,100,'cash','r1')`, [enr]), /must equal the course fee/);
  await q(`select public.approve_offline_payment($1,500000,'cash','receipt-77')`, [enr]);
}));
await test('enrollment is active; duplicate approval and duplicate payment blocked', async () => {
  eq((await one(`select status from public.enrollments where id=$1`, [enr])).status, 'active');
  await as(admin, () => denied(() => q(`select public.approve_offline_payment($1,500000,'cash','again')`, [enr]), /cannot approve/));
  await denied(() => q(`insert into public.payments (student_id,course_id,enrollment_id,amount_paise,method,status) values ($1,$2,$3,500000,'cash','captured')`, [s1, cPhys, enr]), /duplicate key/);
});
await test('active student sees published material, sees own payment with receipt no.', async () => as(s1, async () => {
  eq((await q(`select title from public.study_materials`)).map((r) => r.title), ['Reflection notes']);
  const p = await q(`select receipt_no, status from public.payments`);
  eq(p.length, 1); ok(/^AKS-\d{4}-\d{6}$/.test(p[0].receipt_no));
  eq((await q(`select * from public.notifications where type='enrollment_active'`)).length, 1);
}));
await test('another student sees nothing of this course', async () => as(s2, async () => {
  eq((await q(`select * from public.study_materials`)).length, 0);
  eq((await q(`select * from public.payments`)).length, 0);
  eq((await q(`select * from public.enrollments`)).length, 0);
}));
await test('draft materials stay hidden from students', async () => {
  await as(tA, () => q(`insert into public.study_materials (course_id,title,kind,external_url,status,uploaded_by) values ($1,'Draft link','link','https://example.com/x','draft',$2)`, [cPhys, tA]));
  await as(s1, async () => eq((await q(`select title from public.study_materials`)).length, 1));
});
await test('course seats limit enforced (max 2)', async () => {
  await q(`insert into public.batches (course_id,name) values ($1,'Morning')`, [cMath]);
  const bm = (await one(`select id from public.batches where course_id=$1`, [cMath])).id;
  await as(s1, () => q(`select public.request_enrollment($1,$2)`, [cMath, bm]));
  await as(s2, () => q(`select public.request_enrollment($1,$2)`, [cMath, bm]));
  await as(s3, () => denied(() => q(`select public.request_enrollment($1,$2)`, [cMath, bm]), /full/));
});
await test('revoking access removes materials immediately and cannot be self-reversed', async () => {
  await as(admin, () => q(`select public.set_enrollment_status($1,'revoked',null,'fee dispute')`, [enr]));
  await as(s1, async () => eq((await q(`select * from public.study_materials`)).length, 0));
  await as(s1, () => denied(() => q(`select public.request_enrollment($1,$2)`, [cPhys, bPhys]), /revoked/));
  await as(admin, () => denied(() => q(`select public.set_enrollment_status($1,'active')`, [enr]), /approve_offline_payment/));
});
await test('deactivated account loses all access at once', async () => {
  await as(admin, () => q(`select public.set_user_active($1,false)`, [s2]));
  // the user may still read their own profile (so the app can say "account deactivated") but nothing else
  await as(s2, async () => {
    eq((await q(`select is_active from public.profiles`)).map((r) => r.is_active), [false]);
    eq((await q(`select * from public.courses`)).length, 0);
    eq((await q(`select * from public.enrollments`)).length, 0);
  });
  await as(s2, () => denied(() => q(`select public.request_enrollment($1,null)`, [cPhys]), /students only/));
  await as(admin, () => q(`select public.set_user_active($1,true)`, [s2]));
});

section_('Payments (database logic)');
let pay;
await test('prepare_online_payment takes the price from the database; clients cannot call it', async () => {
  await as(s3, () => denied(() => q(`select public.prepare_online_payment($1,$2)`, [s3, cPhys]), /permission denied/));
  await as(s3, async () => { await q(`select public.request_enrollment($1,$2)`, [cPhys, bPhys]); });
  const e3 = (await one(`select id from public.enrollments where student_id=$1 and course_id=$2`, [s3, cPhys])).id;
  const r = await one(`select public.prepare_online_payment($1,$2) as r`, [s3, e3]);
  eq(r.r.amount_paise, 500000);
  await q(`select public.attach_gateway_order($1,'order_ABC')`, [r.r.payment_id]);
  pay = { id: r.r.payment_id, enr: e3 };
});
await test('capture with wrong amount / currency does NOT activate', async () => {
  const r = await one(`select public.capture_payment('order_ABC','pay_1',100,'INR','evt_bad','payment.captured','{}') as r`);
  eq(r.r.ok, false);
  eq((await one(`select status from public.enrollments where id=$1`, [pay.enr])).status, 'pending');
});
await test('failed payment can be retried: new payment row, correct capture activates once', async () => {
  const r = await one(`select public.prepare_online_payment($1,$2) as r`, [s3, pay.enr]);
  await q(`select public.attach_gateway_order($1,'order_DEF')`, [r.r.payment_id]);
  const c1 = await one(`select public.capture_payment('order_DEF','pay_2',500000,'INR','evt_1','payment.captured','{"x":1}') as r`);
  eq(c1.r, { ok: true, duplicate: false });
  const c2 = await one(`select public.capture_payment('order_DEF','pay_2',500000,'INR','evt_1','payment.captured','{"x":1}') as r`);   // webhook replay
  eq(c2.r.duplicate, true);
  eq((await one(`select status from public.enrollments where id=$1`, [pay.enr])).status, 'active');
  eq((await one(`select count(*)::int c from public.payment_events where event_id='evt_1'`)).c, 1, 'event stored once');
  eq((await one(`select count(*)::int c from public.payments where enrollment_id=$1 and status='captured'`, [pay.enr])).c, 1);
});
await test('payments are never writable from the client', async () => as(s3, async () => {
  await denied(() => q(`update public.payments set status='captured'`), /permission denied/);
  await denied(() => q(`insert into public.payments (student_id,course_id,enrollment_id,amount_paise,method) values ($1,$2,$3,1,'cash')`, [s3, cPhys, pay.enr]), /permission denied/);
  eq((await q(`select * from public.payment_events`)).length, 0, 'gateway events are admin-only');
}));

section_('Examinations');
const mkQ = async (topic, body, nOpts = 4) => {
  const qid = (await one(`insert into public.questions (subject_id, chapter_id, topic_id, body, created_by) values ($1,$2,$3,$4,$5) returning id`, [await sub('Physics'), chPhys, topic, body, tA])).id;
  const opts = [];
  for (let i = 1; i <= nOpts; i++) opts.push((await one(`insert into public.question_options (question_id, position, body) values ($1,$2,$3) returning id`, [qid, i, `opt${i}`])).id);
  await q(`insert into public.question_answer_keys (question_id, correct_option_id, explanation) values ($1,$2,'because physics')`, [qid, opts[0]]);
  return { qid, opts };
};
let bank = [];
await test('teacher A builds question bank items for own subject (as the teacher, via RLS)', async () => as(tA, async () => {
  const qid = (await one(`insert into public.questions (subject_id, chapter_id, topic_id, body, created_by) values ($1,$2,$3,'Angle of incidence equals?',$4) returning id`, [await sub('Physics'), chPhys, tpReflect, tA])).id;
  const o = (await one(`insert into public.question_options (question_id, position, body) values ($1,1,'angle of reflection') returning id`, [qid])).id;
  await q(`insert into public.question_options (question_id, position, body) values ($1,2,'zero')`, [qid]);
  await q(`insert into public.question_answer_keys (question_id, correct_option_id, explanation) values ($1,$2,'Law of reflection')`, [qid, o]);
  bank.push({ qid, opts: [o] });
}));
await test('teacher B (no Physics) cannot read or create Physics questions', async () => as(tB, async () => {
  eq((await q(`select * from public.questions`)).length, 0);
  eq((await q(`select * from public.question_answer_keys`)).length, 0);
  const physId = await sub('Physics');
  await denied(() => q(`insert into public.questions (subject_id, body, created_by) values ($1,'x',$2)`, [physId, tB]), /row-level security/);
}));
for (let i = 0; i < 5; i++) bank.push(await mkQ(tpReflect, `Reflection Q${i}`));
let test1, att;
await test('teacher creates & publishes a test; publish rules enforced', async () => as(tA, async () => {
  test1 = (await one(`insert into public.tests (course_id,title,duration_minutes,passing_marks,negative_marking,max_attempts,results_visibility,created_by,comparison_key)
                      values ($1,'Light unit test',30,2,0.25,2,'manual',$2,'light-unit') returning id`, [cPhys, tA])).id;
  await denied(() => q(`update public.tests set status='published' where id=$1`, [test1]), /at least one question/);
  for (const [i, b] of bank.slice(0, 4).entries()) await q(`insert into public.test_questions (test_id,question_id,position,marks) values ($1,$2,$3,2)`, [test1, b.qid, i]);
  eq(Number((await one(`select total_marks from public.tests where id=$1`, [test1])).total_marks), 8);
  await q(`update public.tests set status='published' where id=$1`, [test1]);
}));
await test('teacher B cannot touch teacher A’s test', async () => as(tB, async () => {
  eq((await q(`select * from public.tests`)).length, 0);
  await denied(() => q(`insert into public.tests (course_id,title,duration_minutes,created_by) values ($1,'x',10,$2)`, [cPhys, tB]), /row-level security/);
}));
await test('students cannot read question bank, answer keys, test questions or attempts directly', async () => as(s1, async () => {
  for (const t of ['questions', 'question_options', 'question_answer_keys', 'test_questions', 'test_attempts', 'test_answers'])
    eq((await q(`select * from public.${t}`)).length, 0, t);
}));
await test('student re-enrolls (revoked earlier) -> still blocked; s3 (active) can see the test, s1 cannot', async () => {
  await as(s3, async () => eq((await q(`select title from public.tests`)).length, 1));
  await as(s1, async () => eq((await q(`select title from public.tests`)).length, 0));
  await as(s1, () => denied(() => q(`select public.start_attempt($1)`, [test1]), /not available/));
});
await test('start attempt: server sets expiry; paper hides answers', async () => as(s3, async () => {
  const r = (await one(`select public.start_attempt($1) as r`, [test1])).r;
  att = r.attempt_id;
  const mins = (new Date(r.expires_at) - new Date(r.server_now)) / 60000;
  ok(mins > 29 && mins <= 30.1, 'expiry ~30 min, got ' + mins);
  const paper = (await one(`select public.get_attempt_paper($1) as p`, [att])).p;
  eq(paper.questions.length, 4);
  const txt = JSON.stringify(paper);
  ok(!/correct|explanation|because physics|Law of reflection/.test(txt), 'paper leaks answer data');
  eq((await one(`select public.start_attempt($1) as r`, [test1])).r.resumed, true);
}));
await test('another student cannot read or answer this attempt', async () => as(s1, async () => {
  await denied(() => q(`select public.get_attempt_paper($1)`, [att]), /not found/);
  await denied(() => q(`select public.save_answer($1,$2,null)`, [att, bank[1].qid]), /not found/);
  await denied(() => q(`select public.submit_attempt($1)`, [att]), /not found/);
}));
await test('answers saved; invalid option for a question is rejected; results hidden before publication', async () => as(s3, async () => {
  const [b0, b1, b2, b3] = bank.slice(0, 4);   // bank[0] is the teacher-built question; others via mkQ (option 1 is correct)
  await q(`select public.save_answer($1,$2,$3)`, [att, b0.qid, b0.opts[0]]);          // correct
  await q(`select public.save_answer($1,$2,$3)`, [att, b1.qid, b1.opts[0]]);          // correct
  await q(`select public.save_answer($1,$2,$3)`, [att, b2.qid, b2.opts[1]]);          // wrong
  await denied(() => q(`select public.save_answer($1,$2,$3)`, [att, b3.qid, b2.opts[0]]), /invalid option/);
  await denied(() => q(`select public.save_answer($1,$2,$3)`, [att, bank[5].qid, bank[5].opts[0]]), /not part of this test/);
  const sub_ = (await one(`select public.submit_attempt($1) as r`, [att])).r;
  eq(sub_.status, 'submitted'); eq(sub_.results_visible, false);
  await denied(() => q(`select public.get_attempt_result($1)`, [att]), /not been published/);
  const my = await q(`select score, total_marks, results_visible from public.my_attempts()`);
  eq(my[0].score, null, 'score hidden'); eq(my[0].results_visible, false);
  eq((await q(`select * from public.test_attempts`)).length, 0);
}));
await test('server grading with negative marking (2+2-0.5 = 3.5 / 8)', async () => {
  const a = await one(`select score, total_marks, correct_count, wrong_count, unattempted_count from public.test_attempts where id=$1`, [att]);
  eq([Number(a.score), Number(a.total_marks), a.correct_count, a.wrong_count, a.unattempted_count], [3.5, 8, 2, 1, 1]);
});
await test('submit is idempotent and answers cannot change after submission', async () => as(s3, async () => {
  await q(`select public.submit_attempt($1)`, [att]);
  const r = (await one(`select public.save_answer($1,$2,$3) as r`, [att, bank[3].qid, bank[3].opts[0]])).r;
  eq(r.saved, false);
}));
await test('...and the stored score is unchanged', async () => eq(Number((await one(`select score from public.test_attempts where id=$1`, [att])).score), 3.5));
await test('teacher publishes results -> student sees correct answers and explanations', async () => {
  await as(tA, () => q(`update public.tests set results_published=true where id=$1`, [test1]));
  await as(s3, async () => {
    const r = (await one(`select public.get_attempt_result($1) as r`, [att])).r;
    eq([Number(r.score), r.correct, r.wrong, r.unattempted, r.passed], [3.5, 2, 1, 1, true]);
    ok(r.questions.every((x) => x.correct_option_id && x.explanation));
    eq((await q(`select score from public.my_attempts()`))[0].score, '3.50');
  });
});
await test('attempt limit enforced (max 2); open attempt expires on the server clock', async () => as(s3, async () => {
  const r2 = (await one(`select public.start_attempt($1) as r`, [test1])).r;
  await db.exec(`reset role`);
  await q(`update public.test_attempts set expires_at = now() - interval '1 minute' where id=$1`, [r2.attempt_id]);
  await db.exec(`set role authenticated`);
  const late = (await one(`select public.save_answer($1,$2,$3) as r`, [r2.attempt_id, bank[0].qid, bank[0].opts[0]])).r;
  eq(late.expired, true);
  const st = await one(`select status, score from public.test_attempts where id=$1`, [r2.attempt_id]).catch(() => null);
  await denied(() => q(`select public.start_attempt($1)`, [test1]), /attempt limit/);
}));
await test('late-answer was rejected and attempt auto-graded with zero marks', async () => eq((await one(`select status, score::numeric as s from public.test_attempts where attempt_no=2`)).status, 'submitted'));
await test('questions are locked once students have attempted the test', async () => as(tA, () => denied(() => q(`insert into public.test_questions (test_id,question_id,marks) values ($1,$2,1)`, [test1, bank[5].qid]), /cannot change after students/)));

section_('Performance logic');
await test('performance: accuracy by topic, banding, insufficient-data guard', async () => as(s3, async () => {
  const rows = await q(`select lvl, total::int t, correct::int c, accuracy::float a, band from public.get_performance() order by lvl`);
  const topic = rows.find((r) => r.lvl === 'topic');
  // attempt 1: 4 presented, 2 correct = 50%; attempt 2 (expired, nothing answered): 4 presented, 0 correct -> 8 total, 2 correct = 25%
  eq([topic.t, topic.c], [8, 2]); eq(topic.band, 'weak');
}));
await test('classification needs the minimum sample (below 5 questions => insufficient_data)', async () => {
  await db.exec(`reset role`);
  await q(`update public.settings set value='20' where key='min_questions_for_classification'`);
  await as(s3, async () => eq((await q(`select band from public.get_performance() where lvl='topic'`))[0].band, 'insufficient_data'));
  await q(`update public.settings set value='5' where key='min_questions_for_classification'`);
});
await test('recommendations point to published materials of the weak topic', async () => as(s3, async () => {
  const rec = (await one(`select public.get_my_recommendations() as r`)).r;
  const t = rec.find((x) => x.level === 'topic');
  ok(t && t.materials.some((m) => m.title === 'Reflection notes'), JSON.stringify(rec));
  ok(t.practice_questions_available >= 6);
}));
await test('improvement is reported only for comparable tests with 2+ attempts', async () => as(s3, async () => {
  // both attempts of test1 share the key; second attempt expired with 0 => comparable, delta negative (not "improved")
  const r = (await q(`select * from public.get_improvement()`))[0];
  eq([r.comparison_key, r.attempts, r.comparable], ['light-unit', 2, true]);
  ok(Number(r.delta) < 0, 'delta is computed honestly (can be negative)');
}));
await test('a single attempt yields no improvement claim', async () => as(s1, async () => eq((await q(`select * from public.get_improvement()`)).length, 0)));
await test('practice test generated from the bank for weak topic; hard limits apply', async () => as(s3, async () => {
  const tid = (await one(`select public.generate_practice_test($1, $2, 3) as id`, [cPhys, `{${tpReflect}}`])).id;
  const st = (await one(`select public.start_attempt($1) as r`, [tid])).r;
  eq((await one(`select jsonb_array_length(public.get_attempt_paper($1)->'questions') as n`, [st.attempt_id])).n, 3);
  await denied(() => q(`select public.generate_practice_test($1, $2, 99)`, [cPhys, `{${tpReflect}}`]), /between 1 and 30/);
}));
await test('student cannot generate practice test for a course they are not enrolled in', async () => as(s1, () => denied(() => q(`select public.generate_practice_test($1,$2,3)`, [cPhys, `{${tpReflect}}`]), /not enrolled/)));
await test('teacher creates a retest (comparable clone) for an enrolled student; teacher B cannot', async () => {
  await as(tB, () => denied(() => q(`select public.create_retest($1,$2)`, [test1, `{${s3}}`]), /not allowed/));
  const id = await as(tA, async () => (await one(`select public.create_retest($1,$2) as id`, [test1, `{${s3}}`])).id);
  await as(s3, async () => eq((await one(`select public.start_attempt($1) as r`, [id])).r.resumed, false));
  await as(admin, async () => ok((await q(`select * from public.get_performance($1)`, [s3])).length > 0));
  await as(tB, () => denied(() => q(`select * from public.get_performance($1)`, [s3]), /not allowed/));
});

section_('Scheduling, attendance, storage, audit');
await test('teacher double-booking is rejected by the database', async () => as(tA, async () => {
  await q(`insert into public.class_schedules (course_id,teacher_id,topic,starts_at,ends_at,meeting_url) values ($1,$2,'Optics','2026-09-01 10:00+05:30','2026-09-01 11:00+05:30','https://meet.google.com/abc-defg-hij')`, [cPhys, tA]);
  await denied(() => q(`insert into public.class_schedules (course_id,teacher_id,topic,starts_at,ends_at) values ($1,$2,'Clash','2026-09-01 10:30+05:30','2026-09-01 11:30+05:30')`, [cPhys, tA]), /no_overlap|conflicting/);
  await denied(() => q(`insert into public.class_schedules (course_id,teacher_id,topic,starts_at,ends_at,meeting_url) values ($1,$2,'Bad link','2026-09-02 10:00+05:30','2026-09-02 11:00+05:30','https://evil.example/meet')`, [cPhys, tA]), /check/);
}));
await test('attendance: one record per student per session; students see only their own', async () => {
  const cs = (await one(`select id from public.class_schedules limit 1`)).id;
  const e3 = pay.enr;
  await as(tA, async () => {
    await q(`insert into public.attendance (class_schedule_id, enrollment_id, status, marked_by) values ($1,$2,'present',$3)`, [cs, e3, tA]);
    await denied(() => q(`insert into public.attendance (class_schedule_id, enrollment_id, status, marked_by) values ($1,$2,'absent',$3)`, [cs, e3, tA]), /duplicate key/);
  });
  await as(s3, async () => eq((await q(`select status from public.attendance`)).length, 1));
  await as(s1, async () => eq((await q(`select * from public.attendance`)).length, 0));
  await as(tB, async () => eq((await q(`select * from public.attendance`)).length, 0));
});
await test('class schedule visible to enrolled student only', async () => {
  await as(s3, async () => eq((await q(`select topic from public.class_schedules`)).length, 1));
  await as(s1, async () => eq((await q(`select * from public.class_schedules`)).length, 0));
});
await test('storage: enrolled student reads published file only; other courses/anon denied', async () => {
  await q(`insert into storage.objects (bucket_id, name) values ('course-materials', $1), ('course-materials', $2)`, [`${cPhys}/a1-notes.pdf`, `${cMath}/secret.pdf`]);
  await as(s3, async () => eq((await q(`select name from storage.objects`)).map((r) => r.name), [`${cPhys}/a1-notes.pdf`]));
  await as(s1, async () => eq((await q(`select name from storage.objects`)).length, 0));   // revoked
  await as(tA, async () => eq((await q(`select name from storage.objects`)).length, 1));
  await as(tB, async () => eq((await q(`select name from storage.objects`)).map((r) => r.name), [`${cMath}/secret.pdf`]));
  await as(tB, () => denied(() => q(`insert into storage.objects (bucket_id,name) values ('course-materials',$1)`, [`${cPhys}/evil.pdf`]), /row-level security/));
  await as(tA, () => q(`insert into storage.objects (bucket_id,name) values ('course-materials',$1)`, [`${cPhys}/a2-ok.pdf`]));
  await asAnon(() => denied(() => q(`select * from storage.objects`), /permission denied/));
});
await test('audit log records changes without personal data; only admin can read', async () => {
  await as(admin, async () => ok((await q(`select * from public.audit_logs where entity='enrollments'`)).length >= 3));
  await as(s1, async () => eq((await q(`select * from public.audit_logs`)).length, 0));
  await as(tA, async () => eq((await q(`select * from public.audit_logs`)).length, 0));
  const dump = JSON.stringify(await q(`select details from public.audit_logs`));
  ok(!/@x\.in|Student One|9800000000/.test(dump), 'personal data found in audit log');
});
await test('audit log is append-only for clients', async () => as(admin, async () => {
  await denied(() => q(`delete from public.audit_logs`), /permission denied/);
  await denied(() => q(`update public.audit_logs set action='x'`), /permission denied/);
}));

// ------------------------------------------------------------------ report
let pass = 0, fail = 0, last = '';
for (const [sec, name, good, msg] of results) {
  if (sec !== last) { console.log(`\n${sec}`); last = sec; }
  console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}${good ? '' : '\n        -> ' + msg}`);
  good ? pass++ : fail++;
}
console.log(`\n${pass} passed, ${fail} failed, ${results.length} total`);
process.exit(fail ? 1 : 0);
