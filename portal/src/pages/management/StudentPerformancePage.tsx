import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '@/lib/supabase';
import { run, useCoursesLite } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { bandLabel, improvementText } from '@/features/tests/rules';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/forms/Field';
import { Notice } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { EmptyState } from '@/components/common/States';

interface P { lvl: string; subject_id: string; chapter_id: string | null; topic_id: string | null; total: number; correct: number; accuracy: number; band: string }
interface Imp { comparison_key: string; attempts: number; first_pct: number; latest_pct: number; delta: number | null; comparable: boolean }
const COLORS: Record<string, string> = { weak: '#b42318', average: '#e0a82e', strong: '#1b6b3a', insufficient_data: '#9aa5ae' };
const sel = 'min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base';

/** Teacher/admin view: per-student weak chapters, improvement, and a class-wide weak-chapter summary. */
export default function StudentPerformancePage() {
  const courses = useCoursesLite();
  const [course, setCourse] = useState(''); const [student, setStudent] = useState('');
  const students = useQuery({ enabled: !!course, queryKey: ['sp-students', course], queryFn: () => run<{ student_id: string; student_profiles: { student_code: string; profiles: { full_name: string } | null } | null }[]>(supabase.from('enrollments').select('student_id,student_profiles(student_code,profiles(full_name))').eq('course_id', course).eq('status', 'active')) });
  const names = useQuery({ queryKey: ['sp-names'], queryFn: async () => { const [c, t] = await Promise.all([supabase.from('chapters').select('id,title,course_id'), supabase.from('topics').select('id,title,chapter_id')]); return { chap: new Map((c.data ?? []).map((x: { id: string; title: string }) => [x.id, x.title])), topic: new Map((t.data ?? []).map((x: { id: string; title: string }) => [x.id, x.title])) }; } });
  const perf = useQuery({ enabled: !!student, queryKey: ['sp-perf', student], queryFn: () => run<P[]>(supabase.rpc('get_performance', { p_student: student })) });
  const imp = useQuery({ enabled: !!student, queryKey: ['sp-imp', student], queryFn: () => run<Imp[]>(supabase.rpc('get_improvement', { p_student: student })) });
  const mats = useQuery({ enabled: !!course, queryKey: ['sp-mats', course], queryFn: () => run<{ id: string; title: string; topic_id: string | null }[]>(supabase.from('study_materials').select('id,title,topic_id').eq('course_id', course).eq('status', 'published')) });
  const classWide = useQuery({ enabled: !!students.data?.length, queryKey: ['sp-class', course, students.data?.length], queryFn: async () => {
    const weak = new Map<string, number>();
    for (const s of students.data!) { const r = await run<P[]>(supabase.rpc('get_performance', { p_student: s.student_id })); r.filter((x) => x.lvl === 'chapter' && x.band === 'weak').forEach((x) => weak.set(x.chapter_id!, (weak.get(x.chapter_id!) ?? 0) + 1)); }
    return [...weak].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n);
  } });
  const a = useAction([]); const [mat, setMat] = useState(''); const [note, setNote] = useState('');
  const subj = (perf.data ?? []).filter((p) => p.lvl === 'subject').map((p) => ({ name: 'Overall', accuracy: p.accuracy, band: p.band }));
  const chapters = (perf.data ?? []).filter((p) => p.lvl === 'chapter');
  const weakTopics = (perf.data ?? []).filter((p) => p.lvl === 'topic' && p.band === 'weak');
  return (
    <div className="space-y-5"><PageHeader title="Student performance" subtitle="Rule-based analysis of test results: accuracy per chapter and topic, with minimum-data safeguards." />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="pc" label="Course"><select id="pc" className={sel} value={course} onChange={(e) => { setCourse(e.target.value); setStudent(''); }}><option value="">Select</option>{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
        <Field id="ps" label="Student"><select id="ps" className={sel} disabled={!course} value={student} onChange={(e) => setStudent(e.target.value)}><option value="">Select</option>{students.data?.map((s) => <option key={s.student_id} value={s.student_id}>{s.student_profiles?.profiles?.full_name}</option>)}</select></Field></div>
      {course && <Card><h2 className="mb-2 font-head font-bold">Chapters where many students are weak</h2>
        {classWide.isLoading ? <p className="text-sm text-muted">Calculating…</p> : classWide.data?.length ? <ul className="divide-y divide-line text-sm">{classWide.data.map((c) => <li key={c.id} className="flex justify-between py-2"><span>{names.data?.chap.get(c.id) ?? 'Chapter'}</span><Badge tone="red">{c.n} student(s) weak</Badge></li>)}</ul> : <p className="text-sm text-muted">No chapter has been flagged yet (needs enough published test data).</p>}</Card>}
      {student && (perf.isLoading ? <p>Loading…</p> : !perf.data?.length ? <EmptyState title="No submitted tests for this student yet" /> : <>
        <Card><h2 className="mb-2 font-head font-bold">Chapter accuracy</h2>
          <div className="h-56"><ResponsiveContainer><BarChart data={chapters.map((c) => ({ name: names.data?.chap.get(c.chapter_id!) ?? 'Chapter', accuracy: c.accuracy, band: c.band }))}><CartesianGrid strokeDasharray="3 3" stroke="#e6e0cf" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} unit="%" width={44} /><Tooltip formatter={(v) => `${v}%`} /><Bar dataKey="accuracy" radius={[6, 6, 0, 0]}>{chapters.map((c, i) => <Cell key={i} fill={COLORS[c.band]} />)}</Bar></BarChart></ResponsiveContainer></div>
          <p className="mt-1 text-sm text-muted">{subj[0] && `Overall ${subj[0].accuracy}% (${bandLabel[subj[0].band]})`}</p></Card>
        <Card><h2 className="mb-2 font-head font-bold">Improvement (comparable tests only)</h2>
          {imp.data?.length ? <ul className="space-y-2 text-sm">{imp.data.map((r) => <li key={r.comparison_key} className="rounded-xl bg-cream p-3">{r.attempts >= 2 && <b>{r.first_pct}% → {r.latest_pct}%. </b>}{improvementText(r)}</li>)}</ul> : <p className="text-sm text-muted">No comparable attempts yet.</p>}</Card>
        <Card><h2 className="mb-2 font-head font-bold">Weak topics and revision</h2><Notice msg={a.msg} />
          {weakTopics.length ? <ul className="mb-3 divide-y divide-line text-sm">{weakTopics.map((w) => <li key={w.topic_id} className="flex justify-between py-2"><span>{names.data?.topic.get(w.topic_id!)}</span><Badge tone="red">{w.accuracy}%</Badge></li>)}</ul> : <p className="mb-3 text-sm text-muted">No weak topics identified with enough data.</p>}
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><select aria-label="Revision material" className={sel} value={mat} onChange={(e) => setMat(e.target.value)}><option value="">Choose revision material</option>{mats.data?.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select>
            <Input aria-label="Note to student" placeholder="Note to student (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <Button variant="navy" disabled={!mat || a.busy} onClick={() => a.run(() => supabase.rpc('assign_revision', { p_student: student, p_material: mat, p_topic: weakTopics[0]?.topic_id ?? null, p_note: note || null }), 'Revision assigned. The student was notified.')}>Assign</Button></div></Card></>)}
    </div>
  );
}
