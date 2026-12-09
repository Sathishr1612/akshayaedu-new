import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run, useCoursesLite } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { useAuth } from '@/features/auth/AuthProvider';
import { exportToExcel } from '@/utils/excel';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/forms/Field';
import { Notice, type Msg } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable } from '@/components/tables/DataTable';

const sel = 'min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base';

// ------------------------------------------------------------------ announcements
export function AnnouncementsPage() {
  const { state } = useAuth();
  const courses = useCoursesLite();
  const q = useQuery({ queryKey: ['announcements'], queryFn: () => run<{ id: string; title: string; body: string; course_id: string | null; published_at: string; courses: { title: string } | null }[]>(supabase.from('announcements').select('id,title,body,course_id,published_at,courses(title)').order('published_at', { ascending: false }).limit(100)) });
  const a = useAction(['announcements']);
  const [f, setF] = useState({ title: '', body: '', course: '' });
  const isAdmin = state?.role === 'admin';
  return (
    <div className="space-y-5"><PageHeader title="Announcements" subtitle="Students receive an in-app notification. Teachers can post to their own courses." />
      <Card><Notice msg={a.msg} />
        <form className="mt-2 space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await a.run(() => supabase.from('announcements').insert({ title: f.title.trim(), body: f.body.trim(), course_id: f.course || null, created_by: state!.profile.id }), 'Announcement published.')) setF({ title: '', body: '', course: '' }); }}>
          <Field id="at" label="Title"><Input id="at" required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field id="ab" label="Message"><textarea id="ab" required rows={3} maxLength={4000} className="w-full rounded-xl border border-line p-3" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
          <Field id="ac" label="Audience"><select id="ac" required={!isAdmin} className={sel} value={f.course} onChange={(e) => setF({ ...f, course: e.target.value })}>{isAdmin && <option value="">Everyone</option>}{!isAdmin && <option value="">Select a course</option>}{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
          <Button type="submit" variant="navy" disabled={a.busy}>Publish</Button></form></Card>
      <DataTable rows={q.data ?? []} empty={q.isLoading ? 'Loading…' : 'No announcements'} columns={[{ header: 'Title', primary: true, cell: (r) => r.title }, { header: 'Message', cell: (r) => <span className="line-clamp-2">{r.body}</span> }, { header: 'Audience', cell: (r) => r.courses?.title ?? 'Everyone' }, { header: 'Posted', cell: (r) => formatIST(r.published_at, { dateStyle: 'medium' }) },
        { header: '', cell: (r) => <Button variant="ghost" onClick={() => window.confirm('Delete this announcement?') && a.run(() => supabase.from('announcements').delete().eq('id', r.id), 'Deleted.')}>Delete</Button> }]} />
    </div>
  );
}

// ------------------------------------------------------------------ my students (teacher)
export function MyStudentsPage() {
  const q = useQuery({ queryKey: ['my-students'], queryFn: async () => (await run<{ id: string; status: string; courses: { title: string } | null; student_profiles: { student_code: string; academic_classes: { name: string } | null; profiles: { full_name: string } | null } | null }[]>(supabase.from('enrollments').select('id,status,courses(title),student_profiles(student_code,academic_classes(name),profiles(full_name))').eq('status', 'active').limit(1000))) });
  return (
    <div><PageHeader title="My students" subtitle="Students enrolled in the courses assigned to you." />
      <DataTable rows={q.data ?? []} empty={q.isLoading ? 'Loading…' : 'No students yet'} columns={[{ header: 'Student', primary: true, cell: (r) => <>{r.student_profiles?.profiles?.full_name} <span className="text-sm font-normal text-muted">{r.student_profiles?.student_code}</span></> }, { header: 'Class', cell: (r) => r.student_profiles?.academic_classes?.name }, { header: 'Course', cell: (r) => r.courses?.title }]} /></div>
  );
}

// ------------------------------------------------------------------ reports
type Col = { header: string; key: string; width?: number };
interface Report { label: string; hint: string; load: (from: string, to: string) => Promise<{ cols: Col[]; rows: Record<string, unknown>[] }> }
const inRange = (iso: string | null, from: string, to: string) => !!iso && (!from || iso >= from) && (!to || iso <= to + 'T23:59:59');
const REPORTS: Report[] = [
  { label: 'Student list', hint: 'All registered students', load: async () => { const r = await run<any[]>(supabase.from('student_profiles').select('student_code,created_at,guardian_name,guardian_phone,profiles(full_name,email,phone,is_active),academic_classes(name)').limit(2000)); return { cols: [{ header: 'Student ID', key: 'c' }, { header: 'Name', key: 'n', width: 28 }, { header: 'Class', key: 'k' }, { header: 'Email', key: 'e', width: 30 }, { header: 'Guardian', key: 'g', width: 24 }, { header: 'Status', key: 's' }], rows: r.map((x) => ({ c: x.student_code, n: x.profiles?.full_name, k: x.academic_classes?.name, e: x.profiles?.email, g: x.guardian_name, s: x.profiles?.is_active ? 'Active' : 'Deactivated' })) }; } },
  { label: 'Faculty list', hint: 'Teachers and their assignments', load: async () => { const r = await run<any[]>(supabase.from('teacher_profiles').select('faculty_code,profiles(full_name,email,is_active),teacher_assignments(id)')); return { cols: [{ header: 'Faculty ID', key: 'c' }, { header: 'Name', key: 'n', width: 28 }, { header: 'Email', key: 'e', width: 30 }, { header: 'Assignments', key: 'a' }, { header: 'Status', key: 's' }], rows: r.map((x) => ({ c: x.faculty_code, n: x.profiles?.full_name, e: x.profiles?.email, a: x.teacher_assignments.length, s: x.profiles?.is_active ? 'Active' : 'Deactivated' })) }; } },
  { label: 'Course enrollments', hint: 'Every enrollment with status', load: async () => { const r = await run<any[]>(supabase.from('enrollments').select('status,created_at,student_profiles(student_code,profiles(full_name)),courses(title,mode)').limit(5000)); return { cols: [{ header: 'Student ID', key: 'c' }, { header: 'Student', key: 'n', width: 28 }, { header: 'Course', key: 't', width: 32 }, { header: 'Mode', key: 'm' }, { header: 'Status', key: 's' }, { header: 'Requested', key: 'd' }], rows: r.map((x) => ({ c: x.student_profiles?.student_code, n: x.student_profiles?.profiles?.full_name, t: x.courses?.title, m: x.courses?.mode, s: x.status, d: formatIST(x.created_at, { dateStyle: 'medium' }) })) }; } },
  { label: 'Payment history', hint: 'Captured payments in the date range (simulated ones are marked)', load: async (f, t) => { const r = await run<any[]>(supabase.from('payments').select('amount_paise,method,status,receipt_no,reference,created_at,student_profiles(profiles(full_name)),courses(title)').eq('status', 'captured').limit(5000)); return { cols: [{ header: 'Receipt', key: 'r' }, { header: 'Date', key: 'd' }, { header: 'Student', key: 'n', width: 28 }, { header: 'Course', key: 'c', width: 32 }, { header: 'Amount (INR)', key: 'a' }, { header: 'Method', key: 'm' }, { header: 'Note', key: 'x' }], rows: r.filter((x) => inRange(x.created_at, f, t)).map((x) => ({ r: x.receipt_no, d: formatIST(x.created_at, { dateStyle: 'medium' }), n: x.student_profiles?.profiles?.full_name, c: x.courses?.title, a: x.amount_paise / 100, m: x.method, x: x.reference?.startsWith('DEMO') ? 'SIMULATED' : x.reference })) }; } },
  { label: 'Pending payments', hint: 'Enrollments awaiting payment or approval', load: async () => { const r = await run<any[]>(supabase.from('enrollments').select('created_at,student_profiles(profiles(full_name)),courses(title,fee_paise)').eq('status', 'pending')); return { cols: [{ header: 'Student', key: 'n', width: 28 }, { header: 'Course', key: 'c', width: 32 }, { header: 'Fee (INR)', key: 'f' }, { header: 'Requested', key: 'd' }], rows: r.map((x) => ({ n: x.student_profiles?.profiles?.full_name, c: x.courses?.title, f: x.courses?.fee_paise / 100, d: formatIST(x.created_at, { dateStyle: 'medium' }) })) }; } },
  { label: 'Attendance summary', hint: 'Attendance % per student and course', load: async () => { const r = await run<any[]>(supabase.from('attendance').select('status,enrollment_id').limit(20000)); const en = await run<any[]>(supabase.from('enrollments').select('id,student_profiles(student_code,profiles(full_name)),courses(title)').limit(5000)); const m = new Map<string, { t: number; ok: number }>(); r.forEach((x) => { const v = m.get(x.enrollment_id) ?? { t: 0, ok: 0 }; v.t++; if (x.status !== 'absent') v.ok++; m.set(x.enrollment_id, v); }); return { cols: [{ header: 'Student ID', key: 'c' }, { header: 'Student', key: 'n', width: 28 }, { header: 'Course', key: 't', width: 32 }, { header: 'Classes', key: 'k' }, { header: 'Attended', key: 'a' }, { header: 'Attendance %', key: 'p' }], rows: en.filter((e) => m.has(e.id)).map((e) => { const v = m.get(e.id)!; return { c: e.student_profiles?.student_code, n: e.student_profiles?.profiles?.full_name, t: e.courses?.title, k: v.t, a: v.ok, p: Math.round((100 * v.ok) / v.t) }; }) }; } },
  { label: 'Test results', hint: 'Best score per student per online test', load: async () => { const r = await run<any[]>(supabase.from('test_attempts').select('score,total_marks,status,test_id,student_profiles(student_code,profiles(full_name))').eq('status', 'submitted').limit(20000)); const ts = await run<any[]>(supabase.from('tests').select('id,title,courses(title)')); return { cols: [{ header: 'Student ID', key: 'c' }, { header: 'Student', key: 'n', width: 28 }, { header: 'Test', key: 't', width: 34 }, { header: 'Course', key: 'k', width: 28 }, { header: 'Score', key: 's' }, { header: 'Out of', key: 'o' }], rows: r.map((x) => { const t = ts.find((y) => y.id === x.test_id); return { c: x.student_profiles?.student_code, n: x.student_profiles?.profiles?.full_name, t: t?.title, k: t?.courses?.title, s: x.score, o: x.total_marks }; }) }; } },
  { label: 'Admission enquiries', hint: 'Enquiries in the date range', load: async (f, t) => { const r = await run<any[]>(supabase.from('enquiries').select('*').limit(5000)); return { cols: [{ header: 'Date', key: 'd' }, { header: 'Name', key: 'n', width: 26 }, { header: 'Phone', key: 'p' }, { header: 'Class', key: 'g' }, { header: 'Interest', key: 'i', width: 30 }, { header: 'Status', key: 's' }], rows: r.filter((x) => inRange(x.created_at, f, t)).map((x) => ({ d: formatIST(x.created_at, { dateStyle: 'medium' }), n: x.student_name, p: x.phone, g: x.grade, i: x.interested_course, s: x.status })) }; } },
];

export function ReportsPage() {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [msg, setMsg] = useState<Msg>(null); const [busy, setBusy] = useState('');
  const go = async (r: Report) => {
    setBusy(r.label); setMsg(null);
    try { const { cols, rows } = await r.load(from, to); if (!rows.length) setMsg({ ok: false, text: `${r.label}: nothing to export for this selection.` }); else { await exportToExcel(r.label.toLowerCase().replace(/\s+/g, '-'), cols, rows); setMsg({ ok: true, text: `${r.label}: ${rows.length} rows exported.` }); } }
    catch { setMsg({ ok: false, text: `Could not build "${r.label}". You may not have permission for this report.` }); } finally { setBusy(''); }
  };
  return (
    <div className="space-y-4"><PageHeader title="Reports" subtitle="Excel exports of live data. You only get the records you are authorised to see." />
      <div className="flex flex-wrap items-center gap-3 text-sm"><label>From <input type="date" className="min-h-[44px] rounded-xl border border-line px-2" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>To <input type="date" className="min-h-[44px] rounded-xl border border-line px-2" value={to} onChange={(e) => setTo(e.target.value)} /></label><span className="text-muted">(applies to payments and enquiries)</span></div>
      <Notice msg={msg} />
      <ul className="grid gap-3 sm:grid-cols-2">{REPORTS.map((r) => <li key={r.label}><Card className="flex h-full flex-col gap-2 p-4"><h2 className="font-head font-bold">{r.label}</h2><p className="text-sm text-muted">{r.hint}</p><Button className="mt-auto" variant="navy" disabled={!!busy} onClick={() => go(r)}>{busy === r.label ? 'Preparing…' : 'Export Excel'}</Button></Card></li>)}</ul></div>
  );
}

// ------------------------------------------------------------------ settings
export function SettingsPage() {
  const q = useQuery({ queryKey: ['settings'], queryFn: () => run<{ key: string; value: any }[]>(supabase.from('settings').select('key,value')) });
  const a = useAction(['settings']);
  const th = q.data?.find((s) => s.key === 'performance_thresholds')?.value ?? { weak_below: 40, average_below: 70 };
  const minq = q.data?.find((s) => s.key === 'min_questions_for_classification')?.value ?? 5;
  const [f, setF] = useState<{ weak: string; avg: string; minq: string } | null>(null);
  const v = f ?? { weak: String(th.weak_below), avg: String(th.average_below), minq: String(minq) };
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); const w = Number(v.weak), av = Number(v.avg), m = Number(v.minq);
    if (!(w > 0 && av > w && av <= 100 && m >= 1)) return a.setMsg({ ok: false, text: 'Use 0 < weak < average ≤ 100, and at least 1 question.' });
    await a.run(() => supabase.from('settings').upsert([{ key: 'performance_thresholds', value: { weak_below: w, average_below: av }, is_public: false }, { key: 'min_questions_for_classification', value: m, is_public: false }], { onConflict: 'key' }), 'Settings saved. New performance bands apply immediately.');
  };
  return (
    <div className="max-w-xl space-y-5"><PageHeader title="Settings" subtitle="Rules used by the performance analysis. No AI: just these thresholds." />
      <Card><Notice msg={a.msg} /><form className="mt-2 space-y-3" onSubmit={save}>
        <Field id="sw" label="Weak if accuracy is below (%)"><Input id="sw" type="number" min={1} max={99} value={v.weak} onChange={(e) => setF({ ...v, weak: e.target.value })} /></Field>
        <Field id="sa" label="Average if accuracy is below (%), otherwise strong"><Input id="sa" type="number" min={2} max={100} value={v.avg} onChange={(e) => setF({ ...v, avg: e.target.value })} /></Field>
        <Field id="sm" label="Minimum questions before a topic is classified"><Input id="sm" type="number" min={1} max={50} value={v.minq} onChange={(e) => setF({ ...v, minq: e.target.value })} /></Field>
        <Button type="submit" variant="navy" disabled={a.busy}>Save settings</Button></form></Card>
      <Card><h2 className="font-head font-bold">Other settings</h2><ul className="mt-2 list-disc pl-5 text-sm text-muted"><li>Classes and subjects: <Link className="underline" to="/management/subjects">Subjects</Link> page.</li><li>Upload limit: 25 MB; PDF, DOCX, JPG, PNG.</li><li>Payment gateway: configured with Razorpay keys at go-live.</li></ul></Card>
    </div>
  );
}
