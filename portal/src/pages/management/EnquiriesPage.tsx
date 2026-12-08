import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { exportToExcel } from '@/utils/excel';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/common/Modal';
import { Notice } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface Row { id: string; student_name: string; phone: string; email: string | null; grade: number | null; interested_course: string | null; interested_subject: string | null; mode_preference: string | null; preferred_batch: string | null; message: string | null; status: string; internal_notes: string | null; created_at: string }
const STATUSES = ['new', 'contacted', 'interested', 'enrolled', 'closed'];

export default function EnquiriesPage() {
  const q = useQuery({ queryKey: ['enquiries'], queryFn: () => run<Row[]>(supabase.from('enquiries').select('*').order('created_at', { ascending: false }).limit(1000)) });
  const a = useAction(['enquiries', 'dashboard']);
  const [search, setSearch] = useState(''); const [status, setStatus] = useState('');
  const [note, setNote] = useState<Row | null>(null); const [text, setText] = useState('');
  const rows = useMemo(() => (q.data ?? []).filter((r) => (!status || r.status === status) && (!search || `${r.student_name} ${r.phone} ${r.email ?? ''} ${r.interested_course ?? ''}`.toLowerCase().includes(search.toLowerCase()))), [q.data, search, status]);
  return (
    <div>
      <PageHeader title="Admission enquiries" subtitle={`${rows.length} shown`} actions={<Button variant="outline" onClick={() => exportToExcel('enquiries', [{ header: 'Date', key: 'at' }, { header: 'Name', key: 'n', width: 26 }, { header: 'Phone', key: 'p' }, { header: 'Email', key: 'e', width: 28 }, { header: 'Class', key: 'g' }, { header: 'Interest', key: 'i', width: 28 }, { header: 'Mode', key: 'm' }, { header: 'Status', key: 's' }, { header: 'Message', key: 'msg', width: 40 }, { header: 'Notes', key: 'notes', width: 40 }],
        rows.map((r) => ({ at: formatIST(r.created_at, { dateStyle: 'medium' }), n: r.student_name, p: r.phone, e: r.email, g: r.grade, i: r.interested_course, m: r.mode_preference, s: r.status, msg: r.message, notes: r.internal_notes })))}>Export Excel</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input aria-label="Search enquiries" className="max-w-xs" placeholder="Search name, phone, course" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Filter by status" className="min-h-[44px] rounded-xl border border-line bg-white px-3 capitalize" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      <div className="mb-3"><Notice msg={a.msg} /></div>
      <DataTable rows={rows} empty={q.isLoading ? 'Loading…' : 'No enquiries'} columns={[
        { header: 'Name', primary: true, cell: (r) => <>{r.student_name} {r.grade && <span className="text-sm font-normal text-muted">Class {r.grade}</span>}</> },
        { header: 'Phone', cell: (r) => <a className="underline" href={`tel:${r.phone}`}>{r.phone}</a> },
        { header: 'Interested in', cell: (r) => r.interested_course ?? '–' },
        { header: 'Received', cell: (r) => formatIST(r.created_at, { dateStyle: 'medium' }) },
        { header: 'Status', cell: (r) => <select aria-label={`Status for ${r.student_name}`} className="min-h-[40px] rounded-lg border border-line bg-white px-2 capitalize" value={r.status} onChange={(e) => a.run(() => supabase.from('enquiries').update({ status: e.target.value }).eq('id', r.id), 'Status updated.')}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select> },
        { header: 'Notes', cell: (r) => <Button variant="outline" onClick={() => { setNote(r); setText(r.internal_notes ?? ''); }}>{r.internal_notes ? 'View / edit' : 'Add note'}</Button> },
        { header: 'Message', cell: (r) => <span className="line-clamp-2 max-w-xs">{r.message ?? '–'}</span> },
      ]} />
      <Modal open={!!note} title={`Notes · ${note?.student_name ?? ''}`} onClose={() => setNote(null)}>{note && <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await a.run(() => supabase.from('enquiries').update({ internal_notes: text.trim() || null }).eq('id', note.id), 'Note saved.')) setNote(null); }}>
        {note.message && <p className="rounded-xl bg-cream p-3 text-sm"><b>Enquiry:</b> {note.message}</p>}
        <textarea aria-label="Internal notes" rows={5} maxLength={2000} className="w-full rounded-xl border border-line p-3" value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" variant="navy" disabled={a.busy}>Save</Button></form>}</Modal>
      <span className="hidden"><Badge tone={statusTone('new')}>new</Badge></span>
    </div>
  );
}
