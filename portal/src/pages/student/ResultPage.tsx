import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/common/Badge';
import { ErrorState } from '@/components/common/States';

interface R { title: string; score: number; total_marks: number; passing_marks: number; passed: boolean; correct: number; wrong: number; unattempted: number; questions: { id: string; body: string; marks: number; selected_option_id: string | null; correct_option_id: string; is_correct: boolean; marks_awarded: number; explanation: string | null; options: { id: string; body: string }[] }[] }

export default function ResultPage() {
  const { attemptId } = useParams();
  const q = useQuery({ queryKey: ['result', attemptId], queryFn: async () => { const { data, error } = await supabase.rpc('get_attempt_result', { p_attempt: attemptId }); if (error) throw error; return data as R; }, retry: false });
  if (q.isError) return <div className="space-y-3"><ErrorState message={friendlyError(q.error)} /><Button asChild variant="outline"><Link to="/student/tests">Back to tests</Link></Button></div>;
  const r = q.data; if (!r) return <p>Loading…</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card><h1 className="font-head text-2xl font-extrabold">{r.title}</h1>
        <p className="mt-1 font-head text-4xl font-extrabold">{r.score}<span className="text-xl text-muted"> / {r.total_marks}</span> <Badge tone={r.passed ? 'green' : 'red'}>{r.passed ? 'passed' : 'not passed'}</Badge></p>
        <p className="mt-2 text-sm text-muted">{r.correct} correct · {r.wrong} wrong · {r.unattempted} not attempted · pass mark {r.passing_marks}</p></Card>
      {r.questions.map((x, i) => (
        <Card key={x.id}><p className="mb-2 font-semibold"><span className="mr-2 text-muted">Q{i + 1}.</span>{x.body} <span className="text-sm font-normal text-muted">({x.marks_awarded}/{x.marks})</span></p>
          <ul className="space-y-1">{x.options.map((o) => <li key={o.id} className={`rounded-lg px-3 py-2 text-sm ${o.id === x.correct_option_id ? 'bg-green-100 font-semibold text-green-900' : o.id === x.selected_option_id ? 'bg-red-100 text-red-900' : 'bg-cream'}`}>{o.body}{o.id === x.correct_option_id && ' ✓ correct'}{o.id === x.selected_option_id && o.id !== x.correct_option_id && ' ✗ your answer'}</li>)}</ul>
          {!x.selected_option_id && <p className="mt-1 text-sm text-muted">Not answered</p>}{x.explanation && <p className="mt-2 rounded-lg bg-gold-soft p-3 text-sm"><b>Why:</b> {x.explanation}</p>}</Card>))}
      <Button asChild variant="outline"><Link to="/student/tests">Back to tests</Link></Button><Button asChild variant="navy" className="ml-2"><Link to="/student/performance">See my performance</Link></Button>
    </div>
  );
}
