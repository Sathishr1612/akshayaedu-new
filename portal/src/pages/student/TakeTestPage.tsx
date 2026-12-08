import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { clockSkew, fmtClock, secondsLeft } from '@/features/tests/rules';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, FullPageSpinner } from '@/components/common/States';

interface Q { id: string; body: string; marks: number; selected_option_id: string | null; options: { id: string; body: string }[] }
interface Paper { expired: boolean; submitted: boolean; attempt_id: string; title: string; expires_at: string; server_now: string; negative_marking: number; questions: Q[] }

export default function TakeTestPage() {
  const { testId } = useParams();
  const nav = useNavigate(); const qc = useQueryClient();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [saving, setSaving] = useState(0);
  const [done, setDone] = useState<null | { visible: boolean; attempt: string }>(null);
  const skew = useRef(0); const submitted = useRef(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const { data: s, error: e1 } = await supabase.rpc('start_attempt', { p_test: testId });
      if (e1) return live && setError(friendlyError(e1));
      const { data: p, error: e2 } = await supabase.rpc('get_attempt_paper', { p_attempt: s.attempt_id });
      if (e2) return live && setError(friendlyError(e2));
      if (!live) return;
      if (p.submitted) return setDone({ visible: false, attempt: s.attempt_id });
      skew.current = clockSkew(p.server_now);
      setPaper({ ...p, attempt_id: s.attempt_id });
      setAnswers(Object.fromEntries((p.questions as Q[]).map((q) => [q.id, q.selected_option_id])));
    })();
    return () => { live = false; };
  }, [testId]);

  const finish = useCallback(async () => {
    if (!paper || submitted.current) return; submitted.current = true;
    const { data, error: e } = await supabase.rpc('submit_attempt', { p_attempt: paper.attempt_id });
    if (e) { submitted.current = false; return setError(friendlyError(e)); }
    qc.invalidateQueries({ queryKey: ['my-attempts'] });
    setDone({ visible: data.results_visible, attempt: paper.attempt_id });
  }, [paper, qc]);

  useEffect(() => {
    if (!paper || done) return;
    const tick = () => { const s = secondsLeft(paper.expires_at, skew.current); setLeft(s); if (s === 0) finish(); };
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, [paper, done, finish]);

  const choose = async (qid: string, oid: string) => {
    if (!paper) return;
    setAnswers((a) => ({ ...a, [qid]: oid })); setSaving((n) => n + 1);
    const { data, error: e } = await supabase.rpc('save_answer', { p_attempt: paper.attempt_id, p_question: qid, p_option: oid });
    setSaving((n) => n - 1);
    if (e) setError('Your last answer may not have been saved. Check your connection.');
    else if (data?.expired) finish();
    else setError(null);
  };

  if (done) return (
    <Card className="mx-auto max-w-lg text-center"><h1 className="font-head text-2xl font-extrabold">Test submitted</h1>
      <p className="mt-2 text-sm text-muted">{done.visible ? 'Your results are ready.' : 'Your teacher will publish the results soon.'}</p>
      <div className="mt-4 flex justify-center gap-2">{done.visible && <Button variant="navy" onClick={() => nav(`/student/tests/result/${done.attempt}`)}>View results</Button>}<Button variant="outline" onClick={() => nav('/student/tests')}>Back to tests</Button></div></Card>);
  if (error && !paper) return <div className="space-y-3"><ErrorState message={error} /><Button variant="outline" onClick={() => nav('/student/tests')}>Back to tests</Button></div>;
  if (!paper) return <FullPageSpinner />;
  const answered = Object.values(answers).filter(Boolean).length;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="sticky top-[60px] z-20 flex items-center justify-between gap-3 rounded-2xl bg-navy p-3 text-white shadow-card">
        <div className="min-w-0"><p className="truncate font-head font-bold">{paper.title}</p><p className="text-xs text-white/70">{answered}/{paper.questions.length} answered{saving > 0 ? ' · saving…' : ''}</p></div>
        <p role="timer" aria-live="off" className={`font-mono text-2xl font-bold ${left !== null && left < 60 ? 'text-red-300' : 'text-gold'}`}>{left === null ? '--:--' : fmtClock(left)}</p></div>
      {error && <ErrorState message={error} />}
      {paper.negative_marking > 0 && <p className="rounded-xl bg-gold-soft p-3 text-sm">Negative marking: a wrong answer loses {paper.negative_marking * 100}% of that question’s marks. Unanswered questions score zero.</p>}
      {paper.questions.map((q, i) => (
        <Card key={q.id}><fieldset><legend className="mb-3 text-base font-semibold"><span className="mr-2 text-muted">Q{i + 1}.</span>{q.body}<span className="ml-2 text-sm font-normal text-muted">[{q.marks} mark{q.marks > 1 ? 's' : ''}]</span></legend>
          <div className="space-y-2">{q.options.map((o) => (
            <label key={o.id} className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border p-3 ${answers[q.id] === o.id ? 'border-navy bg-gold-soft' : 'border-line bg-white'}`}>
              <input type="radio" name={q.id} className="h-5 w-5 accent-[#12324a]" checked={answers[q.id] === o.id} onChange={() => choose(q.id, o.id)} /><span>{o.body}</span></label>))}</div></fieldset></Card>))}
      <Button variant="navy" className="w-full" onClick={() => window.confirm(`Submit now? You answered ${answered} of ${paper.questions.length} questions. You cannot change answers after submitting.`) && finish()}>Submit test</Button>
    </div>
  );
}
