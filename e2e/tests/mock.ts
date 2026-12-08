import type { Page } from '@playwright/test';

export type Role = 'admin' | 'teacher' | 'staff' | 'student';
const ids: Record<Role, string> = { admin: 'a0000000-0000-0000-0000-000000000001', teacher: 'b0000000-0000-0000-0000-000000000002', staff: 'c0000000-0000-0000-0000-000000000003', student: 'd0000000-0000-0000-0000-000000000004' };

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub: string) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, role: 'authenticated', exp: 4102444800 })}.sig`;

export const catalog = [
  { id: 'c1', title: 'Physics Class 10', description: 'Light, electricity and more.', grade: 10, class_name: 'Class 10', subject_name: 'Physics', board: 'CBSE', mode: 'online', fee_paise: 1200000, duration_text: '9 months', schedule_summary: 'Mon-Sat 5-8 PM', venue: null, enrollment_open: true, seats_left: 12, starts_on: null },
  { id: 'c2', title: 'Maths Class 8 (Classroom)', description: null, grade: 8, class_name: 'Class 8', subject_name: 'Mathematics', board: null, mode: 'offline', fee_paise: 800000, duration_text: '9 months', schedule_summary: null, venue: 'Room 2', enrollment_open: true, seats_left: 3, starts_on: null },
];

export interface MockOpts { role?: Role; extra?: Record<string, unknown>; rpc?: Record<string, unknown | ((body: any) => unknown)>; calls?: { name: string; body: any }[] }

/** Intercepts every Supabase call. Unknown tables return []. HEAD/count requests return a count of 3. */
export async function mockSupabase(page: Page, opts: MockOpts = {}) {
  const role = opts.role;
  const uid = role ? ids[role] : null;
  if (uid) {
    const session = { access_token: jwt(uid), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: { id: uid, email: `${role}@example.com`, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } };
    await page.addInitScript((s) => localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)), session);
  }
  const fixtures: Record<string, unknown> = {
    profiles: { id: uid, email: `${role}@example.com`, full_name: `Test ${role}`, phone: null, is_active: true },
    user_roles: { role },
    user_permissions: role === 'staff' ? [{ permission_code: 'enquiries.manage' }] : [],
    public_course_catalog: catalog, public_course_batches: [{ id: 'b1', course_id: 'c1', name: 'Evening', timings: '5-8 PM' }],
    public_course_faculty: [{ course_id: 'c1', full_name: 'Dr. Rao' }], public_course_syllabus: [{ course_id: 'c1', title: 'Light', topics: ['Reflection'] }],
    enrollments: [], student_profiles: [{ guardian_consent_at: '2026-01-01', guardian_name: 'P', guardian_phone: '9999999999' }],
    enquiries: [{ id: 'e1', student_name: 'Asha Nair', phone: '9876543210', email: null, grade: 10, interested_course: 'Regular Coaching', message: 'Please call me', status: 'new', internal_notes: null, created_at: '2026-11-01T10:00:00Z' }],
    ...opts.extra,
  };
  await page.route('**/rest/v1/**', async (route) => {
    const req = route.request();
    const table = new URL(req.url()).pathname.split('/').pop()!;
    const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'content-range': '*/3', 'access-control-expose-headers': 'content-range' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers });
    if (req.method() === 'POST' && table.startsWith('rpc/') === false && new URL(req.url()).pathname.includes('/rpc/')) { /* handled below */ }
    const rpcName = new URL(req.url()).pathname.split('/rpc/')[1];
    if (rpcName) {
      const body = req.postDataJSON?.() ?? {}; opts.calls?.push({ name: rpcName, body });
      const h = opts.rpc?.[rpcName]; const out = typeof h === 'function' ? (h as (b: any) => unknown)(body) : h ?? [];
      return route.fulfill({ status: 200, headers, body: JSON.stringify(out) });
    }
    if (req.method() !== 'GET') return route.fulfill({ status: 201, headers, body: '[]' });
    const data = fixtures[table] ?? [];
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object');
    const body = single ? JSON.stringify(Array.isArray(data) ? data[0] ?? null : data) : JSON.stringify(Array.isArray(data) ? data : [data]);
    return route.fulfill({ status: 200, headers, body });
  });
  await page.route('**/auth/v1/**', (route) => route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: '{}' }));
}
