import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { run, useClasses, useCoursesLite, useSubjects } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/Field';
import { Modal } from '@/components/common/Modal';
import { Notice, type Msg } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface Assign { id: string; course_id: string | null; courses: { title: string } | null; subjects: { name: string } | null; academic_classes: { name: string } | null }
interface Row { id: string; user_id: string; faculty_code: string; show_publicly: boolean; profiles: { full_name: string; email: string; phone: string | null; is_active: boolean } | null; teacher_assignments: Assign[] }
const sel = 'min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base';

function Invite({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ full_name: '', email: '', phone: '', role: 'teacher' }); const [perms, setPerms] = useState<string[]>([]);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<Msg>(null);
  const codes = useQuery({ queryKey: ['permissions'], queryFn: () => run<{ code: string; description: string }[]>(supabase.from('permissions').select('*').order('code')) });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    // The Edge Function re-checks that the caller is an admin; this form is only a convenience.
    const { error, data } = await supabase.functions.invoke('invite-user', { body: { ...f, phone: f.phone || undefined, permissions: f.role === 'staff' ? perms : undefined } });
    setBusy(false);
    if (error || data?.error) return setMsg({ ok: false, text: data?.error ?? friendlyError(error) });
    setMsg({ ok: true, text: 'Invitation sent. They will set their own password from the email link.' }); onDone();
  };
  return (
    <form onSubmit={submit} className="space-y-3"><Notice msg={msg} />
      <Field id="iname" label="Full name"><Input id="iname" required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
      <Field id="iemail" label="Email"><Input id="iemail" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field id="iphone" label="Mobile (optional)"><Input id="iphone" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <Field id="irole" label="Role"><select id="irole" className={sel} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="teacher">Teacher</option><option value="staff">Staff</option></select></Field>
      {f.role === 'staff' && <fieldset className="space-y-1 rounded-xl border border-line p-3"><legend className="px-1 text-sm font-semibold">Staff permissions</legend>
        {codes.data?.map((c) => <label key={c.code} className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={perms.includes(c.code)} onChange={(e) => setPerms(e.target.checked ? [...perms, c.code] : perms.filter((p) => p !== c.code))} />{c.description}</label>)}</fieldset>}
      <Button type="submit" variant="navy" disabled={busy}>{busy ? 'Sending…' : 'Send invitation'}</Button></form>
  );
}

function Assignments({ t }: { t: Row }) {
  const classes = useClasses(); const subjects = useSubjects(); const courses = useCoursesLite();
  const a = useAction(['faculty']);
  const [kind, setKind] = useState<'rule' | 'course'>('rule'); const [subject, setSubject] = useState(''); const [cls, setCls] = useState(''); const [course, setCourse] = useState('');
  return (
    <div className="space-y-3"><Notice msg={a.msg} />
      <ul className="divide-y divide-line">{t.teacher_assignments.map((x) => <li key={x.id} className="flex items-center justify-between gap-2 py-2 text-sm">
        <span>{x.course_id ? <>Course: <b>{x.courses?.title}</b></> : <>All <b>{x.subjects?.name}</b> courses in <b>{x.academic_classes?.name}</b></>}</span>
        <Button variant="outline" disabled={a.busy} onClick={() => window.confirm('Remove this assignment? The teacher loses access immediately.') && a.run(() => supabase.from('teacher_assignments').delete().eq('id', x.id), 'Assignment removed.')}>Remove</Button></li>)}
        {!t.teacher_assignments.length && <li className="py-2 text-sm text-muted">No assignments: this teacher cannot see any course yet.</li>}</ul>
      <form className="space-y-2 rounded-xl bg-cream p-3" onSubmit={(e) => { e.preventDefault(); a.run(() => supabase.from('teacher_assignments').insert(kind === 'course' ? { teacher_id: t.user_id, course_id: course } : { teacher_id: t.user_id, subject_id: subject, class_id: cls }), 'Assignment added.'); }}>
        <select aria-label="Assignment type" className={sel} value={kind} onChange={(e) => setKind(e.target.value as 'rule' | 'course')}><option value="rule">Subject + class (e.g. Physics, Class 10)</option><option value="course">One specific course</option></select>
        {kind === 'rule' ? <div className="grid gap-2 sm:grid-cols-2"><select aria-label="Subject" required className={sel} value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">Subject</option>{subjects.data?.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select aria-label="Class" required className={sel} value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Class</option>{classes.data?.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          : <select aria-label="Course" required className={sel} value={course} onChange={(e) => setCourse(e.target.value)}><option value="">Course</option>{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>}
        <Button type="submit" variant="navy" disabled={a.busy}>Add assignment</Button></form></div>
  );
}

export default function FacultyPage() {
  const q = useQuery({ queryKey: ['faculty'], queryFn: async () => (await run<Omit<Row, 'id'>[]>(supabase.from('teacher_profiles').select('user_id,faculty_code,show_publicly,profiles(full_name,email,phone,is_active),teacher_assignments(id,course_id,courses(title),subjects(name),academic_classes(name))').is('archived_at', null).order('faculty_code'))).map((r) => ({ ...r, id: r.user_id })) as Row[] });
  const a = useAction(['faculty']);
  const [invite, setInvite] = useState(false); const [assign, setAssign] = useState<Row | null>(null);
  return (
    <div>
      <PageHeader title="Faculty" subtitle="Teachers see only the courses assigned to them." actions={<Button variant="navy" onClick={() => setInvite(true)}>Invite teacher / staff</Button>} />
      <div className="mb-3"><Notice msg={a.msg} /></div>
      <DataTable rows={q.data ?? []} empty={q.isLoading ? 'Loading…' : 'No faculty yet. Invite your first teacher.'} columns={[
        { header: 'Name', primary: true, cell: (r) => <>{r.profiles?.full_name} <span className="text-sm font-normal text-muted">{r.faculty_code}</span></> },
        { header: 'Contact', cell: (r) => <span className="break-all">{r.profiles?.email}<br />{r.profiles?.phone}</span> },
        { header: 'Assigned', cell: (r) => r.teacher_assignments.length ? `${r.teacher_assignments.length} assignment(s)` : <Badge tone="amber">none</Badge> },
        { header: 'Public profile', cell: (r) => <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={r.show_publicly} onChange={(e) => a.run(() => supabase.from('teacher_profiles').update({ show_publicly: e.target.checked }).eq('user_id', r.user_id), 'Updated.')} />Show</label> },
        { header: 'Status', cell: (r) => r.profiles?.is_active ? <Badge tone="green">active</Badge> : <Badge tone="red">deactivated</Badge> },
        { header: 'Actions', cell: (r) => <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setAssign(r)}>Assignments</Button>
          <Button variant="ghost" disabled={a.busy} onClick={() => window.confirm(`${r.profiles?.is_active ? 'Deactivate' : 'Activate'} ${r.profiles?.full_name}?`) && a.run(() => supabase.rpc('set_user_active', { p_user: r.user_id, p_active: !r.profiles?.is_active }), 'Account updated.')}>{r.profiles?.is_active ? 'Deactivate' : 'Activate'}</Button></div> },
      ]} />
      <Modal open={invite} title="Invite a team member" onClose={() => setInvite(false)}><Invite onDone={() => a.run(async () => ({ error: null }), 'Invitation sent.')} /></Modal>
      <Modal open={!!assign} title={`Assignments · ${assign?.profiles?.full_name ?? ''}`} onClose={() => setAssign(null)}>{assign && <Assignments t={q.data?.find((x) => x.id === assign.id) ?? assign} />}</Modal>
    </div>
  );
}
