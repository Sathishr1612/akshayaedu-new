import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { formatIST } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface Row { id: string; status: 'present' | 'absent' | 'late'; class_schedules: { topic: string; starts_at: string; courses: { title: string } | null } | null }
export default function AttendanceViewPage() {
  const q = useQuery({ queryKey: ['my-attendance'], queryFn: () => run<Row[]>(supabase.from('attendance').select('id,status,class_schedules(topic,starts_at,courses(title))').limit(500)) });
  const rows = [...(q.data ?? [])].sort((a, b) => (b.class_schedules?.starts_at ?? '').localeCompare(a.class_schedules?.starts_at ?? ''));
  const byCourse = new Map<string, { total: number; ok: number }>();
  rows.forEach((r) => { const k = r.class_schedules?.courses?.title ?? 'Course'; const v = byCourse.get(k) ?? { total: 0, ok: 0 }; v.total++; if (r.status !== 'absent') v.ok++; byCourse.set(k, v); });
  return (
    <div className="space-y-4"><PageHeader title="Attendance" subtitle="Present and late both count as attended." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[...byCourse].map(([t, v]) => <Card key={t}><p className="text-sm text-muted">{t}</p><p className="font-head text-3xl font-extrabold">{Math.round((100 * v.ok) / v.total)}%</p><p className="text-sm text-muted">{v.ok} of {v.total} classes</p></Card>)}</div>
      <DataTable rows={rows} empty={q.isLoading ? 'Loading…' : 'No attendance recorded yet'} columns={[
        { header: 'Class', primary: true, cell: (r) => r.class_schedules?.topic }, { header: 'Course', cell: (r) => r.class_schedules?.courses?.title },
        { header: 'Date', cell: (r) => r.class_schedules ? formatIST(r.class_schedules.starts_at, { dateStyle: 'medium' }) : '' }, { header: 'Status', cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }]} /></div>
  );
}
