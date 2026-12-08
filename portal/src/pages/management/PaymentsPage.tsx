import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { exportToExcel } from '@/utils/excel';
import { formatINR, formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface Row { id: string; amount_paise: number; status: string; method: string; receipt_no: string | null; reference: string | null; created_at: string; captured_at: string | null; student_profiles: { student_code: string; profiles: { full_name: string } | null } | null; courses: { title: string } | null }

export default function PaymentsPage() {
  const q = useQuery({ queryKey: ['payments'], queryFn: () => run<Row[]>(supabase.from('payments').select('id,amount_paise,status,method,receipt_no,reference,created_at,captured_at,student_profiles(student_code,profiles(full_name)),courses(title)').order('created_at', { ascending: false }).limit(1000)) });
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const rows = useMemo(() => (q.data ?? []).filter((r) => (!status || r.status === status) && (!from || r.created_at >= from) && (!to || r.created_at <= to + 'T23:59:59')), [q.data, status, from, to]);
  const total = rows.filter((r) => r.status === 'captured').reduce((s, r) => s + r.amount_paise, 0);
  return (
    <div>
      <PageHeader title="Payments" subtitle={`Collected in view: ${formatINR(total)}`} actions={<Button variant="outline" onClick={() => exportToExcel('payments', [{ header: 'Receipt', key: 'r' }, { header: 'Date', key: 'd' }, { header: 'Student', key: 's', width: 26 }, { header: 'Course', key: 'c', width: 30 }, { header: 'Amount (INR)', key: 'a' }, { header: 'Method', key: 'm' }, { header: 'Status', key: 'st' }, { header: 'Reference', key: 'ref' }],
        rows.map((r) => ({ r: r.receipt_no, d: formatIST(r.created_at, { dateStyle: 'medium' }), s: r.student_profiles?.profiles?.full_name, c: r.courses?.title, a: r.amount_paise / 100, m: r.method, st: r.status, ref: r.reference })))}>Export Excel</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select aria-label="Filter by status" className="min-h-[44px] rounded-xl border border-line bg-white px-3 capitalize" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{['captured', 'pending', 'created', 'failed', 'refunded'].map((s) => <option key={s}>{s}</option>)}</select>
        <label className="text-sm">From <input type="date" className="min-h-[44px] rounded-xl border border-line px-2" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-sm">To <input type="date" className="min-h-[44px] rounded-xl border border-line px-2" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <DataTable rows={rows} empty={q.isLoading ? 'Loading…' : 'No payments'} columns={[
        { header: 'Student', primary: true, cell: (r) => r.student_profiles?.profiles?.full_name },
        { header: 'Course', cell: (r) => r.courses?.title },
        { header: 'Amount', cell: (r) => formatINR(r.amount_paise) },
        { header: 'Method', cell: (r) => <>{r.method.replace('_', ' ')} {r.reference?.startsWith('DEMO') && <Badge tone="amber">simulated</Badge>}</> },
        { header: 'Status', cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
        { header: 'Receipt', cell: (r) => r.receipt_no ?? '–' },
        { header: 'Date', cell: (r) => formatIST(r.captured_at ?? r.created_at, { dateStyle: 'medium' }) },
      ]} />
    </div>
  );
}
