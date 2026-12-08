import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { run, useSubjects } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { useAuth } from '@/features/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/Field';
import { Modal } from '@/components/common/Modal';
import { Notice, type Msg } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface Q { id: string; subject_id: string; chapter_id: string | null; topic_id: string | null; body: string; difficulty: string; default_marks: number; is_active: boolean }
interface Ch { id: string; title: string; course_id: string; courses: { title: string; subject_id: string | null } | null }
interface Tp { id: string; title: string; chapter_id: string }
const sel = 'min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base';

function AddQuestion({ onDone }: { onDone: () => void }) {
  const { state } = useAuth();
  const subjects = useSubjects();
  const chapters = useQuery({ queryKey: ['qb-chapters'], queryFn: () => run<Ch[]>(supabase.from('chapters').select('id,title,course_id,courses(title,subject_id)')) });
  const topics = useQuery({ queryKey: ['qb-topics'], queryFn: () => run<Tp[]>(supabase.from('topics').select('id,title,chapter_id')) });
  const [f, setF] = useState({ subject: '', chapter: '', topic: '', body: '', opts: ['', '', '', ''], correct: 0, explanation: '', difficulty: 'medium', marks: '1' });
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<Msg>(null);
  const chs = (chapters.data ?? []).filter((c) => c.courses?.subject_id === f.subject);
  const tps = (topics.data ?? []).filter((t) => t.chapter_id === f.chapter);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    const options = f.opts.map((o) => o.trim()); if (options.some((o) => !o)) return setMsg({ ok: false, text: 'Fill all four options.' });
    if (new Set(options.map((o) => o.toLowerCase())).size < 4) return setMsg({ ok: false, text: 'Options must be different from each other.' });
    setBusy(true);
    try {
      const q = await supabase.from('questions').insert({ subject_id: f.subject, chapter_id: f.chapter || null, topic_id: f.topic || null, body: f.body.trim(), difficulty: f.difficulty, default_marks: Number(f.marks) || 1, created_by: state!.profile.id }).select('id').single();
      if (q.error) throw q.error;
      const o = await supabase.from('question_options').insert(options.map((body, i) => ({ question_id: q.data.id, position: i + 1, body }))).select('id,position');
      if (o.error) throw o.error;
      const correct = (o.data as { id: string; position: number }[]).find((x) => x.position === f.correct + 1)!;
      const k = await supabase.from('question_answer_keys').insert({ question_id: q.data.id, correct_option_id: correct.id, explanation: f.explanation.trim() || null });
      if (k.error) throw k.error;
      onDone();
    } catch (err) { setMsg({ ok: false, text: friendlyError(err) }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3"><Notice msg={msg} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id="qs" label="Subject"><select id="qs" required className={sel} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value, chapter: '', topic: '' })}><option value="">Select</option>{subjects.data?.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field id="qc" label="Chapter"><select id="qc" className={sel} value={f.chapter} onChange={(e) => setF({ ...f, chapter: e.target.value, topic: '' })}><option value="">None</option>{chs.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.courses?.title})</option>)}</select></Field>
        <Field id="qt" label="Topic"><select id="qt" className={sel} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })}><option value="">None</option>{tps.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></Field>
      </div>
      <Field id="qbody" label="Question"><textarea id="qbody" required rows={3} maxLength={4000} className="w-full rounded-xl border border-line p-3" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
      <fieldset className="space-y-2"><legend className="text-sm font-semibold text-navy">Options (select the correct one)</legend>
        {f.opts.map((o, i) => (<div key={i} className="flex items-center gap-2"><input type="radio" name="correct" aria-label={`Option ${i + 1} is correct`} className="h-5 w-5 accent-[#12324a]" checked={f.correct === i} onChange={() => setF({ ...f, correct: i })} />
          <Input aria-label={`Option ${i + 1}`} placeholder={`Option ${i + 1}`} value={o} onChange={(e) => setF({ ...f, opts: f.opts.map((x, j) => (j === i ? e.target.value : x)) })} /></div>))}</fieldset>
      <Field id="qex" label="Explanation (shown to students after results are published)"><Input id="qex" value={f.explanation} onChange={(e) => setF({ ...f, explanation: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="qd" label="Difficulty"><select id="qd" className={sel} value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value })}><option>easy</option><option>medium</option><option>hard</option></select></Field>
        <Field id="qm" label="Default marks"><Input id="qm" type="number" min={0.5} step={0.5} value={f.marks} onChange={(e) => setF({ ...f, marks: e.target.value })} /></Field></div>
      <Button type="submit" variant="navy" disabled={busy}>{busy ? 'Saving…' : 'Save question'}</Button></form>
  );
}

export default function QuestionBankPage() {
  const subjects = useSubjects();
  const q = useQuery({ queryKey: ['questions'], queryFn: () => run<Q[]>(supabase.from('questions').select('*').eq('is_active', true).order('created_at', { ascending: false }).limit(500)) });
  const topics = useQuery({ queryKey: ['qb-topics'], queryFn: () => run<Tp[]>(supabase.from('topics').select('id,title,chapter_id')) });
  const a = useAction(['questions']);
  const [add, setAdd] = useState(false); const [subject, setSubject] = useState(''); const [search, setSearch] = useState('');
  const rows = useMemo(() => (q.data ?? []).filter((r) => (!subject || r.subject_id === subject) && (!search || r.body.toLowerCase().includes(search.toLowerCase()))), [q.data, subject, search]);
  return (
    <div>
      <PageHeader title="Question bank" subtitle="Reusable MCQs. Correct answers are visible to teachers only; students never see them until results are published." actions={<Button variant="navy" onClick={() => setAdd(true)}>Add question</Button>} />
      <div className="mb-4 flex flex-wrap gap-2"><Input aria-label="Search questions" className="max-w-xs" placeholder="Search questions" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Filter by subject" className="min-h-[44px] rounded-xl border border-line bg-white px-3" value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">All subjects</option>{subjects.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      <div className="mb-3"><Notice msg={a.msg} /></div>
      <DataTable rows={rows} empty={q.isLoading ? 'Loading…' : 'No questions yet'} columns={[
        { header: 'Question', primary: true, cell: (r) => <span className="font-normal">{r.body}</span> },
        { header: 'Subject', cell: (r) => subjects.data?.find((s) => s.id === r.subject_id)?.name },
        { header: 'Topic', cell: (r) => topics.data?.find((t) => t.id === r.topic_id)?.title ?? '–' },
        { header: 'Level', cell: (r) => <Badge>{r.difficulty}</Badge> },
        { header: 'Marks', cell: (r) => r.default_marks },
        { header: '', cell: (r) => <Button variant="ghost" onClick={() => window.confirm('Remove this question from the bank? Existing tests keep it.') && a.run(() => supabase.from('questions').update({ is_active: false }).eq('id', r.id), 'Question archived.')}>Archive</Button> },
      ]} />
      <Modal open={add} title="Add MCQ" onClose={() => setAdd(false)}><AddQuestion onDone={() => { setAdd(false); a.run(async () => ({ error: null }), 'Question added to the bank.'); }} /></Modal>
    </div>
  );
}
