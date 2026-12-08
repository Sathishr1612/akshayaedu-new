import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run, useCoursesLite } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { useAuth } from '@/features/auth/AuthProvider';
import { exportToExcel } from '@/utils/excel';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/forms/Field';
import { Notice } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/States';

type St = 'present' | 'absent' | 'late';
interface Sess { id: string; topic: string; starts_at: string; batch_id: string | null }
interface Enr { id: string; batch_id: string | null; student_profiles: { student_code: string; profiles: { full_name: string } | null } | null }
const sel = 'min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base';

export default function AttendancePage() {
  const { state } = useAuth();
  const courses = useCoursesLite();
  const [course, setCourse] = useState(''); const [session, setSession] = useState('');
  const sessions = useQuery({ enabled: !!course, queryKey: ['att-sessions', course], queryFn: () => run<Sess[]>(supabase.from('class_schedules').select('id,topic,starts_at,batch_id').eq('course_id', course).neq('status', 'cancelled').lte('starts_at', new Date(Date.now() + 86400000).toISOString()).order('starts_at', { ascending: false }).limit(60)) });
  const sess = sessions.data?.find((s) => s.id === session);
  const roster = useQuery({ enabled: !!sess, queryKey: ['att-roster', course, session], queryFn: async () => {
    const [enr, att] = await Promise.all([
      run<Enr[]>(supabase.from('enrollments').select('id,batch_id,student_profiles(student_code,profiles(full_name))').eq('course_id', course).eq('status', 'active')),
      run<{ enrollment_id: string; status: St }[]>(supabase.from('attendance').select('enrollment_id,status').eq('class_schedule_id', session)),
    ]);
    return { enr: enr.filter((e) => !sess!.batch_id || e.batch_id === sess!.batch_id), att };
  } });
  const [marks, setMarks] = useState<Record<string, St>>({});
  useEffect(() => { setMarks(Object.fromEntries((roster.data?.att ?? []).map((x) => [x.enrollment_id, x.status]))); }, [roster.data]);
  const a = useAction(['att-roster']);
  const save = () => a.run(() => supabase.from('attendance').upsert(Object.entries(marks).map(([enrollment_id, status]) => ({ class_schedule_id: session, enrollment_id, status, marked_by: state!.profile.id, marked_at: new Date().toISOString() })), { onConflict: 'class_schedule_id,enrollment_id' }), 'Attendance saved.');
  const markAll = (s: St) => setMarks(Object.fromEntries((roster.data?.enr ?? []).map((e) => [e.id, s])));
  return (
    <div className="space-y-4">
      <PageHeader title="Attendance" subtitle="One record per student per class. Saving again updates it." />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="ac" label="Course"><select id="ac" className={sel} value={course} onChange={(e) => { setCourse(e.target.value); setSession(''); }}><option value="">Select</option>{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
        <Field id="as" label="Class session"><select id="as" className={sel} value={session} onChange={(e) => setSession(e.target.value)} disabled={!course}><option value="">Select</option>{sessions.data?.map((s) => <option key={s.id} value={s.id}>{formatIST(s.starts_at)} · {s.topic}</option>)}</select></Field>
      </div>
      <Notice msg={a.msg} />
      {sess && (roster.data?.enr.length ? (<>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => markAll('present')}>All present</Button><Button variant="outline" onClick={() => markAll('absent')}>All absent</Button>
          <Button variant="outline" onClick={() => exportToExcel(`attendance-${session.slice(0, 8)}`, [{ header: 'Student ID', key: 'c' }, { header: 'Name', key: 'n', width: 28 }, { header: 'Status', key: 's' }], roster.data!.enr.map((e) => ({ c: e.student_profiles?.student_code, n: e.student_profiles?.profiles?.full_name, s: marks[e.id] ?? 'not marked' })))}>Export Excel</Button></div>
        <ul className="divide-y divide-line rounded-2xl border border-line bg-white">{roster.data.enr.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 p-3"><span className="text-sm"><b>{e.student_profiles?.profiles?.full_name}</b> <span className="text-muted">{e.student_profiles?.student_code}</span></span>
            <div className="flex gap-1" role="radiogroup" aria-label={`Attendance for ${e.student_profiles?.profiles?.full_name}`}>
              {(['present', 'late', 'absent'] as St[]).map((s) => <button key={s} role="radio" aria-checked={marks[e.id] === s} onClick={() => setMarks({ ...marks, [e.id]: s })} className={`min-h-[44px] min-w-[76px] rounded-xl border px-3 text-sm font-semibold capitalize ${marks[e.id] === s ? (s === 'absent' ? 'border-red-700 bg-red-700 text-white' : 'border-navy bg-navy text-white') : 'border-line bg-white text-navy'}`}>{s}</button>)}</div></li>))}</ul>
        <Button variant="navy" disabled={a.busy || !Object.keys(marks).length} onClick={save}>Save attendance</Button></>) : <EmptyState title={roster.isLoading ? 'Loading…' : 'No active students in this class'} />)}
    </div>
  );
}
