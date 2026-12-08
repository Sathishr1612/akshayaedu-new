import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/AuthProvider';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { formatIST, formatINR } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, statusTone } from '@/components/common/Badge';
import { JoinButton, type ClassRow } from './CourseDetailPage';

export default function StudentOverview() {
  const { state } = useAuth();
  const courses = useQuery({ queryKey: ['my-courses'], queryFn: () => run<{ id: string; status: string; course_id: string; courses: { title: string; mode: string } | null }[]>(supabase.from('enrollments').select('id,status,course_id,courses(title,mode)').in('status', ['active', 'pending'])) });
  const classes = useQuery({ queryKey: ['next-classes'], queryFn: () => run<ClassRow[]>(supabase.from('class_schedules').select('id,topic,starts_at,ends_at,meeting_url,location,status,courses(title)').gte('ends_at', new Date().toISOString()).order('starts_at').limit(3)) });
  const mats = useQuery({ queryKey: ['latest-mats'], queryFn: () => run<{ id: string; title: string; courses: { title: string } | null }[]>(supabase.from('study_materials').select('id,title,courses(title)').eq('status', 'published').order('created_at', { ascending: false }).limit(4)) });
  const tests = useQuery({ queryKey: ['my-tests'], queryFn: () => run<{ id: string; title: string; duration_minutes: number }[]>(supabase.from('tests').select('id,title,duration_minutes').order('created_at', { ascending: false }).limit(3)) });
  const ann = useQuery({ queryKey: ['stu-ann-3'], queryFn: () => run<{ id: string; title: string; published_at: string }[]>(supabase.from('announcements').select('id,title,published_at').order('published_at', { ascending: false }).limit(3)) });
  const pays = useQuery({ queryKey: ['pay-latest'], queryFn: () => run<{ id: string; amount_paise: number; status: string; courses: { title: string } | null }[]>(supabase.from('payments').select('id,amount_paise,status,courses(title)').neq('status', 'created').order('created_at', { ascending: false }).limit(2)) });
  if (!state) return null;
  const active = (courses.data ?? []).filter((c) => c.status === 'active');
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-gradient-to-r from-navy to-navy-2 p-5 text-white shadow-card sm:p-7">
        <p className="text-sm text-gold">Welcome back</p><h1 className="font-head text-2xl font-extrabold text-white sm:text-3xl">Hello, {state.profile.full_name.split(' ')[0]}!</h1>
        <p className="mt-1 text-sm text-white/80">{active.length} active course{active.length === 1 ? '' : 's'}.</p>
        <div className="mt-4 flex flex-wrap gap-2"><Button asChild><Link to="/student/courses">My courses</Link></Button><Button asChild variant="outline"><Link to="/student/browse">Browse courses</Link></Button></div></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-2 font-head font-bold">Upcoming classes</h2>{classes.data?.length ? <ul className="divide-y divide-line text-sm">{classes.data.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><b>{c.topic}</b><br /><span className="text-muted">{c.courses?.title} · {formatIST(c.starts_at)}</span></span><JoinButton c={c} /></li>)}</ul> : <p className="text-sm text-muted">No classes scheduled.</p>}</Card>
        <Card><h2 className="mb-2 font-head font-bold">My courses</h2><ul className="divide-y divide-line text-sm">{courses.data?.map((c) => <li key={c.id} className="flex items-center justify-between gap-2 py-2"><span>{c.courses?.title}</span><Badge tone={statusTone(c.status)}>{c.status}</Badge></li>)}{!courses.data?.length && <li className="py-2 text-muted">Not enrolled yet. Browse courses to begin.</li>}</ul></Card>
        <Card><h2 className="mb-2 font-head font-bold">Latest study materials</h2><ul className="divide-y divide-line text-sm">{mats.data?.map((m) => <li key={m.id} className="py-2"><b>{m.title}</b> <span className="text-muted">· {m.courses?.title}</span></li>)}{!mats.data?.length && <li className="py-2 text-muted">None yet</li>}</ul><Link className="mt-2 inline-block text-sm font-semibold underline" to="/student/materials">All materials</Link></Card>
        <Card><h2 className="mb-2 font-head font-bold">Available tests</h2><ul className="divide-y divide-line text-sm">{tests.data?.map((t) => <li key={t.id} className="py-2"><b>{t.title}</b> <span className="text-muted">· {t.duration_minutes} min</span></li>)}{!tests.data?.length && <li className="py-2 text-muted">No tests right now</li>}</ul><Link className="mt-2 inline-block text-sm font-semibold underline" to="/student/tests">Tests and results</Link></Card>
        <Card><h2 className="mb-2 font-head font-bold">Announcements</h2><ul className="divide-y divide-line text-sm">{ann.data?.map((x) => <li key={x.id} className="py-2">{x.title}</li>)}{!ann.data?.length && <li className="py-2 text-muted">None</li>}</ul></Card>
        <Card><h2 className="mb-2 font-head font-bold">Payment status</h2><ul className="divide-y divide-line text-sm">{pays.data?.map((p) => <li key={p.id} className="flex items-center justify-between gap-2 py-2"><span>{p.courses?.title} · {formatINR(p.amount_paise)}</span><Badge tone={statusTone(p.status)}>{p.status}</Badge></li>)}{!pays.data?.length && <li className="py-2 text-muted">No payments yet</li>}</ul></Card>
      </div>
    </div>
  );
}
