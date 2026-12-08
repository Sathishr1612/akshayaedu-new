import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { run, useClasses } from '@/features/common/queries';
import { useAction } from '@/features/common/useAction';
import { useAuth } from '@/features/auth/AuthProvider';
import { exportToExcel } from '@/utils/excel';
import { formatIST } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/common/Notice';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/common/Badge';
import { DataTable } from '@/components/tables/DataTable';

interface Row { id: string; user_id: string; student_code: string; class_id: string | null; guardian_name: string | null; guardian_phone: string | null; guardian_consent_at: string | null; created_at: string; profiles: { full_name: string; email: string; phone: string | null; is_active: boolean } | null; academic_classes: { name: string } | null }

export default function StudentsPage() {
  const { state } = useAuth();
  const classes = useClasses();
  const q = useQuery({ queryKey: ['students'], queryFn: async () => (await run<Omit<Row, 'id'>[]>(supabase.from('student_profiles').select('user_id,student_code,class_id,guardian_name,guardian_phone,guardian_consent_at,created_at,profiles(full_name,email,phone,is_active),academic_classes(name)').order('created_at', { ascending: false }).limit(1000))).map((r) => ({ ...r, id: r.user_id })) as Row[] });
  const a = useAction(['students']);
  const [search, setSearch] = useState(''); const [cls, setCls] = useState('');
  const rows = useMemo(() => (q.data ?? []).filter((r) => (!cls || r.class_id === cls) && (!search || `${r.profiles?.full_name} ${r.profiles?.email} ${r.student_code} ${r.profiles?.phone ?? ''}`.toLowerCase().includes(search.toLowerCase()))), [q.data, search, cls]);
  const isAdmin = state?.role === 'admin';
  return (
    <div>
      <PageHeader title="Students" subtitle={`${rows.length} shown`} actions={<Button variant="outline" onClick={() => exportToExcel('students', [{ header: 'Student ID', key: 'code' }, { header: 'Name', key: 'name', width: 28 }, { header: 'Email', key: 'email', width: 30 }, { header: 'Mobile', key: 'phone' }, { header: 'Class', key: 'cls' }, { header: 'Guardian', key: 'g', width: 24 }, { header: 'Guardian mobile', key: 'gp' }, { header: 'Registered', key: 'at' }, { header: 'Status', key: 'st' }],
        rows.map((r) => ({ code: r.student_code, name: r.profiles?.full_name, email: r.profiles?.email, phone: r.profiles?.phone, cls: r.academic_classes?.name, g: r.guardian_name, gp: r.guardian_phone, at: formatIST(r.created_at, { dateStyle: 'medium' }), st: r.profiles?.is_active ? 'Active' : 'Deactivated' })))}>Export Excel</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input aria-label="Search students" className="max-w-xs" placeholder="Search name, email, ID, mobile" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Filter by class" className="min-h-[44px] rounded-xl border border-line bg-white px-3" value={cls} onChange={(e) => setCls(e.target.value)}><option value="">All classes</option>{classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      <div className="mb-3"><Notice msg={a.msg} /></div>
      <DataTable rows={rows} empty={q.isLoading ? 'Loading…' : q.isError ? 'Could not load students' : 'No students found'} columns={[
        { header: 'Name', primary: true, cell: (r) => <>{r.profiles?.full_name} <span className="text-sm font-normal text-muted">{r.student_code}</span></> },
        { header: 'Contact', cell: (r) => <span className="break-all">{r.profiles?.email}<br />{r.profiles?.phone}</span> },
        { header: 'Class', cell: (r) => r.academic_classes?.name ?? '–' },
        { header: 'Guardian', cell: (r) => <>{r.guardian_name ?? '–'}<br />{r.guardian_phone}</> },
        { header: 'Consent', cell: (r) => r.guardian_consent_at ? <Badge tone="green">given</Badge> : <Badge tone="amber">missing</Badge> },
        { header: 'Status', cell: (r) => r.profiles?.is_active ? <Badge tone="green">active</Badge> : <Badge tone="red">deactivated</Badge> },
        { header: 'Action', cell: (r) => isAdmin ? <Button variant="outline" disabled={a.busy} onClick={() => window.confirm(`${r.profiles?.is_active ? 'Deactivate' : 'Activate'} ${r.profiles?.full_name}?`) && a.run(() => supabase.rpc('set_user_active', { p_user: r.user_id, p_active: !r.profiles?.is_active }), 'Account updated.')}>{r.profiles?.is_active ? 'Deactivate' : 'Activate'}</Button> : null },
      ]} />
    </div>
  );
}
