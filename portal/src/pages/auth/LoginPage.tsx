import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { homeFor } from '@/features/auth/navigation';
import { env, isDemo } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/Field';
import { ErrorState } from '@/components/common/States';

const schema = z.object({ email: z.string().trim().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });
type Form = z.infer<typeof schema>;

export default function LoginPage() {
  const { state, signIn, blockedReason } = useAuth();
  const [params] = useSearchParams();
  const location = useLocation() as { state?: { from?: string } };
  const management = params.get('as') === 'management';
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  if (state) return <Navigate to={homeFor(state.role)} replace />;

  const onSubmit = async (v: Form) => {
    setError(null);
    try {
      const s = await signIn(v.email, v.password);
      // full navigation handled by the redirect above on next render; honour the originally requested page
      const from = location.state?.from;
      if (from && ((s.role === 'student') === from.startsWith('/student'))) window.history.replaceState(null, '', `/portal${from}`);
    } catch (e) { setError((e as Error).message); }
  };

  return (
    <div>
      <h1 className="font-head text-2xl font-extrabold">{management ? 'Management login' : 'Student login'}</h1>
      <p className="mt-1 text-sm text-muted">{management ? 'For admin, faculty and staff.' : 'Access your courses, materials and tests.'}</p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
        {(error || blockedReason) && <ErrorState message={error ?? blockedReason!} />}
        <Field id="email" label="Email" error={errors.email?.message}><Input id="email" type="email" autoComplete="username" inputMode="email" {...register('email')} aria-describedby="email-err" /></Field>
        <Field id="password" label="Password" error={errors.password?.message}><Input id="password" type="password" autoComplete="current-password" {...register('password')} aria-describedby="password-err" /></Field>
        <Button type="submit" variant="navy" className="w-full" disabled={isSubmitting || !env.configured}>{isSubmitting ? 'Signing in…' : 'Sign in'}</Button>
      </form>
      {isDemo && (
        <div className="mt-5 rounded-xl border border-gold bg-gold-soft p-3 text-sm"><p className="mb-2 font-bold">Demo accounts (sample data only)</p>
          <ul className="space-y-1">{((supabase as any).__demoAccounts as { email: string; password: string; role: string }[]).map((a) => (
            <li key={a.email}><button type="button" className="min-h-[44px] w-full rounded-lg bg-white px-3 text-left hover:bg-cream" onClick={() => { setValue('email', a.email); setValue('password', a.password); }}><b className="capitalize">{a.role}</b> · {a.email}</button></li>))}</ul>
          <p className="mt-2 text-xs">Click an account to fill the form, then press Sign in.</p></div>)}
      <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
        <Link className="font-semibold text-navy underline" to="/forgot-password">Forgot password?</Link>
        {!management && <Link className="font-semibold text-navy underline" to="/register">New student? Register</Link>}
        <Link className="text-muted underline" to={management ? '/login' : '/login?as=management'}>{management ? 'Student login' : 'Management login'}</Link>
      </div>
    </div>
  );
}
