import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { run } from '@/features/common/queries';
import { signedUrl } from '@/features/materials/upload';
import { useAction } from '@/features/common/useAction';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';
import { useState } from 'react';

interface Mat { id: string; title: string; category: string; kind: string; storage_path: string | null; external_url: string | null; created_at: string; courses: { title: string } | null }
export function StudentMaterialsPage() {
  const q = useQuery({ queryKey: ['all-materials'], queryFn: () => run<Mat[]>(supabase.from('study_materials').select('id,title,category,kind,storage_path,external_url,created_at,courses(title)').eq('status', 'published').order('created_at', { ascending: false }).limit(300)) });
  const [cat, setCat] = useState(''); const [err, setErr] = useState('');
  const rows = (q.data ?? []).filter((m) => !cat || m.category === cat);
  const open = async (m: Mat) => { setErr(''); try { window.open(m.kind === 'link' ? m.external_url! : await signedUrl(m.storage_path!), '_blank', 'noopener'); } catch (e) { setErr(friendlyError(e)); } };
  return (
    <div><PageHeader title="Study materials" subtitle="Notes, question papers and assignments from all your active courses." />
      <div className="mb-3 flex flex-wrap gap-2">{[['', 'All'], ['notes', 'Notes'], ['question_paper', 'Question papers'], ['assignment', 'Assignments'], ['resource', 'Resources']].map(([v, l]) => <Button key={v} variant={cat === v ? 'navy' : 'outline'} onClick={() => setCat(v)} aria-pressed={cat === v}>{l}</Button>)}</div>
      {err && <p role="alert" className="mb-2 text-sm text-red-700">{err}</p>}
      <DataTable rows={rows} empty={q.isLoading ? 'Loading…' : 'No materials yet'} columns={[{ header: 'Title', primary: true, cell: (m) => m.title }, { header: 'Course', cell: (m) => m.courses?.title }, { header: 'Type', cell: (m) => <Badge tone="blue">{m.category.replace('_', ' ')}</Badge> }, { header: 'Added', cell: (m) => formatIST(m.created_at, { dateStyle: 'medium' }) }, { header: '', cell: (m) => <Button variant="outline" onClick={() => open(m)}>{m.kind === 'link' ? 'Open link' : 'View / download'}</Button> }]} /></div>
  );
}

export function StudentAnnouncementsPage() {
  const ann = useQuery({ queryKey: ['stu-ann'], queryFn: () => run<{ id: string; title: string; body: string; published_at: string; courses: { title: string } | null }[]>(supabase.from('announcements').select('id,title,body,published_at,courses(title)').order('published_at', { ascending: false }).limit(50)) });
  const notes = useQuery({ queryKey: ['stu-notes'], queryFn: () => run<{ id: string; title: string; created_at: string; read_at: string | null }[]>(supabase.from('notifications').select('id,title,created_at,read_at').order('created_at', { ascending: false }).limit(30)) });
  const a = useAction(['stu-notes', 'notifications']);
  const unread = (notes.data ?? []).filter((n) => !n.read_at);
  return (
    <div className="space-y-5"><PageHeader title="Announcements and notifications" actions={!!unread.length && <Button variant="outline" disabled={a.busy} onClick={() => a.run(() => supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null), 'All marked as read.')}>Mark all read</Button>} /><Notice msg={a.msg} />
      <Card><h2 className="mb-2 font-head font-bold">Notifications</h2><ul className="divide-y divide-line text-sm">{notes.data?.map((n) => <li key={n.id} className="flex items-center justify-between gap-2 py-2"><span className={n.read_at ? 'text-muted' : 'font-semibold'}>{n.title}</span><span className="text-xs text-muted">{formatIST(n.created_at, { dateStyle: 'medium' })}</span></li>)}{!notes.data?.length && <li className="py-2 text-muted">Nothing yet</li>}</ul></Card>
      <h2 className="font-head text-xl font-bold">From your teachers</h2>
      <ul className="space-y-3">{ann.data?.map((x) => <li key={x.id}><Card className="p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-head font-bold">{x.title}</h3><span className="text-xs text-muted">{formatIST(x.published_at, { dateStyle: 'medium' })}</span></div><p className="text-sm">{x.body}</p><p className="mt-1 text-xs text-muted">{x.courses?.title ?? 'Everyone'}</p></Card></li>)}{!ann.data?.length && <li className="text-sm text-muted">No announcements</li>}</ul></div>
  );
}
