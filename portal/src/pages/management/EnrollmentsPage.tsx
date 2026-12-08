import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { formatINR, formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/Field';
import { Modal } from '@/components/common/Modal';
import { Notice } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface Row { id: string; status: string; created_at: string; valid_until: string | null; student_id: string; course_id: string; student_profiles: { student_code: string; profiles: { full_name: string } | null } | null; courses: { title: string; fee_paise: number; mode: string } | null; batches: { name: string } | null }

export default function EnrollmentsPage() {
  const [status, setStatus] = useState('pending');
  const q = useQuery({ queryKey: ['enrollments', status], queryFn: () => run<Row[]>(supabase.from('enrollments').select('id,status,created_at,valid_until,student_id,course_id,student_profiles(student_code,profiles(full_name)),courses(title,fee_paise,mode),batches(name)').eq('status', status).order('created_at', { ascending: false }).limit(500)) });
  const a = useAction(['enrollments', 'dashboard']);
  const [approve, setApprove] = useState<Row | null>(null);
  const [amount, setAmount] = useState(''); const [method, setMethod] = useState('cash'); const [ref, setRef] = useState('');
  const open = (r: Row) => { setApprove(r); setAmount(String((r.courses?.fee_paise ?? 0) / 100)); setRef(''); };
  return (
    <div>
      <PageHeader title="Enrollments" subtitle="Access starts only after a verified online payment or an approved offline payment." />
      <div className="mb-3 flex flex-wrap gap-2" role="tablist">{['pending', 'active', 'revoked', 'cancelled', 'expired'].map((s) => <Button key={s} variant={s === status ? 'navy' : 'outline'} onClick={() => setStatus(s)} aria-pressed={s === status}>{s}</Button>)}</div>
      <div className="mb-3"><Notice msg={a.msg} /></div>
      <DataTable rows={q.data ?? []} empty={q.isLoading ? 'Loading…' : `No ${status} enrollments`} columns={[
        { header: 'Student', primary: true, cell: (r) => <>{r.student_profiles?.profiles?.full_name} <span className="text-sm font-normal text-muted">{r.student_profiles?.student_code}</span></> },
        { header: 'Course', cell: (r) => r.courses?.title },
        { header: 'Batch', cell: (r) => r.batches?.name ?? '–' },
        { header: 'Fee', cell: (r) => formatINR(r.courses?.fee_paise ?? 0) },
        { header: 'Requested', cell: (r) => formatIST(r.created_at, { dateStyle: 'medium' }) },
        { header: 'Status', cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
        { header: 'Actions', cell: (r) => <div className="flex flex-wrap gap-2">
          {r.status !== 'active' && r.status !== 'revoked' && <Button onClick={() => open(r)}>Record payment & approve</Button>}
          {(r.status === 'active' || r.status === 'pending') && <Button variant="outline" disabled={a.busy} onClick={() => { const reason = window.prompt('Reason for revoking access (required):'); if (reason?.trim()) a.run(() => supabase.rpc('set_enrollment_status', { p_enrollment: r.id, p_status: r.status === 'pending' ? 'cancelled' : 'revoked', p_reason: reason.trim() }), 'Enrollment updated.'); }}>{r.status === 'pending' ? 'Cancel' : 'Revoke'}</Button>}</div> },
      ]} />
      <Modal open={!!approve} title="Record offline payment" onClose={() => setApprove(null)}>{approve && (
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await a.run(() => supabase.rpc('approve_offline_payment', { p_enrollment: approve.id, p_amount_paise: Math.round(Number(amount) * 100), p_method: method, p_reference: ref.trim() || null }), 'Payment recorded; enrollment activated.')) setApprove(null); }}>
          <p className="text-sm">{approve.student_profiles?.profiles?.full_name} · {approve.courses?.title} · fee {formatINR(approve.courses?.fee_paise ?? 0)}</p>
          <Field id="amt" label="Amount received (₹)"><Input id="amt" type="number" min={0} step="1" required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field id="method" label="Method"><select id="method" className="min-h-[44px] w-full rounded-xl border border-line bg-white px-3" value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">Cash</option><option value="upi_offline">UPI</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></Field>
          <Field id="ref" label="Reference / receipt no."><Input id="ref" maxLength={120} value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
          <Button type="submit" variant="navy" disabled={a.busy}>Approve & activate</Button></form>)}</Modal>
    </div>
  );
}
