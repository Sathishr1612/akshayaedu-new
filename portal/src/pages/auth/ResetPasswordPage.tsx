import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/Field';
import { ErrorState } from '@/components/common/States';
import { validatePassword } from '@/utils/password';

// Reached from the emailed recovery link; supabase-js turns the link into a temporary session.
export default function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setReady(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY' || ev === 'SIGNED_IN') setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validatePassword(pw);
    if (problem) return setError(problem);
    const { error: err } = await supabase.auth.updateUser({ password: pw });
    if (err) return setError('Could not update the password. The link may have expired; request a new one.');
    await supabase.auth.signOut();
    navigate('/login', { replace: true });
  };

  if (!ready) return <div className="space-y-3"><ErrorState message="This reset link is invalid or has expired." /><Link className="underline" to="/forgot-password">Request a new link</Link></div>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="font-head text-2xl font-extrabold">Choose a new password</h1>
      {error && <ErrorState message={error} />}
      <Field id="pw" label="New password"><Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
      <Button type="submit" variant="navy" className="w-full">Update password</Button>
    </form>
  );
}
