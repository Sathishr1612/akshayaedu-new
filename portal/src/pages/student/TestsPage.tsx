import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { EmptyState } from '@/components/common/States';

interface T { id: string; title: string; kind: string; duration_minutes: number | null; total_marks: number; opens_at: string | null; closes_at: string | null; max_attempts: number; negative_marking: number; courses: { title: string } | null }
interface A { attempt_id: string; test_id: string; attempt_no: number; status: string; submitted_at: string | null; results_visible: boolean; score: number | null; total_marks: number | null }

export default function TestsPage() {
  const nav = useNavigate();
  const tests = useQuery({ queryKey: ['my-tests'], queryFn: () => run<T[]>(supabase.from('tests').select('id,title,kind,duration_minutes,total_marks,opens_at,closes_at,max_attempts,negative_marking,courses(title)').order('created_at', { ascending: false })) });
  const attempts = useQuery({ queryKey: ['my-attempts'], queryFn: () => run<A[]>(supabase.rpc('my_attempts')) });
  const now = Date.now();
  return (
    <div className="space-y-4"><PageHeader title="Tests and results" subtitle="Timed MCQ tests. The clock runs on the school's server, so reloading the page does not reset it." />
      {!tests.data?.length ? <EmptyState title={tests.isLoading ? 'Loading…' : 'No tests available'} hint="Tests from your enrolled courses appear here once your teacher publishes them." /> :
        <ul className="grid gap-4 md:grid-cols-2">{tests.data.map((t) => {
          const mine = (attempts.data ?? []).filter((a) => a.test_id === t.id);
          const open = mine.find((a) => a.status === 'in_progress');
          const used = mine.length;
          const notYet = t.opens_at && new Date(t.opens_at).getTime() > now; const closed = t.closes_at && new Date(t.closes_at).getTime() < now;
          return (
            <li key={t.id}><Card className="h-full"><div className="mb-2 flex gap-2"><Badge tone="blue">{t.kind}</Badge>{t.negative_marking > 0 && <Badge tone="amber">negative marking</Badge>}</div>
              <h2 className="font-head text-lg font-bold">{t.title}</h2><p className="text-sm text-muted">{t.courses?.title}</p>
              <p className="mt-2 text-sm">{t.duration_minutes} min · {t.total_marks} marks · attempts {used}/{t.max_attempts}</p>
              {t.closes_at && <p className="text-sm text-muted">Closes {formatIST(t.closes_at)}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {open ? <Button variant="navy" onClick={() => nav(`/student/tests/take/${t.id}`)}>Resume test</Button>
                  : notYet ? <span className="text-sm text-muted">Opens {formatIST(t.opens_at!)}</span>
                  : closed ? <span className="text-sm text-muted">Closed</span>
                  : used < t.max_attempts ? <Button variant="navy" onClick={() => window.confirm(`Start "${t.title}"? The ${t.duration_minutes}-minute timer begins now.`) && nav(`/student/tests/take/${t.id}`)}>Start test</Button>
                  : <span className="text-sm text-muted">No attempts left</span>}
              </div>
              {mine.filter((a) => a.status === 'submitted').map((a) => (
                <p key={a.attempt_id} className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2 text-sm">Attempt {a.attempt_no}:{' '}
                  {a.results_visible ? <><b>{a.score}/{a.total_marks}</b><Link className="font-semibold underline" to={`/student/tests/result/${a.attempt_id}`}>Review answers</Link></> : <span className="text-muted">submitted · results not published yet</span>}</p>))}
            </Card></li>);
        })}</ul>}
    </div>
  );
}
