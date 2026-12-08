// DEMO ONLY: lets the static public pages (courses.html, admission.html) talk to the same in-browser demo data.
import { db, persistNow, views } from './client';
import { callRpc } from './rpc';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
export async function handle(url: string, opts?: RequestInit): Promise<Response> {
  const path = new URL(url, location.origin).pathname.replace('/demo-api/rest/v1/', '');
  if (path.startsWith('rpc/')) {
    try { const out = callRpc(path.slice(4), JSON.parse((opts?.body as string) ?? '{}'), { uid: null, role: null, perms: [], db }); persistNow(); return json(out ?? null); }
    catch (e) { return json({ message: (e as Error).message }, 400); }
  }
  return json(views[path] ? views[path](db) : []);
}
