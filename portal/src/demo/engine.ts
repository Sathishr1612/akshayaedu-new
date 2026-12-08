// DEMO ONLY. A small in-browser stand-in for the Supabase query API + Row Level Security, so the customer
// demo works offline. It is never imported by production code (see vite.config.ts guards).
export type Row = Record<string, any>;
export type DB = Record<string, Row[]>;
export type Role = 'admin' | 'teacher' | 'staff' | 'student';
export interface Ctx { uid: string | null; role: Role | null; perms: string[]; db: DB }
type Err = { message: string; code?: string };

export const uuid = () => crypto.randomUUID();
export const rls = (m = 'new row violates row-level security policy'): Err => ({ message: m, code: '42501' });

// ---------------------------------------------------------------- relations (foreign keys)
interface Rel { table: string; local: string; foreign: string; many?: boolean }
const R = (table: string, local: string, foreign = 'id', many = false): Rel => ({ table, local, foreign, many });
const REL: Record<string, Record<string, Rel>> = {
  enrollments: { student_profiles: R('student_profiles', 'student_id', 'user_id'), courses: R('courses', 'course_id'), batches: R('batches', 'batch_id') },
  student_profiles: { profiles: R('profiles', 'user_id'), academic_classes: R('academic_classes', 'class_id') },
  teacher_profiles: { profiles: R('profiles', 'user_id'), teacher_assignments: R('teacher_assignments', 'user_id', 'teacher_id', true) },
  teacher_assignments: { courses: R('courses', 'course_id'), subjects: R('subjects', 'subject_id'), academic_classes: R('academic_classes', 'class_id') },
  courses: { academic_classes: R('academic_classes', 'class_id'), subjects: R('subjects', 'subject_id') },
  payments: { student_profiles: R('student_profiles', 'student_id', 'user_id'), courses: R('courses', 'course_id') },
  class_schedules: { courses: R('courses', 'course_id'), batches: R('batches', 'batch_id'), teacher_profiles: R('teacher_profiles', 'teacher_id', 'user_id') },
  attendance: { class_schedules: R('class_schedules', 'class_schedule_id') },
  study_materials: { chapters: R('chapters', 'chapter_id'), courses: R('courses', 'course_id') },
  tests: { courses: R('courses', 'course_id') },
  test_attempts: { student_profiles: R('student_profiles', 'student_id', 'user_id') },
  announcements: { courses: R('courses', 'course_id') },
  offline_marks: { student_profiles: R('student_profiles', 'student_id', 'user_id') },
};

// ---------------------------------------------------------------- policies (mirror of the SQL RLS)
const isAdmin = (c: Ctx) => c.role === 'admin';
const perm = (c: Ctx, p: string) => isAdmin(c) || (c.role === 'staff' && c.perms.includes(p));
export const teaches = (c: Ctx, courseId: string) => {
  if (c.role !== 'teacher') return false;
  const course = c.db.courses.find((x) => x.id === courseId); if (!course) return false;
  return c.db.teacher_assignments.some((a) => a.teacher_id === c.uid && (a.course_id === courseId || (!a.course_id && a.subject_id === course.subject_id && a.class_id === course.class_id)));
};
export const teachesSubject = (c: Ctx, subjectId: string) => c.role === 'teacher' && c.db.teacher_assignments.some((a) => a.teacher_id === c.uid && (a.subject_id === subjectId || c.db.courses.find((x) => x.id === a.course_id)?.subject_id === subjectId));
export const enrolled = (c: Ctx, courseId: string) => c.role === 'student' && c.db.enrollments.some((e) => e.student_id === c.uid && e.course_id === courseId && e.status === 'active' && (!e.valid_until || new Date(e.valid_until) > new Date()));
const myBatch = (c: Ctx, courseId: string) => c.db.enrollments.find((e) => e.student_id === c.uid && e.course_id === courseId && e.status === 'active')?.batch_id ?? null;
export const resultsVisible = (t: Row) => !!t && (t.results_published || t.results_visibility === 'immediate' || (t.results_visibility === 'after_close' && t.closes_at && new Date(t.closes_at) < new Date()));
export const studentCanAccessTest = (c: Ctx, t: Row) => t.status === 'published' && t.delivery === 'online' && enrolled(c, t.course_id) && (!t.batch_id || t.batch_id === myBatch(c, t.course_id)) && (!t.is_targeted || c.db.test_assignments.some((a) => a.test_id === t.id && a.student_id === c.uid));
const teacherSeesStudent = (c: Ctx, sid: string) => c.role === 'teacher' && c.db.enrollments.some((e) => e.student_id === sid && teaches(c, e.course_id));
const mgmt = (c: Ctx) => c.role === 'admin' || c.role === 'teacher' || c.role === 'staff';

export function canSee(table: string, r: Row, c: Ctx): boolean {
  if (!c.role) return ['settings', 'academic_classes', 'subjects'].includes(table) ? true : false;
  const me = c.uid;
  switch (table) {
    case 'profiles': return r.id === me || isAdmin(c) || (perm(c, 'students.read') && c.db.user_roles.find((x) => x.user_id === r.id)?.role === 'student') || teacherSeesStudent(c, r.id) || (c.role === 'student' && c.db.teacher_profiles.some((t) => t.user_id === r.id && t.show_publicly));
    case 'user_roles': case 'user_permissions': return r.user_id === me || isAdmin(c);
    case 'permissions': case 'academic_years': case 'academic_classes': case 'subjects': return true;
    case 'student_profiles': return r.user_id === me || perm(c, 'students.read') || teacherSeesStudent(c, r.user_id);
    case 'teacher_profiles': return r.user_id === me || isAdmin(c) || c.role === 'staff' || (c.role === 'student' && !!r.show_publicly);
    case 'courses': return isAdmin(c) || c.role === 'staff' || teaches(c, r.id) || (c.role === 'student' && (r.status === 'published' || enrolled(c, r.id)));
    case 'chapters': return isAdmin(c) || c.role === 'staff' || teaches(c, r.course_id) || enrolled(c, r.course_id);
    case 'topics': { const ch = c.db.chapters.find((x) => x.id === r.chapter_id); return !!ch && canSee('chapters', ch, c); }
    case 'batches': return r.is_active || mgmt(c);
    case 'teacher_assignments': return r.teacher_id === me || isAdmin(c);
    case 'enrollments': return r.student_id === me || perm(c, 'enrollments.manage') || perm(c, 'students.read') || teaches(c, r.course_id);
    case 'payments': return r.student_id === me || perm(c, 'payments.read');
    case 'payment_events': case 'audit_logs': return isAdmin(c);
    case 'study_materials': return isAdmin(c) || teaches(c, r.course_id) || (r.status === 'published' && enrolled(c, r.course_id));
    case 'class_schedules': return isAdmin(c) || teaches(c, r.course_id) || perm(c, 'schedules.read') || perm(c, 'schedules.write') || perm(c, 'attendance.mark') || (enrolled(c, r.course_id) && (!r.batch_id || r.batch_id === myBatch(c, r.course_id)));
    case 'attendance': { const e = c.db.enrollments.find((x) => x.id === r.enrollment_id); return isAdmin(c) || perm(c, 'attendance.mark') || (!!e && (e.student_id === me || teaches(c, e.course_id))); }
    case 'questions': return isAdmin(c) || (c.role === 'teacher' && (r.created_by === me || teachesSubject(c, r.subject_id)));
    case 'question_options': case 'question_answer_keys': { const q = c.db.questions.find((x) => x.id === r.question_id); return !!q && (isAdmin(c) || (c.role === 'teacher' && teachesSubject(c, q.subject_id))); }
    case 'tests': return isAdmin(c) || teaches(c, r.course_id) || (c.role === 'student' && studentCanAccessTest(c, r));
    case 'test_questions': case 'test_attempts': { const t = c.db.tests.find((x) => x.id === r.test_id); return !!t && (isAdmin(c) || teaches(c, t.course_id)); }
    case 'test_answers': { const a = c.db.test_attempts.find((x) => x.id === r.attempt_id); const t = a && c.db.tests.find((x) => x.id === a.test_id); return !!t && (isAdmin(c) || teaches(c, t.course_id)); }
    case 'test_assignments': { const t = c.db.tests.find((x) => x.id === r.test_id); return r.student_id === me || (!!t && (isAdmin(c) || teaches(c, t.course_id))); }
    case 'offline_marks': { const t = c.db.tests.find((x) => x.id === r.test_id); return !!t && (isAdmin(c) || teaches(c, t.course_id) || (r.student_id === me && resultsVisible(t))); }
    case 'revision_assignments': return r.student_id === me || isAdmin(c);
    case 'enquiries': return perm(c, 'enquiries.manage');
    case 'announcements': return isAdmin(c) || c.role === 'staff' || (!!r.course_id && teaches(c, r.course_id)) || (c.role === 'student' && (!r.expires_at || new Date(r.expires_at) > new Date()) && (!r.course_id || enrolled(c, r.course_id)));
    case 'notifications': return r.user_id === me;
    case 'settings': return !!r.is_public || isAdmin(c);
    default: return true;
  }
}

/** Write rules. Returns an error to raise, or null if allowed (for update/delete a `false` means "silently skip", like RLS). */
export function canWrite(op: 'insert' | 'update' | 'delete', table: string, r: Row, c: Ctx): Err | boolean {
  if (!c.role) return { message: 'permission denied for table ' + table, code: '42501' };
  const me = c.uid;
  const never = ['payments', 'payment_events', 'enrollments', 'audit_logs', 'user_roles', 'test_attempts', 'test_answers', 'question_answer_keys_never'];
  if (never.includes(table)) return { message: `permission denied for table ${table}`, code: '42501' };
  switch (table) {
    case 'profiles': return op === 'update' && (r.id === me || isAdmin(c));
    case 'student_profiles': return op === 'update' && (r.user_id === me || perm(c, 'students.write'));
    case 'notifications': return op === 'update' && r.user_id === me;
    case 'revision_assignments': return op === 'update' && r.student_id === me;
    case 'user_permissions': case 'permissions': case 'academic_years': case 'academic_classes': case 'subjects': case 'batches': case 'teacher_assignments': case 'teacher_profiles': case 'courses': case 'settings': return isAdmin(c);
    case 'chapters': return isAdmin(c) || teaches(c, r.course_id);
    case 'topics': { const ch = c.db.chapters.find((x) => x.id === r.chapter_id); return !!ch && (isAdmin(c) || teaches(c, ch.course_id)); }
    case 'study_materials': return op === 'insert' ? r.uploaded_by === me && (isAdmin(c) || teaches(c, r.course_id)) : isAdmin(c) || (r.uploaded_by === me && teaches(c, r.course_id));
    case 'class_schedules': return isAdmin(c) || perm(c, 'schedules.write') || (teaches(c, r.course_id) && r.teacher_id === me);
    case 'attendance': return isAdmin(c) || perm(c, 'attendance.mark') || (() => { const cs = c.db.class_schedules.find((x) => x.id === r.class_schedule_id); return !!cs && teaches(c, cs.course_id); })();
    case 'questions': return isAdmin(c) || (c.role === 'teacher' && teachesSubject(c, r.subject_id));
    case 'question_options': case 'question_answer_keys': { const q = c.db.questions.find((x) => x.id === r.question_id); return !!q && (isAdmin(c) || (c.role === 'teacher' && teachesSubject(c, q.subject_id))); }
    case 'tests': return isAdmin(c) || teaches(c, r.course_id);
    case 'test_questions': case 'test_assignments': case 'offline_marks': { const t = c.db.tests.find((x) => x.id === r.test_id); return !!t && (isAdmin(c) || teaches(c, t.course_id)); }
    case 'enquiries': return perm(c, 'enquiries.manage');
    case 'announcements': return isAdmin(c) || (!!r.course_id && teaches(c, r.course_id));
    default: return false;
  }
}
const COLUMN_LOCKED: Record<string, string[]> = { profiles: ['is_active', 'email', 'id'], student_profiles: ['guardian_consent_at', 'student_code'] };

// ---------------------------------------------------------------- query builder
interface Node { name: string; inner?: boolean; star?: boolean; children?: Node[] }
function parseSelect(s: string): Node[] {
  const items: string[] = []; let depth = 0, cur = '';
  for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { items.push(cur); cur = ''; } else cur += ch; }
  if (cur.trim()) items.push(cur);
  return items.map((raw) => {
    const it = raw.trim(); const i = it.indexOf('(');
    if (i < 0) return it === '*' ? { name: '*', star: true } : { name: it };
    let name = it.slice(0, i); const inner = name.endsWith('!inner'); if (inner) name = name.slice(0, -6);
    return { name, inner, children: parseSelect(it.slice(i + 1, -1)) };
  });
}
const getPath = (o: any, p: string) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);

function embed(table: string, r: Row, nodes: Node[], c: Ctx, views: Views): Row | null {
  const out: Row = {};
  for (const n of nodes) {
    if (n.star) { Object.assign(out, r); continue; }
    const rel = REL[table]?.[n.name];
    if (!rel) { out[n.name] = r[n.name]; continue; }
    const src = rows(rel.table, c, views);
    if (rel.many) {
      const kids = src.filter((x) => x[rel.foreign] === r[rel.local]).map((x) => embed(rel.table, x, n.children ?? [{ name: '*', star: true }], c, views)).filter(Boolean);
      if (n.inner && !kids.length) return null; out[n.name] = kids;
    } else {
      const f = src.find((x) => x[rel.foreign] === r[rel.local]);
      out[n.name] = f ? embed(rel.table, f, n.children ?? [{ name: '*', star: true }], c, views) : null;
      if (n.inner && !out[n.name]) return null;
    }
  }
  return out;
}

export type Views = Record<string, (db: DB) => Row[]>;
const rows = (table: string, c: Ctx, views: Views): Row[] => views[table] ? views[table](c.db) : (c.db[table] ?? []).filter((r) => canSee(table, r, c));

type Pred = (r: Row) => boolean;
export class QB implements PromiseLike<{ data: any; error: Err | null; count?: number | null }> {
  private preds: Pred[] = []; private sel = '*'; private ord: { col: string; asc: boolean }[] = []; private lim = Infinity;
  private head = false; private wantCount = false; private mode: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private payload: any = null; private one: 'single' | 'maybe' | null = null; private returning = false; private upsertOn: string[] = [];
  constructor(private table: string, private ctx: () => Ctx, private views: Views, private save: () => void, private hooks: Hooks) {}

  select(cols = '*', opts?: { count?: string; head?: boolean }) { this.sel = cols; if (opts?.count) this.wantCount = true; if (opts?.head) this.head = true; if (this.mode !== 'select') this.returning = true; return this; }
  insert(p: Row | Row[]) { this.mode = 'insert'; this.payload = p; return this; }
  update(p: Row) { this.mode = 'update'; this.payload = p; return this; }
  delete() { this.mode = 'delete'; return this; }
  upsert(p: Row | Row[], o?: { onConflict?: string }) { this.mode = 'upsert'; this.payload = p; this.upsertOn = (o?.onConflict ?? 'id').split(','); return this; }
  private f(col: string, fn: (v: any) => boolean) { this.preds.push((r) => fn(getPath(r, col))); return this; }
  eq(c: string, v: any) { return this.f(c, (x) => x === v); }
  neq(c: string, v: any) { return this.f(c, (x) => x !== v); }
  gt(c: string, v: any) { return this.f(c, (x) => x != null && x > v); }
  gte(c: string, v: any) { return this.f(c, (x) => x != null && x >= v); }
  lt(c: string, v: any) { return this.f(c, (x) => x != null && x < v); }
  lte(c: string, v: any) { return this.f(c, (x) => x != null && x <= v); }
  in(c: string, v: any[]) { return this.f(c, (x) => v.includes(x)); }
  is(c: string, v: any) { return this.f(c, (x) => (v === null ? x == null : x === v)); }
  order(col: string, o?: { ascending?: boolean }) { this.ord.push({ col, asc: o?.ascending !== false }); return this; }
  limit(n: number) { this.lim = n; return this; }
  single() { this.one = 'single'; return this; }
  maybeSingle() { this.one = 'maybe'; return this; }

  private run(): { data: any; error: Err | null; count?: number | null } {
    const c = this.ctx();
    try {
      if (this.mode === 'select') return this.finish(this.read(c), c);
      const t = this.table; const db = c.db; db[t] = db[t] ?? [];
      const w = (op: 'insert' | 'update' | 'delete', r: Row) => canWrite(op, t, r, c);
      const touched: Row[] = [];
      const doInsert = (p: Row) => {
        const row = { id: uuid(), created_at: new Date().toISOString(), ...this.hooks.defaults(t, p, c), ...p };
        const ok = w('insert', row); if (ok !== true) throw typeof ok === 'object' ? ok : rls();
        this.hooks.beforeInsert(t, row, c); db[t].push(row); touched.push(row); this.hooks.afterWrite(t, 'insert', row, c);
      };
      const doUpdate = (r: Row, p: Row) => {
        const ok = w('update', r); if (typeof ok === 'object') throw ok; if (!ok) return;
        const locked = COLUMN_LOCKED[t]; if (locked && c.role !== 'admin' && Object.keys(p).some((k) => locked.includes(k))) throw { message: `permission denied for table ${t}`, code: '42501' };
        Object.assign(r, p, { updated_at: new Date().toISOString() }); touched.push(r); this.hooks.afterWrite(t, 'update', r, c);
      };
      if (this.mode === 'insert') (Array.isArray(this.payload) ? this.payload : [this.payload]).forEach(doInsert);
      else if (this.mode === 'upsert') for (const p of Array.isArray(this.payload) ? this.payload : [this.payload]) {
        const ex = db[t].find((r) => this.upsertOn.every((k) => r[k] === p[k])); ex ? doUpdate(ex, p) : doInsert(p);
      } else {
        const targets = db[t].filter((r) => canSee(t, r, c) && this.preds.every((p) => p(r)));
        if (this.mode === 'update') targets.forEach((r) => doUpdate(r, this.payload));
        else for (const r of targets) { const ok = w('delete', r); if (typeof ok === 'object') throw ok; if (ok) { db[t] = db[t].filter((x) => x !== r); touched.push(r); this.hooks.afterWrite(t, 'delete', r, c); } }
      }
      this.save();
      if (!this.returning) return { data: null, error: null };
      const nodes = parseSelect(this.sel); const out = touched.map((r) => embed(t, r, nodes, c, this.views)).filter(Boolean) as Row[];
      return this.finish(out, c, true);
    } catch (e: any) { return { data: null, error: { message: e.message ?? String(e), code: e.code } }; }
  }
  private read(c: Ctx): Row[] {
    const nodes = parseSelect(this.sel);
    const out: Row[] = [];
    for (const src of rows(this.table, c, this.views)) {
      const e = embed(this.table, src, nodes, c, this.views); if (!e) continue;
      if (this.preds.every((p) => p({ ...src, ...e }))) out.push(e);   // filters may use columns that are not selected
    }
    return out;
  }
  private finish(list: Row[], _c: Ctx, _w = false) {
    for (const { col, asc } of [...this.ord].reverse()) list = [...list].sort((a, b) => { const x = getPath(a, col), y = getPath(b, col); if (x === y) return 0; if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : -1) * (asc ? 1 : -1); });
    const count = list.length; list = list.slice(0, this.lim);
    if (this.head) return { data: null, error: null, count };
    if (this.one) return list.length ? { data: list[0], error: null } : this.one === 'single' ? { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } } : { data: null, error: null };
    return { data: list, error: null, count: this.wantCount ? count : undefined };
  }
  then<A, B>(ok?: ((v: any) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null) {
    return new Promise((r) => setTimeout(r, 40)).then(() => this.run()).then(ok, bad);   // small latency so loading states are visible
  }
}
export interface Hooks {
  defaults: (t: string, p: Row, c: Ctx) => Row;
  beforeInsert: (t: string, r: Row, c: Ctx) => void;
  afterWrite: (t: string, op: string, r: Row, c: Ctx) => void;
}
