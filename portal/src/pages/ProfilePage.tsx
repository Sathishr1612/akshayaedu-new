import { useState } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/forms/Field';
import { ErrorState } from '@/components/common/States';
import { validatePassword } from '@/utils/password';

export default function ProfilePage() {
  const { state, refresh } = useAuth();
  const [name, setName] = useState(state?.profile.full_name ?? '');
  const [phone, setPhone] = useState(state?.profile.phone ?? '');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!state) return null;

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('profiles').update({ full_name: name.trim(), phone: phone.trim() || null }).eq('id', state.profile.id);
    if (error) return setMsg({ ok: false, text: 'Could not save. Check the name and phone number.' });
    await refresh(); setMsg({ ok: true, text: 'Profile saved.' });
  };
  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validatePassword(pw);
    if (problem) return setMsg({ ok: false, text: problem });
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return setMsg({ ok: false, text: 'Could not change the password. Sign in again and retry.' });
    setPw(''); setMsg({ ok: true, text: 'Password changed.' });
  };

  return (
    <div className="max-w-xl space-y-5">
      <h1 className="font-head text-2xl font-extrabold">My profile</h1>
      {msg && (msg.ok ? <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{msg.text}</p> : <ErrorState message={msg.text} />)}
      <Card><form onSubmit={saveProfile} className="space-y-4">
        <Field id="email" label="Email (sign-in)"><Input id="email" value={state.profile.email} readOnly disabled /></Field>
        <Field id="name" label="Full name"><Input id="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} /></Field>
        <Field id="phone" label="Mobile"><Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <Button type="submit" variant="navy">Save profile</Button></form></Card>
      <Card><form onSubmit={changePassword} className="space-y-4">
        <Field id="pw" label="New password"><Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Button type="submit" variant="navy">Change password</Button></form></Card>
    </div>
  );
}
