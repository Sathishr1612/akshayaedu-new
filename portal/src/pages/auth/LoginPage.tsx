import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { homeFor } from '@/features/auth/navigation';
import { env, isDemo, isPreview } from '@/lib/env';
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
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  if (state) return <Navigate to={homeFor(state.role)} replace />;

  const onSubmit = async (v: Form) => {
    setError(null);
    try {
      const s = await signIn(v.email, v.password);
      // full navigation handled by the redirect above on next render; honour the originally requested page
      const from = location.state?.from;
      if (!isPreview && from && ((s.role === 'student') === from.startsWith('/student'))) window.history.replaceState(null, '', `/portal${from}`);
    } catch (e) { setError((e as Error).message); }
  };

  return (
    <div>
      <h1 className="font-head text-2xl font-extrabold">{management ? 'Management login' : 'Student login'}</h1>
      <p className="mt-1 text-sm text-muted">{management ? 'For administrators and teachers.' : 'Access your courses, materials and tests.'}</p>
      {isDemo && (
        <div className="mt-4 rounded-xl border border-gold bg-gold-soft p-3"><p className="mb-2 text-sm font-bold">Demo access (sample data only)</p>
          <div className="grid gap-2">{[['admin', 'Admin Login', 'Full management'], ['teacher', 'Teacher Login', 'Assigned courses'], ['student', 'Student Login', 'Learning portal']].map(([role, label, hint]) => {
            const a = ((supabase as any).__demoAccounts as { email: string; password: string; role: string }[]).find((x) => x.role === role)!;
            return (<button key={role} type="button" disabled={isSubmitting} className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl bg-white px-4 py-2 text-left shadow-sm hover:bg-cream focus-visible:outline-navy" onClick={() => onSubmit({ email: a.email, password: a.password })}>
              <span className="font-head text-sm font-bold text-navy">{label}</span><span className="text-xs text-muted">{hint}</span></button>);
          })}</div>
          <p className="mt-2 text-xs">One click signs you in with the demo account. Or sign in below with your own credentials.</p></div>)}
      <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
        {(error || blockedReason) && <ErrorState message={error ?? blockedReason!} />}
        <Field id="email" label="Email" error={errors.email?.message}><Input id="email" type="email" autoComplete="username" inputMode="email" {...register('email')} aria-describedby="email-err" /></Field>
        <Field id="password" label="Password" error={errors.password?.message}><Input id="password" type="password" autoComplete="current-password" {...register('password')} aria-describedby="password-err" /></Field>
        <Button type="submit" variant="navy" className="w-full" disabled={isSubmitting || !env.configured}>{isSubmitting ? 'Signing in…' : 'Sign in'}</Button>
      </form>
      <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
        <Link className="font-semibold text-navy underline" to="/forgot-password">Forgot password?</Link>
        {!management && <Link className="font-semibold text-navy underline" to="/register">New student? Register</Link>}
        <Link className="text-muted underline" to={management ? '/login' : '/login?as=management'}>{management ? 'Student login' : 'Management login'}</Link>
      </div>
    </div>
  );
}
