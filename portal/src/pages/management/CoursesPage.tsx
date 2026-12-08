import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { formatINR } from '@/lib/utils';
import { useClasses, useSubjects, useYears, run } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/Field';
import { Modal } from '@/components/common/Modal';
import { Notice } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';
import { useAuth } from '@/features/auth/AuthProvider';

interface CourseRow { id: string; code: string; slug: string; title: string; description: string | null; class_id: string; subject_id: string | null; academic_year_id: string; board: string | null; mode: 'online' | 'offline'; fee_paise: number; duration_text: string | null; starts_on: string | null; ends_on: string | null; enrollment_opens_on: string | null; enrollment_closes_on: string | null; max_seats: number | null; schedule_summary: string | null; venue: string | null; status: string; academic_classes: { name: string } | null; subjects: { name: string } | null }

const opt = (s: string | undefined) => (s && s.trim() ? s.trim() : null);
const schema = z.object({
  title: z.string().trim().min(3).max(150), code: z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9-]+$/, 'Letters, digits and - only'),
  class_id: z.string().uuid('Select a class'), subject_id: z.string().optional(), academic_year_id: z.string().uuid('Select a year'),
  board: z.string().optional(), mode: z.enum(['online', 'offline']), fee_rupees: z.coerce.number().min(0).max(1000000),
  duration_text: z.string().optional(), starts_on: z.string().optional(), ends_on: z.string().optional(),
  enrollment_opens_on: z.string().optional(), enrollment_closes_on: z.string().optional(), max_seats: z.string().optional(),
  venue: z.string().optional(), schedule_summary: z.string().optional(), description: z.string().max(4000).optional(),
});
type Form = z.infer<typeof schema>;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function CourseForm({ course, onDone }: { course: CourseRow | null; onDone: () => void }) {
  const classes = useClasses(); const subjects = useSubjects(); const years = useYears();
  const a = useAction(['courses', 'courses-lite']);
  const { register, handleSubmit, watch, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: course ? { title: course.title, code: course.code, class_id: course.class_id, subject_id: course.subject_id ?? '', academic_year_id: course.academic_year_id, board: course.board ?? '', mode: course.mode, fee_rupees: course.fee_paise / 100, duration_text: course.duration_text ?? '', starts_on: course.starts_on ?? '', ends_on: course.ends_on ?? '', enrollment_opens_on: course.enrollment_opens_on ?? '', enrollment_closes_on: course.enrollment_closes_on ?? '', max_seats: course.max_seats?.toString() ?? '', venue: course.venue ?? '', schedule_summary: course.schedule_summary ?? '', description: course.description ?? '' }
      : { mode: 'online', fee_rupees: 0, academic_year_id: years.data?.find((y) => y.is_current)?.id },
  });
  const sel = 'min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base';
  const onSubmit = async (v: Form) => {
    const row = {
      title: v.title, code: v.code.toUpperCase(), slug: slugify(`${v.code}-${v.title}`).slice(0, 80), class_id: v.class_id, subject_id: opt(v.subject_id), academic_year_id: v.academic_year_id,
      board: opt(v.board), mode: v.mode, fee_paise: Math.round(v.fee_rupees * 100), duration_text: opt(v.duration_text), starts_on: opt(v.starts_on), ends_on: opt(v.ends_on),
      enrollment_opens_on: opt(v.enrollment_opens_on), enrollment_closes_on: opt(v.enrollment_closes_on), max_seats: v.max_seats ? Number(v.max_seats) : null,
      venue: opt(v.venue), schedule_summary: opt(v.schedule_summary), description: opt(v.description),
    };
    const ok = await a.run(() => course ? supabase.from('courses').update(row).eq('id', course.id) : supabase.from('courses').insert(row), course ? 'Course updated.' : 'Course created as draft.');
    if (ok) onDone();
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
      <Notice msg={a.msg} />
      <Field id="title" label="Course title" error={errors.title?.message}><Input id="title" {...register('title')} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="code" label="Course ID" error={errors.code?.message}><Input id="code" {...register('code')} /></Field>
        <Field id="mode" label="Mode"><select id="mode" className={sel} {...register('mode')}><option value="online">Online</option><option value="offline">Offline</option></select></Field>
        <Field id="class_id" label="Class" error={errors.class_id?.message}><select id="class_id" className={sel} {...register('class_id')}><option value="">Select</option>{classes.data?.filter((c) => c.is_active || c.id === course?.class_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field id="subject_id" label="Subject (blank = multi-subject)"><select id="subject_id" className={sel} {...register('subject_id')}><option value="">All / multiple</option>{subjects.data?.filter((s) => s.is_active || s.id === course?.subject_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field id="academic_year_id" label="Academic year" error={errors.academic_year_id?.message}><select id="academic_year_id" className={sel} {...register('academic_year_id')}>{years.data?.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}</select></Field>
        <Field id="board" label="Board"><select id="board" className={sel} {...register('board')}><option value="">Any</option><option>State</option><option>CBSE</option><option>ICSE</option></select></Field>
        <Field id="fee_rupees" label="Fee (₹)" error={errors.fee_rupees?.message}><Input id="fee_rupees" type="number" min={0} step="1" inputMode="numeric" {...register('fee_rupees')} /></Field>
        <Field id="max_seats" label="Maximum seats"><Input id="max_seats" type="number" min={1} {...register('max_seats')} /></Field>
        <Field id="starts_on" label="Start date"><Input id="starts_on" type="date" {...register('starts_on')} /></Field>
        <Field id="ends_on" label="End date"><Input id="ends_on" type="date" {...register('ends_on')} /></Field>
        <Field id="enrollment_opens_on" label="Enrollment opens"><Input id="enrollment_opens_on" type="date" {...register('enrollment_opens_on')} /></Field>
        <Field id="enrollment_closes_on" label="Enrollment closes"><Input id="enrollment_closes_on" type="date" {...register('enrollment_closes_on')} /></Field>
        <Field id="duration_text" label="Duration (e.g. 9 months)"><Input id="duration_text" {...register('duration_text')} /></Field>
        {watch('mode') === 'offline' && <Field id="venue" label="Classroom / location (required to publish)"><Input id="venue" {...register('venue')} /></Field>}
      </div>
      <Field id="schedule_summary" label="Schedule summary"><Input id="schedule_summary" placeholder="Mon-Sat, 5:00 PM to 8:00 PM" {...register('schedule_summary')} /></Field>
      <Field id="description" label="Description (shown publicly)"><textarea id="description" rows={4} className="w-full rounded-xl border border-line p-3" {...register('description')} /></Field>
      <Button type="submit" variant="navy" disabled={a.busy}>{a.busy ? 'Saving…' : 'Save course'}</Button>
    </form>
  );
}

function Batches({ course }: { course: CourseRow }) {
  const batches = useQuery({ queryKey: ['batches', course.id], queryFn: () => run<{ id: string; name: string; timings: string | null; capacity: number | null; is_active: boolean }[]>(supabase.from('batches').select('*').eq('course_id', course.id).order('name')) });
  const a = useAction(['batches']);
  const [name, setName] = useState(''); const [timings, setTimings] = useState('');
  return (
    <div className="space-y-3"><Notice msg={a.msg} />
      <ul className="divide-y divide-line">{batches.data?.map((b) => <li key={b.id} className="flex items-center justify-between gap-2 py-2 text-sm"><span><b>{b.name}</b> {b.timings && <span className="text-muted">· {b.timings}</span>} {!b.is_active && <Badge>inactive</Badge>}</span>
        <Button variant="outline" disabled={a.busy} onClick={() => a.run(() => supabase.from('batches').update({ is_active: !b.is_active }).eq('id', b.id), 'Batch updated.')}>{b.is_active ? 'Deactivate' : 'Activate'}</Button></li>)}
        {!batches.data?.length && <li className="py-2 text-sm text-muted">No batches yet.</li>}</ul>
      <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await a.run(() => supabase.from('batches').insert({ course_id: course.id, name: name.trim(), timings: timings.trim() || null }), 'Batch added.')) { setName(''); setTimings(''); } }}>
        <Input aria-label="Batch name" placeholder="Batch name (e.g. Evening)" required value={name} onChange={(e) => setName(e.target.value)} />
        <Input aria-label="Batch timings" placeholder="Timings (e.g. 5:00 PM to 8:00 PM)" value={timings} onChange={(e) => setTimings(e.target.value)} />
        <Button type="submit" variant="navy" disabled={a.busy}>Add batch</Button></form></div>
  );
}

export default function CoursesPage() {
  const { state } = useAuth();
  const courses = useQuery({ queryKey: ['courses'], queryFn: () => run<CourseRow[]>(supabase.from('courses').select('*, academic_classes(name), subjects(name)').order('created_at', { ascending: false })) });
  const a = useAction(['courses', 'courses-lite']);
  const [edit, setEdit] = useState<CourseRow | 'new' | null>(null);
  const [batchFor, setBatchFor] = useState<CourseRow | null>(null);
  const isAdmin = state?.role === 'admin';
  const setStatus = (c: CourseRow, status: string) => a.run(() => supabase.from('courses').update({ status }).eq('id', c.id), `Course ${status}.`);
  return (
    <div>
      <PageHeader title={isAdmin ? 'Courses' : 'My courses'} subtitle="Only published courses appear on the public website." actions={isAdmin && <Button variant="navy" onClick={() => setEdit('new')}>Create course</Button>} />
      <div className="mb-3"><Notice msg={a.msg} /></div>
      <DataTable rows={courses.data ?? []} empty={courses.isLoading ? 'Loading…' : 'No courses yet'} columns={[
        { header: 'Course', primary: true, cell: (c) => <>{c.title} <span className="text-sm font-normal text-muted">({c.code})</span></> },
        { header: 'Class / subject', cell: (c) => `${c.academic_classes?.name ?? ''} · ${c.subjects?.name ?? 'Multi-subject'}` },
        { header: 'Mode', cell: (c) => <Badge tone="blue">{c.mode}</Badge> },
        { header: 'Fee', cell: (c) => formatINR(c.fee_paise) },
        { header: 'Status', cell: (c) => <Badge tone={statusTone(c.status)}>{c.status}</Badge> },
        { header: 'Actions', cell: (c) => !isAdmin ? null : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEdit(c)}>Edit</Button>
            <Button variant="outline" onClick={() => setBatchFor(c)}>Batches</Button>
            {c.status !== 'published' && c.status !== 'archived' && <Button disabled={a.busy} onClick={() => setStatus(c, 'published')}>Publish</Button>}
            {c.status === 'published' && <Button variant="outline" disabled={a.busy} onClick={() => setStatus(c, 'unpublished')}>Unpublish</Button>}
            {c.status !== 'archived' && <Button variant="ghost" disabled={a.busy} onClick={() => window.confirm(`Archive "${c.title}"? It will leave the public site.`) && setStatus(c, 'archived')}>Archive</Button>}
          </div>) },
      ]} />
      <Modal open={edit !== null} title={edit === 'new' ? 'Create course' : 'Edit course'} onClose={() => setEdit(null)}>{edit !== null && <CourseForm course={edit === 'new' ? null : edit} onDone={() => setEdit(null)} />}</Modal>
      <Modal open={!!batchFor} title={`Batches · ${batchFor?.title ?? ''}`} onClose={() => setBatchFor(null)}>{batchFor && <Batches course={batchFor} />}</Modal>
    </div>
  );
}
