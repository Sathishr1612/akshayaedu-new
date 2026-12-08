// invite-user: lets an ADMIN create/invite teacher, staff, student or admin accounts.
// Runs with the service-role key (server side only). The caller must present a valid JWT and
// is_admin() must be true for that JWT; the role is never taken from client-controlled metadata.
import { createClient } from 'npm:@supabase/supabase-js@2.47.10';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const APP_URL = Deno.env.get('APP_URL') ?? '';          // e.g. https://www.akshayaedu.com
const ROLES = ['admin', 'teacher', 'staff', 'student'] as const;
type Role = (typeof ROLES)[number];

const cors = {
  'Access-Control-Allow-Origin': APP_URL || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  // 1. authenticate and authorise the caller with THEIR token
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json(401, { error: 'Not signed in' });
  const caller = createClient(URL_, ANON, { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: userErr } = await caller.auth.getUser();
  if (userErr || !user) return json(401, { error: 'Not signed in' });
  const { data: isAdmin } = await caller.rpc('is_admin');
  if (isAdmin !== true) return json(403, { error: 'Only administrators can invite users' });

  // 2. validate input
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json(400, { error: 'Invalid JSON' }); }
  const email = String(b.email ?? '').trim().toLowerCase();
  const fullName = String(b.full_name ?? '').trim();
  const role = b.role as Role;
  const phone = b.phone ? String(b.phone).trim() : null;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return json(400, { error: 'Invalid email' });
  if (fullName.length < 2 || fullName.length > 120) return json(400, { error: 'Invalid name' });
  if (!ROLES.includes(role)) return json(400, { error: 'Invalid role' });
  if (phone && !/^[0-9+() -]{7,20}$/.test(phone)) return json(400, { error: 'Invalid phone' });

  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });

  let perms: string[] = [];
  if (role === 'staff' && Array.isArray(b.permissions)) {
    const { data: catalogue } = await admin.from('permissions').select('code');
    const allowed = new Set((catalogue ?? []).map((p) => p.code));
    perms = [...new Set((b.permissions as unknown[]).map(String))];
    if (perms.some((p) => !allowed.has(p))) return json(400, { error: 'Unknown permission code' });
  }

  // 3. invite (sends the email; the invited user sets their own password)
  const { data: invited, error: invErr } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName, phone },
    redirectTo: APP_URL ? `${APP_URL}/portal/reset-password` : undefined,
  });
  if (invErr || !invited.user) {
    const exists = /already|registered|exists/i.test(invErr?.message ?? '');
    return json(exists ? 409 : 500, { error: exists ? 'A user with this email already exists' : 'Could not send the invitation' });
  }
  const uid = invited.user.id;

  // 4. assign role & related rows. On any failure the account is deactivated, never left half-configured.
  try {
    const steps = [
      admin.from('user_roles').update({ role, granted_by: user.id }).eq('user_id', uid),
      role === 'teacher'
        ? admin.from('teacher_profiles').upsert({ user_id: uid, faculty_code: '' }, { onConflict: 'user_id', ignoreDuplicates: true })
        : null,
      role === 'staff' && perms.length
        ? admin.from('user_permissions').insert(perms.map((p) => ({ user_id: uid, permission_code: p, granted_by: user.id })))
        : null,
      role === 'student'
        ? admin.from('student_profiles').upsert({ user_id: uid, student_code: '' }, { onConflict: 'user_id', ignoreDuplicates: true })
        : null,
    ];
    for (const s of steps) { if (s) { const { error } = await s; if (error) throw error; } }
    await admin.from('audit_logs').insert({ actor_id: user.id, action: 'INVITE', entity: 'user', entity_id: uid, details: { role } });
  } catch (_e) {
    await admin.from('profiles').update({ is_active: false }).eq('id', uid);
    return json(500, { error: 'Invitation sent but account setup failed; the account was deactivated. Contact support.' });
  }
  return json(200, { user_id: uid, role });
});
