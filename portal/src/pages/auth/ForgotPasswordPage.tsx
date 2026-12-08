import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/Field';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${env.appUrl}/portal/reset-password` }).catch(() => undefined);
    setBusy(false); setSent(true);   // same message whether or not the email exists (no account enumeration)
  };

  return sent ? (
    <div className="space-y-3"><h1 className="font-head text-2xl font-extrabold">Check your email</h1>
      <p className="text-sm text-muted">If an account exists for that address, a password reset link is on its way.</p>
      <Button asChild variant="navy" className="w-full"><Link to="/login">Back to sign in</Link></Button></div>
  ) : (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="font-head text-2xl font-extrabold">Reset your password</h1>
      <Field id="email" label="Email"><Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
      <Button type="submit" variant="navy" className="w-full" disabled={busy || !env.configured}>{busy ? 'Sending…' : 'Send reset link'}</Button>
      <p className="text-sm"><Link className="underline" to="/login">Back to sign in</Link></p>
    </form>
  );
}
