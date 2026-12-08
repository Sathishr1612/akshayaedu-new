import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { formatINR, formatIST } from '@/lib/utils';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface Row { reference: string | null; id: string; amount_paise: number; status: string; method: string; receipt_no: string | null; created_at: string; courses: { title: string } | null }
export default function PaymentHistoryPage() {
  const q = useQuery({ queryKey: ['my-payments'], queryFn: () => run<Row[]>(supabase.from('payments').select('id,amount_paise,status,method,receipt_no,reference,created_at,courses(title)').neq('status', 'created').order('created_at', { ascending: false })) });
  return (
    <div><PageHeader title="Payment history" />
      <DataTable rows={q.data ?? []} empty={q.isLoading ? 'Loading…' : 'No payments yet'} columns={[
        { header: 'Course', primary: true, cell: (r) => r.courses?.title }, { header: 'Amount', cell: (r) => formatINR(r.amount_paise) },
        { header: 'Method', cell: (r) => <>{r.method.replace('_', ' ')}{r.reference?.startsWith('DEMO') && <Badge tone="amber">simulated</Badge>}</> }, { header: 'Status', cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
        { header: 'Receipt', cell: (r) => r.receipt_no ?? '–' }, { header: 'Date', cell: (r) => formatIST(r.created_at, { dateStyle: 'medium' }) }]} /></div>
  );
}
