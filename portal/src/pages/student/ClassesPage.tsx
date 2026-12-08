import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run } from '@/features/common/queries';
import { formatIST } from '@/lib/utils';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable } from '@/components/tables/DataTable';
import { JoinButton, type ClassRow } from './CourseDetailPage';

/** Used for both "Online Classes" and "Timetable". RLS returns only the student's own batch/courses. */
export default function ClassesPage() {
  const timetable = useLocation().pathname.endsWith('timetable');
  const q = useQuery({ queryKey: ['my-classes'], queryFn: () => run<ClassRow[]>(supabase.from('class_schedules').select('id,topic,starts_at,ends_at,meeting_url,location,status,courses(title)').gte('ends_at', new Date().toISOString()).order('starts_at').limit(100)) });
  const rows = (q.data ?? []).filter((c) => timetable || c.meeting_url);
  return (
    <div><PageHeader title={timetable ? 'Timetable' : 'Online classes'} subtitle="All times are Indian Standard Time." />
      <DataTable rows={rows} empty={q.isLoading ? 'Loading…' : 'Nothing scheduled'} columns={[
        { header: 'Topic', primary: true, cell: (c) => c.topic }, { header: 'Course', cell: (c) => c.courses?.title },
        { header: 'When', cell: (c) => `${formatIST(c.starts_at)} – ${formatIST(c.ends_at, { timeStyle: 'short' })}` },
        { header: 'Where', cell: (c) => c.location ?? (c.meeting_url ? 'Online' : '–') }, { header: '', cell: (c) => <JoinButton c={c} /> }]} /></div>
  );
}
