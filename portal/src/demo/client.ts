// DEMO ONLY. Aliased in place of '@/lib/supabase' by vite.config.ts when running `npm run demo`.
// It never exists in a production build (the alias is only registered for the dev server in demo mode).
import { Ctx, DB, Hooks, QB, Row, Views, canSee, teaches, uuid } from './engine';
import { callRpc } from './rpc';
import { DEMO_ACCOUNTS, buildSeed } from './seed';

const KEY = 'akshaya-demo-db-v2';
const SKEY = 'akshaya-demo-session-v2';

function persist(d: DB) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full or blocked: demo continues in memory */ } }
function load(): DB {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch { /* fall through */ }
  const d = buildSeed(); persist(d); return d;
}
export const db: DB = load();
const save = () => persist(db);   // immediate: a reload right after an action must not lose it
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => persist(db));

export function resetDemo() { try { localStorage.removeItem(KEY); localStorage.removeItem(SKEY); } catch { /* ignore */ } window.location.href = import.meta.env.MODE === 'preview' ? window.location.pathname + '#/login' : '/portal/login'; window.location.reload(); }

// ---------------------------------------------------------------- session / context
const getUid = (): string | null => { try { return JSON.parse(localStorage.getItem(SKEY) ?? 'null')?.uid ?? null; } catch { return null; } };
export function ctx(): Ctx {
  const uid = getUid(); const p = uid ? db.profiles.find((x) => x.id === uid) : null;
  const role = p && p.is_active ? (db.user_roles.find((x) => x.user_id === uid)?.role ?? null) : null;
  return { uid, role, perms: db.user_permissions.filter((x) => x.user_id === uid).map((x) => x.permission_code), db };
}

// ---------------------------------------------------------------- public views (what anon / the website sees)
const published = (c: Row) => c.status === 'published';
export const views: Views = {
  public_course_catalog: (d) => d.courses.filter(published).map((c) => ({
    id: c.id, code: c.code, slug: c.slug, title: c.title, description: c.description, thumbnail_path: null, grade: d.academic_classes.find((x) => x.id === c.class_id)?.grade, class_name: d.academic_classes.find((x) => x.id === c.class_id)?.name,
    subject_name: d.subjects.find((x) => x.id === c.subject_id)?.name ?? null, board: c.board, mode: c.mode, fee_paise: c.fee_paise, duration_text: c.duration_text, starts_on: c.starts_on, ends_on: c.ends_on, schedule_summary: c.schedule_summary, venue: c.venue,
    enrollment_open: (!c.enrollment_opens_on || c.enrollment_opens_on <= new Date().toISOString().slice(0, 10)) && (!c.enrollment_closes_on || c.enrollment_closes_on >= new Date().toISOString().slice(0, 10)),
    seats_left: c.max_seats ? Math.max(c.max_seats - d.enrollments.filter((e) => e.course_id === c.id && ['pending', 'active'].includes(e.status)).length, 0) : null }))
    .sort((a, b) => a.grade - b.grade),
  public_course_batches: (d) => d.batches.filter((b) => b.is_active && published(d.courses.find((c) => c.id === b.course_id) ?? {})).map(({ id, course_id, name, timings }) => ({ id, course_id, name, timings })),
  public_course_syllabus: (d) => d.chapters.filter((ch) => published(d.courses.find((c) => c.id === ch.course_id) ?? {})).map((ch) => ({ course_id: ch.course_id, chapter_id: ch.id, title: ch.title, position: ch.position, topics: d.topics.filter((t) => t.chapter_id === ch.id).map((t) => t.title) })),
  public_course_faculty: (d) => d.courses.filter(published).flatMap((c) => d.teacher_assignments.filter((a) => a.course_id === c.id || (!a.course_id && a.subject_id === c.subject_id && a.class_id === c.class_id)).map((a) => ({ course_id: c.id, full_name: d.profiles.find((p) => p.id === a.teacher_id)?.full_name?.replace(/ \(Demo.*\)/, ''), bio: null }))),
};

// ---------------------------------------------------------------- write hooks (constraints, defaults, notifications)
const hooks: Hooks = {
  defaults: (t, p) => {
    const d: Record<string, Row> = {
      courses: { status: 'draft' }, study_materials: { status: 'draft' }, class_schedules: { status: 'scheduled' }, batches: { is_active: true }, academic_classes: { is_active: true }, subjects: { is_active: true },
      questions: { is_active: true, difficulty: 'medium', default_marks: 1 }, tests: { status: 'draft', kind: 'exam', delivery: 'online', total_marks: 0, passing_marks: 0, negative_marking: 0, max_attempts: 1, results_visibility: 'manual', results_published: false, is_targeted: false },
      enquiries: { status: 'new' }, announcements: { published_at: new Date().toISOString() }, teacher_profiles: {}, offline_marks: {},
    };
    return d[t] ?? {}; void p;
  },
  beforeInsert: (t, r, c) => {
    const exists = (tbl: string, f: (x: Row) => boolean) => c.db[tbl].some(f);
    if (t === 'subjects' && exists('subjects', (x) => x.name.toLowerCase() === r.name.toLowerCase())) throw new Error('duplicate key value violates unique constraint');
    if (t === 'academic_classes' && exists('academic_classes', (x) => x.grade === r.grade)) throw new Error('duplicate key value violates unique constraint');
    if (t === 'courses' && exists('courses', (x) => x.code === r.code || x.slug === r.slug)) throw new Error('duplicate key value violates unique constraint');
    if (t === 'courses' && r.status === 'published' && r.mode === 'offline' && !r.venue) throw new Error('A classroom is required to publish an offline course');
    if (t === 'attendance' && exists('attendance', (x) => x.class_schedule_id === r.class_schedule_id && x.enrollment_id === r.enrollment_id)) throw new Error('duplicate key value violates unique constraint');
    if (t === 'class_schedules') {
      if (r.meeting_url && !/^https:\/\/meet\.google\.com\/[a-z0-9-]+/i.test(r.meeting_url)) throw new Error('violates check constraint meeting_url');
      const clash = c.db.class_schedules.some((x) => x.status !== 'cancelled' && (x.teacher_id === r.teacher_id || (r.batch_id && x.batch_id === r.batch_id)) && x.starts_at < r.ends_at && r.starts_at < x.ends_at);
      if (clash) throw new Error('conflicting key value violates exclusion constraint "class_schedules_teacher_no_overlap"');
    }
    if (t === 'study_materials' && r.kind !== 'link' && !r.storage_path?.startsWith(r.course_id + '/')) throw new Error('violates check constraint');
    if (t === 'test_questions' && c.db.test_attempts.some((a) => a.test_id === r.test_id)) throw new Error('questions cannot change after students have started this test; create a retest instead');
  },
  afterWrite: (t, op, r, c) => {
    if (t === 'test_questions') { const test = c.db.tests.find((x) => x.id === r.test_id); if (test && test.delivery === 'online') test.total_marks = c.db.test_questions.filter((x) => x.test_id === test.id).reduce((s, x) => s + Number(x.marks), 0); }
    if (t === 'study_materials' && r.status === 'published' && op !== 'delete') {
      const had = c.db.notifications.some((n) => n.type === 'material' && n.body === r.id);
      if (!had) c.db.enrollments.filter((e) => e.course_id === r.course_id && e.status === 'active').forEach((e) => c.db.notifications.push({ id: uuid(), user_id: e.student_id, type: 'material', title: 'New study material: ' + r.title, body: r.id, link: '/portal/student/courses/' + r.course_id, read_at: null, created_at: new Date().toISOString() }));
    }
    if (t === 'announcements' && op === 'insert') c.db.student_profiles.forEach((s) => { if (!r.course_id || c.db.enrollments.some((e) => e.student_id === s.user_id && e.course_id === r.course_id && e.status === 'active')) c.db.notifications.push({ id: uuid(), user_id: s.user_id, type: 'announcement', title: r.title, body: String(r.body).slice(0, 200), link: null, read_at: null, created_at: new Date().toISOString() }); });
    if (t === 'tests' && op === 'update' && r.status === 'published' && r.delivery === 'online' && !c.db.notifications.some((n) => n.type === 'test' && n.body === r.id))
      c.db.enrollments.filter((e) => e.course_id === r.course_id && e.status === 'active').forEach((e) => c.db.notifications.push({ id: uuid(), user_id: e.student_id, type: 'test', title: 'New test: ' + r.title, body: r.id, link: '/portal/student/tests', read_at: null, created_at: new Date().toISOString() }));
  },
};

// ---------------------------------------------------------------- minimal valid PDF for demo downloads
function demoPdf(title: string): Blob {
  const esc = (s: string) => s.replace(/[()\\]/g, ' ').replace(/[^\x20-\x7e]/g, '?');
  const lines = ['AKSHAYA EDUCATION - DEMO DOCUMENT', '', esc(title), '', 'Fictional sample content for the customer demonstration.', 'Real study materials appear here after production setup.'];
  const stream = 'BT /F1 16 Tf 60 760 Td 22 TL ' + lines.map((l) => `(${l}) Tj T*`).join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const off: number[] = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return new Blob([out], { type: 'application/pdf' });
}
const uploaded = new Map<string, string>();   // path -> blob URL for files the presenter uploads during the demo

// ---------------------------------------------------------------- the supabase-compatible client
type Listener = (e: string, s: any) => void;
const listeners = new Set<Listener>();
const sessionFor = (uid: string | null) => { if (!uid) return null; const p = db.profiles.find((x) => x.id === uid); return p ? { access_token: 'demo-token', refresh_token: 'demo', user: { id: uid, email: p.email } } : null; };
const delay = <T,>(v: T, ms = 80) => new Promise<T>((r) => setTimeout(() => r(v), ms));

const auth = {
  getSession: async () => ({ data: { session: sessionFor(getUid()) }, error: null }),
  onAuthStateChange: (cb: Listener) => { listeners.add(cb); return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }; },
  signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
    await delay(null, 250);
    const acc = DEMO_ACCOUNTS.find((a) => a.email === email.trim().toLowerCase());
    if (!acc || acc.password !== password) return { data: { session: null, user: null }, error: { message: 'Invalid login credentials' } };
    localStorage.setItem(SKEY, JSON.stringify({ uid: acc.id })); const session = sessionFor(acc.id);
    listeners.forEach((l) => l('SIGNED_IN', session)); return { data: { session, user: session!.user }, error: null };
  },
  signOut: async () => { localStorage.removeItem(SKEY); listeners.forEach((l) => l('SIGNED_OUT', null)); return { error: null }; },
  signUp: async () => { await delay(null, 300); return { data: { user: { id: uuid() }, session: null }, error: null }; },   // demo: no real account is created
  resetPasswordForEmail: async () => ({ data: {}, error: null }),
  updateUser: async () => ({ data: {}, error: null }),
};

const storage = {
  from: (_bucket: string) => ({
    upload: async () => ({ data: {}, error: null }),
    remove: async (paths: string[]) => { paths.forEach((p) => uploaded.delete(p)); return { data: [], error: null }; },
    createSignedUrl: async (path: string, _s: number) => {
      const c = ctx(); const m = db.study_materials.find((x) => x.storage_path === path);
      if (!c.role || !m || !canSee('study_materials', m, c)) return { data: null, error: { message: 'Object not found' } };
      return { data: { signedUrl: uploaded.get(path) ?? URL.createObjectURL(demoPdf(m.title)) }, error: null };
    },
  }),
};

const functions = {
  invoke: async (name: string, opts: { body: Row }) => {
    await delay(null, 400); const c = ctx();
    if (name !== 'invite-user') return { data: null, error: { message: 'unknown function' } };
    if (c.role !== 'admin') return { data: { error: 'Only administrators can invite users' }, error: null };
    const b = opts.body; if (db.profiles.some((p) => p.email.toLowerCase() === String(b.email).toLowerCase())) return { data: { error: 'A user with this email already exists' }, error: null };
    const id = uuid(); db.profiles.push({ id, email: b.email, full_name: b.full_name, phone: b.phone ?? null, is_active: true, created_at: new Date().toISOString() });
    db.user_roles.push({ user_id: id, role: b.role });
    if (b.role === 'teacher') db.teacher_profiles.push({ user_id: id, faculty_code: `FAC-${String(db.teacher_profiles.length + 1).padStart(4, '0')}`, bio: null, show_publicly: false, archived_at: null });
    (b.permissions ?? []).forEach((p: string) => db.user_permissions.push({ user_id: id, permission_code: p }));
    save(); return { data: { user_id: id, role: b.role, simulated: true }, error: null };
  },
};

export const supabase: any = {
  auth, storage, functions,
  from: (table: string) => new QB(table, ctx, views, save, hooks),
  rpc: (name: string, args: Record<string, any> = {}) => ({
    then: (ok: any, bad: any) => delay(null, 80).then(() => {
      try { const c = ctx(); const data = callRpc(name, args, c); save(); return { data, error: null }; }
      catch (e: any) { return { data: null, error: { message: e.message } }; }
    }).then(ok, bad),
  }),
  __demoReset: resetDemo,
  __demoAccounts: DEMO_ACCOUNTS,
  /** demo-only helper used by upload.ts: simulates upload progress and keeps the file for this session. */
  __demoUpload: async (path: string, file: File, onProgress: (n: number) => void) => {
    const c = ctx(); const course = path.split('/')[0];
    if (!(c.role === 'admin' || teaches(c, course))) throw new Error('You are not allowed to upload to this course.');
    for (let p = 0; p <= 100; p += 20) { onProgress(p); await delay(null, 120); }
    uploaded.set(path, URL.createObjectURL(file));
  },
};

export const persistNow = () => persist(db);
