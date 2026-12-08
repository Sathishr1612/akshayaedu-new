import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatINR } from '@/lib/utils';
import { isDemo } from '@/lib/env';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/forms/Field';
import { Modal } from '@/components/common/Modal';
import { Notice } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { EmptyState } from '@/components/common/States';

export interface Catalog { id: string; title: string; description: string | null; grade: number; class_name: string; subject_name: string | null; board: string | null; mode: 'online' | 'offline'; fee_paise: number; duration_text: string | null; schedule_summary: string | null; venue: string | null; enrollment_open: boolean; seats_left: number | null; starts_on: string | null }
interface Batch { id: string; course_id: string; name: string; timings: string | null }
interface Faculty { course_id: string; full_name: string }
interface Chapter { course_id: string; title: string; topics: string[] }
const sel = 'min-h-[44px] rounded-xl border border-line bg-white px-3 text-base';

function ConsentGate() {
  const { state } = useAuth();
  const sp = useQuery({ queryKey: ['my-consent'], queryFn: () => run<{ guardian_consent_at: string | null; guardian_name: string | null; guardian_phone: string | null }>(supabase.from('student_profiles').select('guardian_consent_at,guardian_name,guardian_phone').eq('user_id', state!.profile.id).single()) });
  const a = useAction(['my-consent']);
  const [g, setG] = useState({ name: '', phone: '', ok: false });
  if (!sp.data || sp.data.guardian_consent_at) return null;
  return (
    <Card className="mb-5 border-gold"><h2 className="font-head text-lg font-bold">Parent / guardian consent needed</h2>
      <p className="mb-3 text-sm text-muted">Before enrolling, a parent or guardian must confirm that Akshaya Educational Foundation may store the student’s details to run classes, tests and fee records.</p>
      <Notice msg={a.msg} />
      <form className="mt-2 space-y-3" onSubmit={(e) => { e.preventDefault(); a.run(() => supabase.rpc('accept_guardian_consent', { p_guardian_name: g.name, p_guardian_phone: g.phone }), 'Thank you. You can now enrol.'); }}>
        <Field id="gn" label="Parent / guardian name"><Input id="gn" required value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} /></Field>
        <Field id="gp" label="Parent / guardian mobile"><Input id="gp" type="tel" required value={g.phone} onChange={(e) => setG({ ...g, phone: e.target.value })} /></Field>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" required className="mt-1 h-5 w-5" checked={g.ok} onChange={(e) => setG({ ...g, ok: e.target.checked })} />I am the parent/guardian and I agree.</label>
        <Button type="submit" variant="navy" disabled={a.busy || !g.ok}>Confirm consent</Button></form></Card>
  );
}

export default function BrowseCoursesPage() {
  const cat = useQuery({ queryKey: ['catalog'], queryFn: () => run<Catalog[]>(supabase.from('public_course_catalog').select('*').order('grade')) });
  const batches = useQuery({ queryKey: ['catalog-batches'], queryFn: () => run<Batch[]>(supabase.from('public_course_batches').select('*')) });
  const faculty = useQuery({ queryKey: ['catalog-faculty'], queryFn: () => run<Faculty[]>(supabase.from('public_course_faculty').select('*')) });
  const syllabus = useQuery({ queryKey: ['catalog-syllabus'], queryFn: () => run<Chapter[]>(supabase.from('public_course_syllabus').select('course_id,title,topics').order('position')) });
  const mine = useQuery({ queryKey: ['my-enrollment-ids'], queryFn: () => run<{ course_id: string; status: string }[]>(supabase.from('enrollments').select('course_id,status')) });
  const a = useAction(['my-enrollment-ids', 'my-courses', 'catalog']);
  const [grade, setGrade] = useState(''); const [subject, setSubject] = useState(''); const [mode, setMode] = useState('');
  const [view, setView] = useState<Catalog | null>(null); const [batch, setBatch] = useState('');

  const list = cat.data ?? [];
  const subjects = useMemo(() => [...new Set(list.map((c) => c.subject_name).filter(Boolean))] as string[], [list]);
  const grades = useMemo(() => [...new Set(list.map((c) => c.grade))].sort((x, y) => x - y), [list]);
  const shown = list.filter((c) => (!grade || c.grade === +grade) && (!subject || c.subject_name === subject) && (!mode || c.mode === mode));
  const statusOf = (id: string) => mine.data?.find((e) => e.course_id === id)?.status;
  const bFor = (id: string) => batches.data?.filter((b) => b.course_id === id) ?? [];

  return (
    <div>
      <PageHeader title="Browse courses" subtitle="Pick a course, choose a batch and send your enrollment request." />
      <ConsentGate />
      <div className="mb-4 flex flex-wrap gap-2">
        <select aria-label="Class" className={sel} value={grade} onChange={(e) => setGrade(e.target.value)}><option value="">All classes</option>{grades.map((g) => <option key={g} value={g}>Class {g}</option>)}</select>
        <select aria-label="Subject" className={sel} value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">All subjects</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select>
        <select aria-label="Mode" className={sel} value={mode} onChange={(e) => setMode(e.target.value)}><option value="">Online & offline</option><option value="online">Online</option><option value="offline">Offline</option></select>
      </div>
      <Notice msg={a.msg} />
      {cat.isError && <p role="alert" className="text-red-700">Courses could not be loaded. Please try again shortly.</p>}
      {!shown.length ? <EmptyState title={cat.isLoading ? 'Loading courses…' : 'No courses match'} /> :
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((c) => (
          <li key={c.id}><Card className="flex h-full flex-col"><div className="mb-2 flex gap-2"><Badge tone="blue">{c.mode}</Badge><Badge>{c.class_name}</Badge></div>
            <h2 className="font-head text-lg font-bold">{c.title}</h2><p className="text-sm text-muted">{c.subject_name ?? 'All subjects'}{faculty.data?.filter((f) => f.course_id === c.id).length ? ` · ${faculty.data.filter((f) => f.course_id === c.id).map((f) => f.full_name).join(', ')}` : ''}</p>
            <p className="mt-2 text-sm">{c.duration_text}</p><p className="mt-auto pt-3 font-head text-xl font-extrabold">{formatINR(c.fee_paise)}</p>
            <div className="mt-3 flex gap-2"><Button variant="outline" onClick={() => { setView(c); setBatch(''); }}>View details</Button>
              {statusOf(c.id) ? <Badge tone={statusOf(c.id) === 'active' ? 'green' : 'amber'}>{statusOf(c.id)}</Badge> : <Button variant="navy" disabled={!c.enrollment_open || c.seats_left === 0} onClick={() => { setView(c); setBatch(''); }}>{c.seats_left === 0 ? 'Full' : c.enrollment_open ? 'Enroll now' : 'Closed'}</Button>}</div></Card></li>))}</ul>}
      <Modal open={!!view} title={view?.title ?? ''} onClose={() => setView(null)}>{view && (
        <div className="space-y-3 text-sm">
          <p>{view.description}</p>
          <dl className="grid grid-cols-2 gap-2"><dt className="text-muted">Fee</dt><dd className="font-bold">{formatINR(view.fee_paise)}</dd><dt className="text-muted">Mode</dt><dd className="capitalize">{view.mode}</dd>
            {view.schedule_summary && <><dt className="text-muted">Schedule</dt><dd>{view.schedule_summary}</dd></>}{view.venue && <><dt className="text-muted">Location</dt><dd>{view.venue}</dd></>}
            {view.seats_left !== null && <><dt className="text-muted">Seats left</dt><dd>{view.seats_left}</dd></>}</dl>
          {!!syllabus.data?.filter((s) => s.course_id === view.id).length && <div><h3 className="font-bold">Syllabus</h3><ul className="list-disc pl-5">{syllabus.data.filter((s) => s.course_id === view.id).map((s) => <li key={s.title}>{s.title}{s.topics.length ? ` — ${s.topics.join(', ')}` : ''}</li>)}</ul></div>}
          {!statusOf(view.id) && <form className="space-y-3 border-t border-line pt-3" onSubmit={async (e) => { e.preventDefault(); if (await a.run(() => supabase.rpc('request_enrollment', { p_course: view.id, p_batch: batch || null }), 'Enrollment requested. Access starts once your payment is confirmed.')) setView(null); }}>
            {bFor(view.id).length > 0 && <Field id="batch" label="Choose a batch"><select id="batch" required className={sel + ' w-full'} value={batch} onChange={(e) => setBatch(e.target.value)}><option value="">Select batch</option>{bFor(view.id).map((b) => <option key={b.id} value={b.id}>{b.name}{b.timings ? ` · ${b.timings}` : ''}</option>)}</select></Field>}
            <p className="rounded-xl bg-cream p-3">Online payment checkout is not enabled yet. After you request enrollment, the institute will confirm your payment and activate access.</p>
            <div className="flex flex-wrap gap-2"><Button type="submit" variant="navy" disabled={a.busy}>Request enrollment</Button>
              {isDemo && <Button type="button" disabled={a.busy || (bFor(view.id).length > 0 && !batch)} onClick={async () => { const ok = await a.run(async () => { const r = await supabase.rpc('request_enrollment', { p_course: view.id, p_batch: batch || null }); if (r.error) return r; return supabase.rpc('demo_simulate_payment', { p_enrollment: r.data }); }, 'SIMULATED payment complete. Your course is now active.'); if (ok) setView(null); }}>Request and pay (SIMULATED)</Button>}</div></form>}
        </div>)}</Modal>
    </div>
  );
}
