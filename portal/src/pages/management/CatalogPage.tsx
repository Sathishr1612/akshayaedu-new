import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useClasses, useSubjects } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/PageHeader';
import { Notice } from '@/components/common/Notice';
import { Badge } from '@/components/common/Badge';

/** Classes (activate/deactivate) and subjects (create/activate/deactivate). Admin only (enforced by RLS). */
export default function CatalogPage() {
  const classes = useClasses(); const subjects = useSubjects();
  const a = useAction(['classes', 'subjects']);
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  return (
    <div className="space-y-5">
      <PageHeader title="Classes and subjects" subtitle="Deactivated items disappear from new course forms and public filters." />
      <Notice msg={a.msg} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-3 font-head font-bold">Classes</h2>
          <ul className="divide-y divide-line">{classes.data?.map((c) => (
            <li key={c.id} className="flex min-h-[48px] items-center justify-between gap-2"><span>{c.name} {!c.is_active && <Badge>inactive</Badge>}</span>
              <Button variant="outline" disabled={a.busy} onClick={() => a.run(() => supabase.from('academic_classes').update({ is_active: !c.is_active }).eq('id', c.id), `${c.name} ${c.is_active ? 'deactivated' : 'activated'}.`)}>{c.is_active ? 'Deactivate' : 'Activate'}</Button></li>))}</ul>
          <form className="mt-4 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const g = Number(grade); if (!(g >= 1 && g <= 12)) return; if (await a.run(() => supabase.from('academic_classes').insert({ grade: g, name: `Class ${g}` }), `Class ${g} added.`)) setGrade(''); }}>
            <Input aria-label="Grade number" type="number" min={1} max={12} placeholder="Add grade (1-12)" value={grade} onChange={(e) => setGrade(e.target.value)} /><Button type="submit" variant="navy" disabled={a.busy}>Add</Button></form></Card>
        <Card><h2 className="mb-3 font-head font-bold">Subjects</h2>
          <ul className="divide-y divide-line">{subjects.data?.map((s) => (
            <li key={s.id} className="flex min-h-[48px] items-center justify-between gap-2"><span>{s.name} {!s.is_active && <Badge>inactive</Badge>}</span>
              <Button variant="outline" disabled={a.busy} onClick={() => a.run(() => supabase.from('subjects').update({ is_active: !s.is_active }).eq('id', s.id), `${s.name} ${s.is_active ? 'deactivated' : 'activated'}.`)}>{s.is_active ? 'Deactivate' : 'Activate'}</Button></li>))}</ul>
          <form className="mt-4 flex gap-2" onSubmit={async (e) => { e.preventDefault(); const n = name.trim(); if (!n) return; if (await a.run(() => supabase.from('subjects').insert({ name: n }), `${n} added.`)) setName(''); }}>
            <Input aria-label="Subject name" placeholder="New subject" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit" variant="navy" disabled={a.busy}>Add</Button></form></Card>
      </div>
    </div>
  );
}
