import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { isDemo } from '@/lib/env';
import { useAction } from '@/features/common/useAction';
import { Notice } from '@/components/common/Notice';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { EmptyState } from '@/components/common/States';

interface Row { id: string; status: string; valid_until: string | null; course_id: string; courses: { title: string; mode: string; schedule_summary: string | null; subjects: { name: string } | null; academic_classes: { name: string } | null } | null; batches: { name: string; timings: string | null } | null }

export default function MyCoursesPage() {
  const q = useQuery({ queryKey: ['my-courses'], queryFn: () => run<Row[]>(supabase.from('enrollments').select('id,status,valid_until,course_id,courses(title,mode,schedule_summary,subjects(name),academic_classes(name)),batches(name,timings)').in('status', ['active', 'pending']).order('created_at', { ascending: false })) });
  const a = useAction(['my-courses']);
  return (
    <div>
      <Notice msg={a.msg} />
      <PageHeader title="My courses" actions={<Button asChild variant="navy"><Link to="/student/browse">Browse courses</Link></Button>} />
      {!q.data?.length ? <EmptyState title={q.isLoading ? 'Loading…' : 'No courses yet'} hint="Browse courses and send an enrollment request." /> :
        <ul className="grid gap-4 sm:grid-cols-2">{q.data.map((e) => (
          <li key={e.id}><Card className="h-full"><div className="mb-2 flex gap-2"><Badge tone="blue">{e.courses?.mode}</Badge><Badge tone={statusTone(e.status)}>{e.status === 'pending' ? 'awaiting payment / approval' : e.status}</Badge></div>
            <h2 className="font-head text-lg font-bold">{e.courses?.title}</h2>
            <p className="text-sm text-muted">{e.courses?.academic_classes?.name} · {e.courses?.subjects?.name ?? 'All subjects'}</p>
            {e.batches && <p className="text-sm">Batch: {e.batches.name}{e.batches.timings ? ` · ${e.batches.timings}` : ''}</p>}
            {e.courses?.schedule_summary && <p className="text-sm">{e.courses.schedule_summary}</p>}
            {e.valid_until && <p className="text-sm text-muted">Valid until {formatIST(e.valid_until, { dateStyle: 'medium' })}</p>}
            {e.status === 'pending' && isDemo && <Button className="mt-3" disabled={a.busy} onClick={() => a.run(() => supabase.rpc('demo_simulate_payment', { p_enrollment: e.id }), 'SIMULATED payment complete.')}>Pay now (SIMULATED)</Button>}
            {e.status === 'active' && <Button asChild variant="navy" className="mt-3"><Link to={`/student/courses/${e.course_id}`}>Continue learning</Link></Button>}</Card></li>))}</ul>}
    </div>
  );
}
