import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run, useCoursesLite } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/forms/Field';
import { Notice } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface Row { id: string; topic: string; starts_at: string; ends_at: string; meeting_url: string | null; location: string | null; status: string; courses: { title: string } | null; batches: { name: string } | null; teacher_profiles: { profiles: { full_name: string } | null } | null }
const sel = 'min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base';
/** <input type=datetime-local> values are wall-clock times; the institute works in IST, so pin the offset. */
export const istToIso = (v: string) => new Date(`${v}:00+05:30`).toISOString();

export default function SchedulePage() {
  const { state } = useAuth();
  const isTeacher = state?.role === 'teacher';
  const courses = useCoursesLite();
  const teachers = useQuery({ enabled: !isTeacher, queryKey: ['teachers-lite'], queryFn: () => run<{ user_id: string; profiles: { full_name: string } | null }[]>(supabase.from('teacher_profiles').select('user_id,profiles(full_name)').is('archived_at', null)) });
  const q = useQuery({ queryKey: ['schedule'], queryFn: () => run<Row[]>(supabase.from('class_schedules').select('id,topic,starts_at,ends_at,meeting_url,location,status,courses(title),batches(name),teacher_profiles(profiles(full_name))').gte('ends_at', new Date(Date.now() - 86400000).toISOString()).order('starts_at').limit(300)) });
  const a = useAction(['schedule', 'dashboard']);
  const [f, setF] = useState({ course: '', batch: '', teacher: '', topic: '', start: '', end: '', url: '', location: '' });
  const batches = useQuery({ enabled: !!f.course, queryKey: ['batches', f.course], queryFn: () => run<{ id: string; name: string }[]>(supabase.from('batches').select('id,name').eq('course_id', f.course).eq('is_active', true)) });
  const course = courses.data?.find((c) => c.id === f.course);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const row = { course_id: f.course, batch_id: f.batch || null, teacher_id: isTeacher ? state!.profile.id : f.teacher, topic: f.topic.trim(), starts_at: istToIso(f.start), ends_at: istToIso(f.end),
      meeting_url: course?.mode === 'online' ? f.url.trim() || null : null, location: course?.mode === 'offline' ? f.location.trim() || null : null, created_by: state!.profile.id };
    if (new Date(row.ends_at) <= new Date(row.starts_at)) return a.setMsg({ ok: false, text: 'The end time must be after the start time.' });
    if (await a.run(() => supabase.from('class_schedules').insert(row), 'Class scheduled.')) setF({ ...f, topic: '', start: '', end: '', url: '', location: '' });
  };
  return (
    <div className="space-y-5">
      <PageHeader title="Class schedule" subtitle="Times are Indian Standard Time. Teacher and batch clashes are blocked." />
      <Card><h2 className="mb-3 font-head font-bold">Schedule a class</h2><Notice msg={a.msg} />
        <form onSubmit={submit} className="mt-2 grid gap-3 sm:grid-cols-2">
          <Field id="sc" label="Course"><select id="sc" required className={sel} value={f.course} onChange={(e) => setF({ ...f, course: e.target.value, batch: '' })}><option value="">Select</option>{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.mode})</option>)}</select></Field>
          <Field id="sb" label="Batch"><select id="sb" className={sel} value={f.batch} onChange={(e) => setF({ ...f, batch: e.target.value })}><option value="">Whole course</option>{batches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
          {!isTeacher && <Field id="st" label="Teacher"><select id="st" required className={sel} value={f.teacher} onChange={(e) => setF({ ...f, teacher: e.target.value })}><option value="">Select</option>{teachers.data?.map((t) => <option key={t.user_id} value={t.user_id}>{t.profiles?.full_name}</option>)}</select></Field>}
          <Field id="stopic" label="Topic"><Input id="stopic" required maxLength={200} value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} /></Field>
          <Field id="sstart" label="Starts (IST)"><Input id="sstart" type="datetime-local" required value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
          <Field id="send" label="Ends (IST)"><Input id="send" type="datetime-local" required value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
          {course?.mode === 'online' && <div className="sm:col-span-2"><Field id="surl" label="Google Meet link"><Input id="surl" type="url" placeholder="https://meet.google.com/abc-defg-hij" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></Field></div>}
          {course?.mode === 'offline' && <div className="sm:col-span-2"><Field id="sloc" label="Classroom"><Input id="sloc" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></Field></div>}
          <div className="sm:col-span-2"><Button type="submit" variant="navy" disabled={a.busy}>Schedule class</Button></div></form></Card>
      <DataTable rows={q.data ?? []} empty={q.isLoading ? 'Loading…' : 'No classes scheduled'} columns={[
        { header: 'Topic', primary: true, cell: (r) => r.topic }, { header: 'Course', cell: (r) => `${r.courses?.title ?? ''}${r.batches ? ` · ${r.batches.name}` : ''}` },
        { header: 'Teacher', cell: (r) => r.teacher_profiles?.profiles?.full_name }, { header: 'When', cell: (r) => `${formatIST(r.starts_at)} – ${formatIST(r.ends_at, { timeStyle: 'short' })}` },
        { header: 'Where', cell: (r) => r.meeting_url ? <a className="underline" href={r.meeting_url} target="_blank" rel="noopener noreferrer">Meet link</a> : r.location ?? '–' },
        { header: 'Status', cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
        { header: '', cell: (r) => r.status === 'scheduled' ? <Button variant="ghost" disabled={a.busy} onClick={() => window.confirm('Cancel this class? Students will see it as cancelled.') && a.run(() => supabase.from('class_schedules').update({ status: 'cancelled' }).eq('id', r.id), 'Class cancelled.')}>Cancel</Button> : null }]} />
    </div>
  );
}
