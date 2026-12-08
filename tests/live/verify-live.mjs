// Verifies REAL Supabase behaviour (auth, RLS, storage, signed URLs) against a DEVELOPMENT project.
// NOT YET RUN: needs credentials. Usage (from /tests):
//   1. create tests/live/.env.local (git-ignored) with:
//        SUPABASE_URL=https://<ref>.supabase.co
//        SUPABASE_ANON_KEY=...            SUPABASE_SERVICE_ROLE_KEY=...
//        CONFIRM_PROJECT_REF=<ref>        # must equal the ref in SUPABASE_URL (guards against the wrong project)
//        TARGET_ENV=development           # refuses anything else
//   2. node live/verify-live.mjs
// It creates throw-away users (…@akshaya-live-test.invalid) and deletes/deactivates them afterwards.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const envFile = join(dirname(fileURLToPath(import.meta.url)), '.env.local');
if (existsSync(envFile)) for (const l of readFileSync(envFile, 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2]; }
const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service, CONFIRM_PROJECT_REF: ref, TARGET_ENV } = process.env;
if (!url || !anon || !service) { console.error('Missing SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY'); process.exit(2); }
if (TARGET_ENV !== 'development') { console.error('Refusing to run: TARGET_ENV must be "development"'); process.exit(2); }
if (new URL(url).hostname.split('.')[0] !== ref) { console.error(`Refusing to run: CONFIRM_PROJECT_REF (${ref}) does not match ${url}`); process.exit(2); }
console.log('Target project:', url);

const mk = (key) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = mk(service), anonClient = mk(anon);
const results = []; const t = async (name, fn) => { try { await fn(); results.push([name, true]); } catch (e) { results.push([name, false, e.message]); } };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const stamp = Date.now(); const pw = 'Test-Password-12345';
const email = (n) => `${n}-${stamp}@akshaya-live-test.invalid`;
const made = [];

async function signedInClient(addr) {
  const c = mk(anon); const { error } = await c.auth.signInWithPassword({ email: addr, password: pw }); if (error) throw error; return c;
}
async function makeUser(name, meta = {}) {
  const { data, error } = await admin.auth.admin.createUser({ email: email(name), password: pw, email_confirm: true, user_metadata: meta });
  if (error) throw error; made.push(data.user.id); return { id: data.user.id, email: email(name) };
}

await t('anon cannot read private tables', async () => {
  for (const tbl of ['profiles', 'enrollments', 'payments', 'enquiries', 'study_materials', 'questions', 'audit_logs']) {
    const { data, error } = await anonClient.from(tbl).select('*').limit(1); ok(error || (data ?? []).length === 0, `${tbl} readable by anon`);
  }
});
await t('anon can read the public catalogue view', async () => { const { error } = await anonClient.from('public_course_catalog').select('id').limit(1); ok(!error, error?.message); });
await t('public signup without guardian consent is rejected', async () => {
  const { error } = await anonClient.auth.signUp({ email: email('noconsent'), password: pw, options: { data: { signup_source: 'web', full_name: 'X', guardian_consent: 'false' } } });
  ok(error, 'signup should fail');
});
let student, teacher;
await t('signup metadata cannot create an admin', async () => {
  student = await makeUser('student', { signup_source: 'web', full_name: 'Live Student', grade: '10', guardian_name: 'P', guardian_phone: '9999999999', guardian_consent: 'true', role: 'admin' });
  const { data } = await admin.from('user_roles').select('role').eq('user_id', student.id).single(); ok(data.role === 'student', 'role=' + data.role);
});
await t('student cannot escalate or read others', async () => {
  const c = await signedInClient(student.email);
  const up = await c.from('user_roles').update({ role: 'admin' }).eq('user_id', student.id); ok(up.error, 'update should be denied');
  const { data } = await c.from('profiles').select('id'); ok(data.length === 1, 'sees ' + data.length);
});
await t('enquiry RPC stores a row for anon; honeypot does not', async () => {
  const { error } = await anonClient.rpc('submit_enquiry', { p_name: 'Live Test', p_phone: '9000000001' }); ok(!error, error?.message);
  await anonClient.rpc('submit_enquiry', { p_name: 'Bot', p_phone: '9000000002', p_website: 'x' });
  const { data } = await admin.from('enquiries').select('student_name').in('student_name', ['Live Test', 'Bot']); ok(data.length === 1 && data[0].student_name === 'Live Test');
  await admin.from('enquiries').delete().eq('student_name', 'Live Test');
});
await t('private storage: signed URL only for authorised users', async () => {
  teacher = await makeUser('teacher', { full_name: 'Live Teacher' });
  await admin.from('user_roles').update({ role: 'teacher' }).eq('user_id', teacher.id);
  await admin.from('teacher_profiles').upsert({ user_id: teacher.id, faculty_code: '' }, { onConflict: 'user_id' });
  const yr = (await admin.from('academic_years').select('id').eq('is_current', true).single()).data.id;
  const cls = (await admin.from('academic_classes').select('id').eq('grade', 10).single()).data.id;
  const course = (await admin.from('courses').insert({ code: 'LIVE' + (stamp % 100000), slug: 'live-' + stamp, title: 'Live test course', class_id: cls, academic_year_id: yr, mode: 'online', fee_paise: 100, status: 'published' }).select('id').single()).data.id;
  await admin.from('teacher_assignments').insert({ teacher_id: teacher.id, course_id: course });
  const path = `${course}/${stamp}-live.pdf`; const body = new Blob(['%PDF-1.4 live'], { type: 'application/pdf' });
  const tc = await signedInClient(teacher.email);
  const up = await tc.storage.from('course-materials').upload(path, body, { contentType: 'application/pdf' }); ok(!up.error, 'teacher upload: ' + up.error?.message);
  await tc.from('study_materials').insert({ course_id: course, title: 'Live notes', kind: 'pdf', storage_path: path, status: 'published', uploaded_by: teacher.id });
  const sc = await signedInClient(student.email);
  ok((await sc.storage.from('course-materials').createSignedUrl(path, 60)).error, 'unenrolled student must NOT get a link');
  ok(!(await anonClient.storage.from('course-materials').createSignedUrl(path, 60)).data?.signedUrl, 'anon must NOT get a link');
  const bad = await tc.storage.from('course-materials').upload(`${'00000000-0000-0000-0000-000000000000'}/x.pdf`, body, { contentType: 'application/pdf' }); ok(bad.error, 'teacher upload to unassigned folder must fail');
  const enr = (await admin.from('enrollments').insert({ student_id: student.id, course_id: course, status: 'active', valid_from: new Date().toISOString() }).select('id').single()); ok(!enr.error, enr.error?.message);
  const link = await sc.storage.from('course-materials').createSignedUrl(path, 60); ok(link.data?.signedUrl, 'enrolled student should get a link');
  const res = await fetch(link.data.signedUrl); ok(res.ok, 'signed URL download status ' + res.status);
  await admin.from('enrollments').update({ status: 'revoked' }).eq('student_id', student.id);
  ok((await sc.storage.from('course-materials').createSignedUrl(path, 60)).error, 'revoked student must lose access');
  await admin.storage.from('course-materials').remove([path]); await admin.from('study_materials').delete().eq('course_id', course);
  await admin.from('enrollments').delete().eq('course_id', course); await admin.from('teacher_assignments').delete().eq('course_id', course); await admin.from('courses').update({ status: 'archived' }).eq('id', course);
});
await t('invite-user rejects non-admins', async () => {
  const c = await signedInClient(student.email);
  const { data, error } = await c.functions.invoke('invite-user', { body: { email: email('x'), full_name: 'X', role: 'admin' } });
  ok(error || data?.error, 'should be rejected');
});

for (const id of made) await admin.from('profiles').update({ is_active: false }).eq('id', id);   // history is retained; accounts are deactivated
console.log(results.map(([n, g, m]) => `${g ? 'PASS' : 'FAIL'}  ${n}${g ? '' : '\n      -> ' + m}`).join('\n'));
console.log(`\n${results.filter((r) => r[1]).length}/${results.length} passed. Test users were deactivated (profiles.is_active=false); delete them in the dashboard if desired.`);
process.exit(results.every((r) => r[1]) ? 0 : 1);
