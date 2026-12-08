import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '@/features/auth/AuthProvider';
import { supabase } from '@/lib/supabase';
import { formatIST, formatINR } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/common/States';
import { PageHeader } from '@/components/common/PageHeader';

const NAVY = '#12324a', GOLD = '#e0a82e';
const count = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>) => { const { count: c, error } = await q; if (error) throw new Error(error.message); return c ?? 0; };
const monthKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(new Date(iso));
const last12 = () => Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setMonth(d.getMonth() - (11 - i)); return monthKey(d.toISOString()); });
const head = (t: string) => supabase.from(t).select('*', { count: 'exact', head: true });

export default function DashboardPage() {
  const { state } = useAuth();
  const isAdmin = state?.role === 'admin';
  const stats = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const nowIso = new Date().toISOString();
      const [students, faculty, courses, online, offline, paid, pendingEnr, enquiries, upcoming] = await Promise.all([
        count(head('student_profiles').is('archived_at', null)),
        count(head('teacher_profiles').is('archived_at', null)),
        count(head('courses').eq('status', 'published')),
        count(supabase.from('enrollments').select('id, courses!inner(mode)', { count: 'exact', head: true }).eq('status', 'active').eq('courses.mode', 'online')),
        count(supabase.from('enrollments').select('id, courses!inner(mode)', { count: 'exact', head: true }).eq('status', 'active').eq('courses.mode', 'offline')),
        isAdmin ? count(head('payments').eq('status', 'captured')) : 0,
        count(head('enrollments').eq('status', 'pending')),
        isAdmin || state?.permissions.includes('enquiries.manage') ? count(head('enquiries').eq('status', 'new')) : 0,
        count(head('class_schedules').gte('starts_at', nowIso).neq('status', 'cancelled')),
      ]);
      return { students, faculty, courses, online, offline, paid, pendingEnr, enquiries, upcoming };
    },
  });
  const trends = useQuery({
    enabled: isAdmin,
    queryKey: ['dashboard-trends'],
    queryFn: async () => {
      const since = new Date(); since.setMonth(since.getMonth() - 12);
      const [sp, pay, enr] = await Promise.all([
        supabase.from('student_profiles').select('created_at').gte('created_at', since.toISOString()).limit(5000),
        supabase.from('payments').select('amount_paise,captured_at').eq('status', 'captured').gte('captured_at', since.toISOString()).limit(5000),
        supabase.from('enrollments').select('courses(title)').eq('status', 'active').limit(5000),
      ]);
      if (sp.error || pay.error || enr.error) throw new Error('trends');
      const months = last12();
      const adm = Object.fromEntries(months.map((m) => [m, 0])); const fee = { ...adm };
      sp.data.forEach((r) => { const k = monthKey(r.created_at); if (k in adm) adm[k]++; });
      pay.data.forEach((r) => { const k = monthKey(r.captured_at as string); if (k in fee) fee[k] += r.amount_paise / 100; });
      const byCourse: Record<string, number> = {};
      (enr.data as unknown as { courses: { title: string } | null }[]).forEach((r) => { const t = r.courses?.title ?? 'Unknown'; byCourse[t] = (byCourse[t] ?? 0) + 1; });
      return {
        admissions: months.map((m) => ({ month: m, students: adm[m] })),
        fees: months.map((m) => ({ month: m, rupees: fee[m] })),
        courses: Object.entries(byCourse).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8),
      };
    },
  });
  const recent = useQuery({
    queryKey: ['dashboard-recent'],
    queryFn: async () => {
      const [stu, pay, cls, ann] = await Promise.all([
        supabase.from('student_profiles').select('user_id,student_code,created_at,profiles(full_name)').order('created_at', { ascending: false }).limit(5),
        isAdmin ? supabase.from('payments').select('id,amount_paise,status,created_at,courses(title)').order('created_at', { ascending: false }).limit(5) : Promise.resolve({ data: [], error: null }),
        supabase.from('class_schedules').select('id,topic,starts_at,courses(title)').gte('starts_at', new Date().toISOString()).neq('status', 'cancelled').order('starts_at').limit(5),
        supabase.from('announcements').select('id,title,published_at').order('published_at', { ascending: false }).limit(5),
      ]);
      return { stu: (stu.data ?? []) as any[], pay: (pay.data ?? []) as any[], cls: (cls.data ?? []) as any[], ann: (ann.data ?? []) as any[] };
    },
  });

  const s = stats.data;
  const cards: [string, number | undefined, boolean?][] = [
    ['Total students', s?.students], ['Faculty', s?.faculty, !isAdmin && state?.role !== 'staff'], ['Active courses', s?.courses],
    ['Online enrollments', s?.online], ['Offline enrollments', s?.offline], ['Successful payments', s?.paid, !isAdmin],
    ['Pending enrollments', s?.pendingEnr], ['New enquiries', s?.enquiries, !isAdmin && !state?.permissions.includes('enquiries.manage')], ['Upcoming classes', s?.upcoming],
  ];
  const mode = s ? [{ name: 'Online', value: s.online }, { name: 'Offline', value: s.offline }] : [];

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" subtitle={`Welcome, ${state?.profile.full_name}`} />
      {(stats.isError || trends.isError) && <ErrorState message="Some dashboard data could not be loaded. Check your connection and refresh." />}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        {cards.filter((c) => !c[2]).map(([label, v]) => (
          <Card key={label} className="p-4"><p className="text-xs text-muted sm:text-sm">{label}</p><p className="font-head text-2xl font-extrabold sm:text-3xl">{stats.isLoading ? '…' : v ?? '–'}</p></Card>))}
      </div>
      {isAdmin && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><h2 className="mb-2 font-head font-bold">Monthly admissions</h2><div className="h-56"><ResponsiveContainer><BarChart data={trends.data?.admissions ?? []} margin={{ left: 0, right: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="#e6e0cf" /><XAxis dataKey="month" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={40} /><Tooltip /><Bar dataKey="students" fill={NAVY} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
          <Card><h2 className="mb-2 font-head font-bold">Monthly fee collection (₹)</h2><div className="h-56"><ResponsiveContainer><LineChart data={trends.data?.fees ?? []} margin={{ left: 0, right: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="#e6e0cf" /><XAxis dataKey="month" tick={{ fontSize: 11 }} /><YAxis width={56} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : String(v))} /><Tooltip formatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} /><Line dataKey="rupees" stroke={GOLD} strokeWidth={3} dot={false} /></LineChart></ResponsiveContainer></div></Card>
          <Card><h2 className="mb-2 font-head font-bold">Online vs offline</h2><div className="h-56"><ResponsiveContainer><PieChart><Pie data={mode} dataKey="value" nameKey="name" innerRadius={40} outerRadius={80}><Cell fill={NAVY} /><Cell fill={GOLD} /></Pie><Legend /><Tooltip /></PieChart></ResponsiveContainer></div></Card>
          <Card><h2 className="mb-2 font-head font-bold">Enrollments by course</h2><div className="h-56"><ResponsiveContainer><BarChart layout="vertical" data={trends.data?.courses ?? []}><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 11 }} interval={0} /><Tooltip /><Bar dataKey="value" fill={NAVY} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div></Card>
        </div>)}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-2 font-head font-bold">Recent registrations</h2><ul className="divide-y divide-line text-sm">{(recent.data?.stu ?? []).map((r) => <li key={r.user_id} className="flex justify-between py-2"><span>{r.profiles?.full_name}</span><span className="text-muted">{r.student_code}</span></li>)}{!recent.data?.stu.length && <li className="py-2 text-muted">None yet</li>}</ul></Card>
        <Card><h2 className="mb-2 font-head font-bold">Upcoming classes</h2><ul className="divide-y divide-line text-sm">{(recent.data?.cls ?? []).map((r) => <li key={r.id} className="py-2"><b>{r.topic}</b> <span className="text-muted">· {r.courses?.title} · {formatIST(r.starts_at)}</span></li>)}{!recent.data?.cls.length && <li className="py-2 text-muted">None scheduled</li>}</ul></Card>
        {isAdmin && <Card><h2 className="mb-2 font-head font-bold">Recent payments</h2><ul className="divide-y divide-line text-sm">{(recent.data?.pay ?? []).map((r) => <li key={r.id} className="flex justify-between py-2"><span>{r.courses?.title}</span><span>{formatINR(r.amount_paise)} · {r.status}</span></li>)}{!recent.data?.pay.length && <li className="py-2 text-muted">None yet</li>}</ul></Card>}
        <Card><h2 className="mb-2 font-head font-bold">Recent announcements</h2><ul className="divide-y divide-line text-sm">{(recent.data?.ann ?? []).map((r) => <li key={r.id} className="py-2">{r.title}</li>)}{!recent.data?.ann.length && <li className="py-2 text-muted">None yet</li>}</ul></Card>
      </div>
      {isAdmin && <Card><h2 className="mb-3 font-head font-bold">Quick actions</h2><div className="flex flex-wrap gap-2">
        <Button asChild variant="navy"><Link to="/management/students">Students</Link></Button>
        <Button asChild variant="navy"><Link to="/management/faculty">Invite teacher</Link></Button>
        <Button asChild variant="navy"><Link to="/management/courses">Create course</Link></Button>
        <Button asChild variant="navy"><Link to="/management/materials">Upload material</Link></Button>
        <Button asChild variant="outline"><Link to="/management/enrollments">Approve enrollments</Link></Button></div></Card>}
    </div>
  );
}
