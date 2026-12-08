import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { run } from '@/features/common/queries';
import { bandLabel, improvementText } from '@/features/tests/rules';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { Notice, type Msg } from '@/components/common/Notice';
import { EmptyState } from '@/components/common/States';

interface P { lvl: 'subject' | 'chapter' | 'topic'; subject_id: string; chapter_id: string | null; topic_id: string | null; total: number; correct: number; accuracy: number; band: string }
interface Imp { comparison_key: string; attempts: number; first_pct: number; latest_pct: number; delta: number | null; comparable: boolean }
interface Rec { level: string; subject: string; chapter: string | null; topic: string | null; topic_id: string | null; accuracy: number; materials: { id: string; title: string; course_id: string }[]; practice_questions_available: number }
const COLORS: Record<string, string> = { weak: '#b42318', average: '#e0a82e', strong: '#1b6b3a', insufficient_data: '#9aa5ae' };

export default function PerformancePage() {
  const nav = useNavigate();
  const perf = useQuery({ queryKey: ['perf'], queryFn: () => run<P[]>(supabase.rpc('get_performance')) });
  const imp = useQuery({ queryKey: ['improvement'], queryFn: () => run<Imp[]>(supabase.rpc('get_improvement')) });
  const rec = useQuery({ queryKey: ['recs'], queryFn: () => run<Rec[]>(supabase.rpc('get_my_recommendations')) });
  const names = useQuery({ queryKey: ['perf-names'], queryFn: async () => {
    const [s, c, t] = await Promise.all([supabase.from('subjects').select('id,name'), supabase.from('chapters').select('id,title,course_id'), supabase.from('topics').select('id,title,chapter_id')]);
    return { subj: new Map((s.data ?? []).map((x) => [x.id, x.name as string])), chap: new Map((c.data ?? []).map((x) => [x.id, x as { title: string; course_id: string }])), topic: new Map((t.data ?? []).map((x) => [x.id, x as { title: string; chapter_id: string }])) };
  } });
  const [msg, setMsg] = useState<Msg>(null); const [busy, setBusy] = useState(false);

  const practise = async (topicId: string) => {
    const t = names.data?.topic.get(topicId); const course = t && names.data?.chap.get(t.chapter_id)?.course_id;
    if (!course) return setMsg({ ok: false, text: 'Could not find the course for this topic.' });
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc('generate_practice_test', { p_course: course, p_topic_ids: [topicId], p_count: 10 });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: friendlyError(error) });
    nav(`/student/tests/take/${data}`);
  };

  const rows = perf.data ?? [];
  const subjects = rows.filter((r) => r.lvl === 'subject').map((r) => ({ name: names.data?.subj.get(r.subject_id) ?? 'Subject', accuracy: r.accuracy, band: r.band }));
  const weakChapters = rows.filter((r) => r.lvl === 'chapter' && r.band === 'weak');
  const none = !perf.isLoading && !rows.length;
  return (
    <div className="space-y-5"><PageHeader title="My performance" subtitle="Based on your published test results. We only draw conclusions when there is enough data." />
      <Notice msg={msg} />
      {none ? <EmptyState title="No results yet" hint="Take a test and wait for your teacher to publish the results. Your strengths and weak topics will show up here." /> : <>
        <Card><h2 className="mb-2 font-head font-bold">Accuracy by subject</h2>
          <div className="h-60"><ResponsiveContainer><BarChart data={subjects}><CartesianGrid strokeDasharray="3 3" stroke="#e6e0cf" /><XAxis dataKey="name" tick={{ fontSize: 12 }} /><YAxis domain={[0, 100]} unit="%" width={44} /><Tooltip formatter={(v) => `${v}%`} /><Bar dataKey="accuracy" radius={[6, 6, 0, 0]}>{subjects.map((s, i) => <Cell key={i} fill={COLORS[s.band]} />)}</Bar></BarChart></ResponsiveContainer></div>
          <p className="mt-2 flex flex-wrap gap-3 text-xs">{Object.keys(bandLabel).map((b) => <span key={b} className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: COLORS[b] }} />{bandLabel[b]}</span>)}</p></Card>
        <Card><h2 className="mb-2 font-head font-bold">Chapters to focus on</h2>
          {weakChapters.length ? <ul className="divide-y divide-line">{weakChapters.map((c) => <li key={c.chapter_id} className="flex justify-between py-2 text-sm"><span>{names.data?.chap.get(c.chapter_id!)?.title ?? 'Chapter'}</span><Badge tone="red">{c.accuracy}%</Badge></li>)}</ul> : <p className="text-sm text-muted">No weak chapters identified yet.</p>}</Card>
        <Card><h2 className="mb-2 font-head font-bold">Are you improving?</h2>
          {imp.data?.length ? <ul className="space-y-2 text-sm">{imp.data.map((r) => <li key={r.comparison_key} className="rounded-xl bg-cream p-3">{r.attempts >= 2 && <b>{r.first_pct}% → {r.latest_pct}%. </b>}{improvementText(r)}</li>)}</ul> : <p className="text-sm text-muted">Improvement is shown after you take the same test (or its retest) more than once.</p>}</Card>
        <Card><h2 className="mb-2 font-head font-bold">Recommended revision</h2>
          {rec.data?.length ? <ul className="space-y-3">{rec.data.map((r, i) => (
            <li key={i} className="rounded-xl border border-line p-3 text-sm"><p><b>{r.topic ?? r.chapter}</b> <span className="text-muted">· {r.subject}</span> <Badge tone="red">{r.accuracy}%</Badge></p>
              {r.materials.length ? <p className="mt-1">Revise: {r.materials.map((m) => m.title).join(', ')}</p> : <p className="mt-1 text-muted">No notes uploaded for this yet; ask your teacher.</p>}
              {r.topic_id && r.practice_questions_available > 0 && <Button variant="navy" className="mt-2" disabled={busy} onClick={() => practise(r.topic_id!)}>Practice test (10 questions)</Button>}</li>))}</ul> : <p className="text-sm text-muted">Nothing to revise right now. Keep it up!</p>}</Card></>}
    </div>
  );
}
