import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { run, useCoursesLite } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { useAuth } from '@/features/auth/AuthProvider';
import { exportToExcel } from '@/utils/excel';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/Field';
import { Modal } from '@/components/common/Modal';
import { Notice, type Msg } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface T { id: string; course_id: string; title: string; kind: string; delivery: 'online' | 'offline'; duration_minutes: number | null; total_marks: number; passing_marks: number; negative_marking: number; max_attempts: number; status: string; results_published: boolean; results_visibility: string; created_at: string; courses: { title: string } | null }
interface Q { id: string; body: string; subject_id: string; topic_id: string | null; default_marks: number }
const sel = 'min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base';

function CreateTest({ onDone }: { onDone: () => void }) {
  const { state } = useAuth();
  const courses = useCoursesLite();
  const [f, setF] = useState({ course: '', title: '', delivery: 'online', duration: '30', passing: '0', neg: '0', attempts: '1', vis: 'manual', total: '50' });
  const [picked, setPicked] = useState<string[]>([]);
  const course = courses.data?.find((c) => c.id === f.course);
  const bank = useQuery({ enabled: !!course, queryKey: ['bank-for', course?.subject_id], queryFn: () => run<Q[]>(supabase.from('questions').select('id,body,subject_id,topic_id,default_marks').eq('is_active', true).eq('subject_id', course!.subject_id!)) });
  const [msg, setMsg] = useState<Msg>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    if (f.delivery === 'online' && !picked.length) return setMsg({ ok: false, text: 'Pick at least one question from the bank.' });
    setBusy(true);
    try {
      const marks = (bank.data ?? []).filter((q) => picked.includes(q.id)).reduce((s, q) => s + Number(q.default_marks), 0);
      const total = f.delivery === 'online' ? marks : Number(f.total);
      if (Number(f.passing) > total) throw new Error('Passing marks cannot exceed total marks.');
      const t = await supabase.from('tests').insert({ course_id: f.course, title: f.title.trim(), delivery: f.delivery, duration_minutes: f.delivery === 'online' ? Number(f.duration) : null, total_marks: total, passing_marks: Number(f.passing), negative_marking: Number(f.neg) / 100, max_attempts: Number(f.attempts), results_visibility: f.vis, status: 'draft', comparison_key: `${f.course.slice(0, 8)}-${f.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, created_by: state!.profile.id }).select('id').single();
      if (t.error) throw t.error;
      if (f.delivery === 'online') {
        const rows = (bank.data ?? []).filter((q) => picked.includes(q.id)).map((q, i) => ({ test_id: t.data.id, question_id: q.id, position: i, marks: q.default_marks }));
        const r = await supabase.from('test_questions').insert(rows); if (r.error) throw r.error;
      }
      onDone();
    } catch (err) { setMsg({ ok: false, text: friendlyError(err) }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3"><Notice msg={msg} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="tc" label="Course"><select id="tc" required className={sel} value={f.course} onChange={(e) => { setF({ ...f, course: e.target.value }); setPicked([]); }}><option value="">Select</option>{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
        <Field id="tt" label="Test title"><Input id="tt" required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field id="td" label="Type"><select id="td" className={sel} value={f.delivery} onChange={(e) => setF({ ...f, delivery: e.target.value })}><option value="online">Online MCQ (timed)</option><option value="offline">Offline paper (enter marks later)</option></select></Field>
        {f.delivery === 'online' ? <Field id="tdu" label="Duration (minutes)"><Input id="tdu" type="number" min={1} max={300} value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} /></Field> : <Field id="ttot" label="Total marks"><Input id="ttot" type="number" min={1} value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} /></Field>}
        <Field id="tp" label="Passing marks"><Input id="tp" type="number" min={0} value={f.passing} onChange={(e) => setF({ ...f, passing: e.target.value })} /></Field>
        {f.delivery === 'online' && <>
          <Field id="tn" label="Negative marking (% of marks lost per wrong answer)"><select id="tn" className={sel} value={f.neg} onChange={(e) => setF({ ...f, neg: e.target.value })}><option value="0">None</option><option value="25">25%</option><option value="33">33%</option><option value="50">50%</option></select></Field>
          <Field id="ta" label="Attempts allowed"><Input id="ta" type="number" min={1} max={20} value={f.attempts} onChange={(e) => setF({ ...f, attempts: e.target.value })} /></Field></>}
        <Field id="tv" label="Show results to students"><select id="tv" className={sel} value={f.vis} onChange={(e) => setF({ ...f, vis: e.target.value })}><option value="manual">When I publish them</option><option value="immediate">Immediately after submission</option></select></Field>
      </div>
      {f.delivery === 'online' && course && (
        <fieldset className="rounded-xl border border-line"><legend className="px-2 text-sm font-semibold text-navy">Questions from the bank ({picked.length} selected)</legend>
          {!course.subject_id && <p className="p-3 text-sm text-muted">This course has no single subject, so no bank questions match.</p>}
          <ul className="max-h-64 divide-y divide-line overflow-y-auto">{bank.data?.map((q) => (
            <li key={q.id}><label className="flex min-h-[44px] items-start gap-3 p-3 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5" checked={picked.includes(q.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, q.id] : picked.filter((x) => x !== q.id))} /><span>{q.body} <span className="text-muted">({q.default_marks} mk)</span></span></label></li>))}</ul></fieldset>)}
      <Button type="submit" variant="navy" disabled={busy}>{busy ? 'Saving…' : 'Save as draft'}</Button></form>
  );
}

function Results({ t }: { t: T }) {
  const q = useQuery({ queryKey: ['test-results', t.id], queryFn: () => run<{ id: string; student_id: string; attempt_no: number; score: number; total_marks: number; status: string; student_profiles: { student_code: string; profiles: { full_name: string } | null } | null }[]>(supabase.from('test_attempts').select('id,student_id,attempt_no,score,total_marks,status,student_profiles(student_code,profiles(full_name))').eq('test_id', t.id).eq('status', 'submitted')) });
  const rows = (q.data ?? []).map((r) => ({ ...r, pct: Math.round((1000 * r.score) / r.total_marks) / 10 })).sort((a, b) => b.pct - a.pct);
  const avg = rows.length ? Math.round(rows.reduce((s, r) => s + r.pct, 0) / rows.length) : 0; const pass = rows.filter((r) => r.score >= t.passing_marks).length;
  return (
    <div className="space-y-3 text-sm"><p><b>{rows.length}</b> submissions · average <b>{avg}%</b> · passed <b>{pass}</b></p>
      <Button variant="outline" onClick={() => exportToExcel(`results-${t.title.slice(0, 20)}`, [{ header: 'Student ID', key: 'c' }, { header: 'Name', key: 'n', width: 28 }, { header: 'Attempt', key: 'a' }, { header: 'Score', key: 's' }, { header: 'Out of', key: 'o' }, { header: 'Percent', key: 'p' }], rows.map((r) => ({ c: r.student_profiles?.student_code, n: r.student_profiles?.profiles?.full_name, a: r.attempt_no, s: r.score, o: r.total_marks, p: r.pct })))}>Export Excel</Button>
      <ul className="divide-y divide-line">{rows.map((r) => <li key={r.id} className="flex justify-between gap-2 py-2"><span>{r.student_profiles?.profiles?.full_name} <span className="text-muted">attempt {r.attempt_no}</span></span><span><b>{r.score}/{r.total_marks}</b> <Badge tone={r.pct >= 70 ? 'green' : r.pct >= 40 ? 'amber' : 'red'}>{r.pct}%</Badge></span></li>)}
        {!rows.length && <li className="py-3 text-muted">No submissions yet.</li>}</ul></div>
  );
}

function OfflineMarks({ t }: { t: T }) {
  const { state } = useAuth();
  const students = useQuery({ queryKey: ['om-students', t.course_id], queryFn: () => run<{ student_id: string; student_profiles: { student_code: string; profiles: { full_name: string } | null } | null }[]>(supabase.from('enrollments').select('student_id,student_profiles(student_code,profiles(full_name))').eq('course_id', t.course_id).eq('status', 'active')) });
  const marks = useQuery({ queryKey: ['om-marks', t.id], queryFn: () => run<{ student_id: string; marks_obtained: number }[]>(supabase.from('offline_marks').select('student_id,marks_obtained').eq('test_id', t.id)) });
  const [vals, setVals] = useState<Record<string, string>>({}); const a = useAction(['om-marks']);
  const val = (id: string) => vals[id] ?? String(marks.data?.find((m) => m.student_id === id)?.marks_obtained ?? '');
  const save = () => {
    const rows = Object.entries(vals).filter(([, v]) => v !== '').map(([student_id, v]) => ({ test_id: t.id, student_id, marks_obtained: Number(v), entered_by: state!.profile.id }));
    if (rows.some((r) => r.marks_obtained < 0 || r.marks_obtained > t.total_marks)) return a.setMsg({ ok: false, text: `Marks must be between 0 and ${t.total_marks}.` });
    return a.run(() => supabase.from('offline_marks').upsert(rows, { onConflict: 'test_id,student_id' }), 'Marks saved.');
  };
  return (
    <div className="space-y-3"><Notice msg={a.msg} /><p className="text-sm text-muted">Out of {t.total_marks}. Pass mark {t.passing_marks}.</p>
      <ul className="divide-y divide-line">{students.data?.map((s) => <li key={s.student_id} className="flex items-center justify-between gap-2 py-2 text-sm"><span>{s.student_profiles?.profiles?.full_name}</span><Input aria-label={`Marks for ${s.student_profiles?.profiles?.full_name}`} className="w-24" type="number" min={0} max={t.total_marks} value={val(s.student_id)} onChange={(e) => setVals({ ...vals, [s.student_id]: e.target.value })} /></li>)}</ul>
      <Button variant="navy" disabled={a.busy || !Object.keys(vals).length} onClick={save}>Save marks</Button></div>
  );
}

function Retest({ t, onDone }: { t: T; onDone: () => void }) {
  const q = useQuery({ queryKey: ['retest-cands', t.id], queryFn: () => run<{ student_id: string; score: number; student_profiles: { profiles: { full_name: string } | null } | null }[]>(supabase.from('test_attempts').select('student_id,score,student_profiles(profiles(full_name))').eq('test_id', t.id).eq('status', 'submitted')) });
  const weak = (q.data ?? []).filter((r) => r.score < t.passing_marks);
  const [picked, setPicked] = useState<string[]>([]); const a = useAction(['tests']);
  return (
    <div className="space-y-3"><Notice msg={a.msg} /><p className="text-sm text-muted">Students below the pass mark ({t.passing_marks}). The retest uses the same questions, so the two scores can be compared fairly.</p>
      <ul className="divide-y divide-line">{weak.map((r) => <li key={r.student_id}><label className="flex min-h-[44px] items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={picked.includes(r.student_id)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.student_id] : picked.filter((x) => x !== r.student_id))} />{r.student_profiles?.profiles?.full_name} <span className="text-muted">scored {r.score}</span></label></li>)}
        {!weak.length && <li className="py-3 text-sm text-muted">Nobody is below the pass mark.</li>}</ul>
      <Button variant="navy" disabled={a.busy || !picked.length} onClick={async () => { if (await a.run(() => supabase.rpc('create_retest', { p_source: t.id, p_students: picked }), 'Retest assigned.')) onDone(); }}>Assign retest to {picked.length} student(s)</Button></div>
  );
}

export default function TestsPage() {
  const q = useQuery({ queryKey: ['tests'], queryFn: () => run<T[]>(supabase.from('tests').select('*, courses(title)').order('created_at', { ascending: false }).limit(300)) });
  const a = useAction(['tests']);
  const [modal, setModal] = useState<{ kind: 'create' } | { kind: 'results' | 'marks' | 'retest'; t: T } | null>(null);
  const rows = useMemo(() => q.data ?? [], [q.data]);
  const publish = async (t: T) => {
    if (t.delivery === 'online') {
      const tq = await supabase.from('test_questions').select('question_id').eq('test_id', t.id);
      if (!tq.data?.length) return a.setMsg({ ok: false, text: 'Add at least one question before publishing.' });
      const keys = await supabase.from('question_answer_keys').select('question_id').in('question_id', tq.data.map((x: { question_id: string }) => x.question_id));
      if ((keys.data?.length ?? 0) < tq.data.length) return a.setMsg({ ok: false, text: 'Every question needs a correct answer before publishing.' });
    }
    return a.run(() => supabase.from('tests').update({ status: 'published' }).eq('id', t.id), 'Test published. Enrolled students were notified.');
  };
  return (
    <div>
      <PageHeader title="Tests and results" subtitle="Online tests are scored on the server. Answers stay hidden until you publish results." actions={<Button variant="navy" onClick={() => setModal({ kind: 'create' })}>Create test</Button>} />
      <div className="mb-3"><Notice msg={a.msg} /></div>
      <DataTable rows={rows} empty={q.isLoading ? 'Loading…' : 'No tests yet'} columns={[
        { header: 'Test', primary: true, cell: (t) => t.title }, { header: 'Course', cell: (t) => t.courses?.title },
        { header: 'Type', cell: (t) => `${t.delivery}${t.kind !== 'exam' ? ' · ' + t.kind : ''}${t.duration_minutes ? ` · ${t.duration_minutes} min` : ''} · ${t.total_marks} marks` },
        { header: 'Status', cell: (t) => <span className="flex flex-wrap gap-1"><Badge tone={statusTone(t.status)}>{t.status}</Badge>{t.status === 'published' && <Badge tone={t.results_published ? 'green' : 'amber'}>{t.results_published ? 'results published' : 'results hidden'}</Badge>}</span> },
        { header: 'Created', cell: (t) => formatIST(t.created_at, { dateStyle: 'medium' }) },
        { header: 'Actions', cell: (t) => (
          <div className="flex flex-wrap gap-2">
            {t.status === 'draft' && <Button disabled={a.busy} onClick={() => publish(t)}>Publish</Button>}
            {t.delivery === 'offline' && t.status === 'published' && <Button variant="outline" onClick={() => setModal({ kind: 'marks', t })}>Enter marks</Button>}
            {t.delivery === 'online' && t.status === 'published' && <Button variant="outline" onClick={() => setModal({ kind: 'results', t })}>Results</Button>}
            {t.status === 'published' && <Button variant="outline" disabled={a.busy} onClick={() => a.run(() => supabase.from('tests').update({ results_published: !t.results_published }).eq('id', t.id), t.results_published ? 'Results hidden again.' : 'Results published to students.')}>{t.results_published ? 'Hide results' : 'Publish results'}</Button>}
            {t.delivery === 'online' && t.status === 'published' && t.kind !== 'practice' && <Button variant="ghost" onClick={() => setModal({ kind: 'retest', t })}>Retest</Button>}
          </div>) },
      ]} />
      <Modal open={modal?.kind === 'create'} title="Create test" onClose={() => setModal(null)}>{modal?.kind === 'create' && <CreateTest onDone={() => { setModal(null); a.run(async () => ({ error: null }), 'Draft saved. Publish it when ready.'); }} />}</Modal>
      <Modal open={modal?.kind === 'results'} title={`Results · ${modal && 't' in modal ? modal.t.title : ''}`} onClose={() => setModal(null)}>{modal?.kind === 'results' && <Results t={modal.t} />}</Modal>
      <Modal open={modal?.kind === 'marks'} title={`Offline marks · ${modal && 't' in modal ? modal.t.title : ''}`} onClose={() => setModal(null)}>{modal?.kind === 'marks' && <OfflineMarks t={modal.t} />}</Modal>
      <Modal open={modal?.kind === 'retest'} title="Assign retest" onClose={() => setModal(null)}>{modal?.kind === 'retest' && <Retest t={modal.t} onDone={() => setModal(null)} />}</Modal>
    </div>
  );
}
