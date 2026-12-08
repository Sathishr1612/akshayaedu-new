import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { run, useCoursesLite } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { useAuth } from '@/features/auth/AuthProvider';
import { buildPath, signedUrl, uploadWithProgress, validateFile, ALLOWED } from '@/features/materials/upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/forms/Field';
import { Notice, type Msg } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge, statusTone } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';
import { formatIST } from '@/lib/utils';

interface Mat { id: string; title: string; category: string; kind: 'pdf' | 'docx' | 'image' | 'link'; storage_path: string | null; external_url: string | null; file_size_bytes: number | null; status: string; created_at: string; chapter_id: string | null; chapters: { title: string } | null }
const sel = 'min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base';

export default function MaterialsPage() {
  const { state } = useAuth();
  const courses = useCoursesLite();
  const [courseId, setCourseId] = useState('');
  const chapters = useQuery({ enabled: !!courseId, queryKey: ['chapters', courseId], queryFn: () => run<{ id: string; title: string }[]>(supabase.from('chapters').select('id,title').eq('course_id', courseId).order('position')) });
  const mats = useQuery({ enabled: !!courseId, queryKey: ['materials', courseId], queryFn: () => run<Mat[]>(supabase.from('study_materials').select('id,title,category,kind,storage_path,external_url,file_size_bytes,status,created_at,chapter_id,chapters(title)').eq('course_id', courseId).order('created_at', { ascending: false })) });
  const a = useAction(['materials', 'chapters']);
  const [f, setF] = useState({ title: '', category: 'notes', chapter: '', link: '' });
  const [file, setFile] = useState<File | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [newChapter, setNewChapter] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    if (!state) return;
    const base = { course_id: courseId, chapter_id: f.chapter || null, title: f.title.trim(), category: f.category, uploaded_by: state.profile.id, status: 'draft' };
    try {
      if (f.link) {
        if (!/^https:\/\//i.test(f.link)) throw new Error('Links must start with https://');
        const { error } = await supabase.from('study_materials').insert({ ...base, kind: 'link', external_url: f.link.trim() }); if (error) throw error;
      } else {
        if (!file) throw new Error('Choose a file or paste a link.');
        const bad = validateFile(file); if (bad) throw new Error(bad);
        const path = buildPath(courseId, file.name); setPct(0);
        await uploadWithProgress(path, file, setPct);
        const { error } = await supabase.from('study_materials').insert({ ...base, kind: ALLOWED[file.type].kind, storage_path: path, file_size_bytes: file.size, mime_type: file.type });
        if (error) { await supabase.storage.from('course-materials').remove([path]); throw error; }   // no orphan files
      }
      setMsg({ ok: true, text: 'Saved as a draft. Publish it when ready so students can see it.' }); setF({ title: '', category: 'notes', chapter: '', link: '' }); setFile(null);
      await a.run(async () => ({ error: null }), 'Saved.');
    } catch (err) { setMsg({ ok: false, text: friendlyError(err) }); } finally { setPct(null); }
  };
  const open = async (m: Mat) => { try { window.open(m.kind === 'link' ? m.external_url! : await signedUrl(m.storage_path!), '_blank', 'noopener'); } catch (e) { setMsg({ ok: false, text: friendlyError(e) }); } };
  const remove = async (m: Mat) => {
    if (!window.confirm(`Delete "${m.title}"? Students will lose access. This cannot be undone.`)) return;
    const ok = await a.run(() => supabase.from('study_materials').delete().eq('id', m.id), 'Deleted.');
    if (ok && m.storage_path) await supabase.storage.from('course-materials').remove([m.storage_path]);
  };

  return (
    <div className="space-y-5">
      <PageHeader title={state?.role === 'teacher' ? 'Upload materials' : 'Study materials'} subtitle="Files are private. Students get short-lived links, only for courses they are enrolled in." />
      <Field id="course" label="Course"><select id="course" className={sel} value={courseId} onChange={(e) => setCourseId(e.target.value)}><option value="">Select a course</option>{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
      {courseId && <>
        <Card><h2 className="mb-3 font-head font-bold">Add material</h2><Notice msg={msg} /><Notice msg={a.msg} />
          <form onSubmit={submit} className="mt-2 grid gap-3 sm:grid-cols-2">
            <Field id="mtitle" label="Title"><Input id="mtitle" required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
            <Field id="mcat" label="Type"><select id="mcat" className={sel} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="notes">Notes</option><option value="question_paper">Question paper</option><option value="assignment">Assignment</option><option value="resource">Learning resource</option></select></Field>
            <Field id="mch" label="Chapter"><select id="mch" className={sel} value={f.chapter} onChange={(e) => setF({ ...f, chapter: e.target.value })}><option value="">No chapter</option>{chapters.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>
            <Field id="mfile" label="File (PDF, DOCX, JPG, PNG · max 25 MB)"><input id="mfile" type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" disabled={!!f.link} className="block min-h-[44px] w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
            <div className="sm:col-span-2"><Field id="mlink" label="…or an external link (https)"><Input id="mlink" type="url" placeholder="https://" value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} /></Field></div>
            {pct !== null && <div className="sm:col-span-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className="h-3 overflow-hidden rounded-full bg-gold-soft"><div className="h-full bg-navy transition-all" style={{ width: `${pct}%` }} /></div><p className="mt-1 text-sm">{pct}%</p></div>}
            <div className="sm:col-span-2"><Button type="submit" variant="navy" disabled={pct !== null}>{pct !== null ? 'Uploading…' : 'Save material'}</Button></div>
          </form>
          <form className="mt-4 flex gap-2 border-t border-line pt-4" onSubmit={async (e) => { e.preventDefault(); if (await a.run(() => supabase.from('chapters').insert({ course_id: courseId, title: newChapter.trim(), position: (chapters.data?.length ?? 0) + 1 }), 'Chapter added.')) setNewChapter(''); }}>
            <Input aria-label="New chapter name" placeholder="New chapter name" required value={newChapter} onChange={(e) => setNewChapter(e.target.value)} /><Button type="submit" variant="outline">Add chapter</Button></form></Card>
        <DataTable rows={mats.data ?? []} empty={mats.isLoading ? 'Loading…' : 'No materials yet'} columns={[
          { header: 'Title', primary: true, cell: (m) => m.title },
          { header: 'Chapter', cell: (m) => m.chapters?.title ?? '–' },
          { header: 'Type', cell: (m) => `${m.category.replace('_', ' ')} · ${m.kind}${m.file_size_bytes ? ` · ${(m.file_size_bytes / 1048576).toFixed(1)} MB` : ''}` },
          { header: 'Added', cell: (m) => formatIST(m.created_at, { dateStyle: 'medium' }) },
          { header: 'Status', cell: (m) => <Badge tone={statusTone(m.status)}>{m.status}</Badge> },
          { header: 'Actions', cell: (m) => <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => open(m)}>Open</Button>
            <Button variant="outline" disabled={a.busy} onClick={() => a.run(() => supabase.from('study_materials').update({ status: m.status === 'published' ? 'draft' : 'published' }).eq('id', m.id), m.status === 'published' ? 'Unpublished.' : 'Published.')}>{m.status === 'published' ? 'Unpublish' : 'Publish'}</Button>
            <Button variant="ghost" onClick={() => remove(m)}>Delete</Button></div> },
        ]} /></>}
    </div>
  );
}
