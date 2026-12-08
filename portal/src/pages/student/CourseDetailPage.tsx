import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { run } from '@/features/common/queries';
import { signedUrl } from '@/features/materials/upload';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState } from '@/components/common/States';
import { useState } from 'react';

interface Mat { id: string; title: string; category: string; kind: string; storage_path: string | null; external_url: string | null; chapter_id: string | null }
export interface ClassRow { id: string; topic: string; starts_at: string; ends_at: string; meeting_url: string | null; location: string | null; status: string; courses?: { title: string } | null }

/** Join button: only active within 15 min before start until the end; the link itself is RLS-protected. */
export function JoinButton({ c }: { c: ClassRow }) {
  const now = Date.now(), s = new Date(c.starts_at).getTime(), e = new Date(c.ends_at).getTime();
  if (c.status === 'cancelled') return <span className="text-red-700">Cancelled</span>;
  if (now > e) return <span className="text-muted">Ended</span>;
  if (!c.meeting_url) return <span className="text-muted">{c.location ? `In class: ${c.location}` : 'No link'}</span>;
  if (now < s - 15 * 60_000) return <span className="text-muted">Opens 15 min before</span>;
  return <Button asChild variant="navy"><a href={c.meeting_url} target="_blank" rel="noopener noreferrer">Join class</a></Button>;
}

export default function CourseDetailPage() {
  const { id } = useParams();
  const course = useQuery({ queryKey: ['course', id], queryFn: () => run<{ title: string; description: string | null }>(supabase.from('courses').select('title,description').eq('id', id!).single()) });
  const chapters = useQuery({ queryKey: ['course-chapters', id], queryFn: () => run<{ id: string; title: string }[]>(supabase.from('chapters').select('id,title').eq('course_id', id!).order('position')) });
  const mats = useQuery({ queryKey: ['course-mats', id], queryFn: () => run<Mat[]>(supabase.from('study_materials').select('id,title,category,kind,storage_path,external_url,chapter_id').eq('course_id', id!).eq('status', 'published').order('created_at', { ascending: false })) });
  const classes = useQuery({ queryKey: ['course-classes', id], queryFn: () => run<ClassRow[]>(supabase.from('class_schedules').select('id,topic,starts_at,ends_at,meeting_url,location,status').eq('course_id', id!).gte('ends_at', new Date().toISOString()).order('starts_at').limit(10)) });
  const [err, setErr] = useState<string | null>(null);
  const open = async (m: Mat) => { setErr(null); try { window.open(m.kind === 'link' ? m.external_url! : await signedUrl(m.storage_path!), '_blank', 'noopener'); } catch (e) { setErr(friendlyError(e)); } };
  if (course.isError) return <ErrorState message="This course is not available. You may not be enrolled, or your access has ended." />;
  const groups = [...(chapters.data ?? []).map((c) => ({ key: c.id, title: c.title })), { key: 'none', title: 'General' }];
  return (
    <div className="space-y-5">
      <PageHeader title={course.data?.title ?? 'Course'} subtitle={course.data?.description ?? undefined} actions={<Button asChild variant="outline"><Link to="/student/courses">All my courses</Link></Button>} />
      {err && <ErrorState message={err} />}
      <Card><h2 className="mb-2 font-head font-bold">Upcoming classes</h2>
        {classes.data?.length ? <ul className="divide-y divide-line">{classes.data.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span><b>{c.topic}</b><br /><span className="text-muted">{formatIST(c.starts_at)}</span></span><JoinButton c={c} /></li>)}</ul> : <p className="text-sm text-muted">No upcoming classes.</p>}</Card>
      <h2 className="font-head text-xl font-bold">Study materials</h2>
      {!mats.data?.length ? <EmptyState title={mats.isLoading ? 'Loading…' : 'No materials published yet'} /> : groups.map((g) => {
        const items = mats.data!.filter((m) => (g.key === 'none' ? !m.chapter_id : m.chapter_id === g.key)); if (!items.length) return null;
        return <Card key={g.key}><h3 className="mb-2 font-head font-bold">{g.title}</h3><ul className="divide-y divide-line">{items.map((m) => <li key={m.id} className="flex min-h-[52px] items-center justify-between gap-2 text-sm"><span><b>{m.title}</b> <span className="text-muted">· {m.category.replace('_', ' ')}</span></span><Button variant="outline" onClick={() => open(m)}>{m.kind === 'link' ? 'Open link' : 'View / download'}</Button></li>)}</ul></Card>;
      })}
    </div>
  );
}
