import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/Field';
import { ErrorState } from '@/components/common/States';

const phone = z.string().trim().regex(/^[0-9+() -]{7,20}$/, 'Enter a valid phone number');
const schema = z.object({
  full_name: z.string().trim().min(2, 'Enter the student name').max(120),
  email: z.string().trim().email('Enter a valid email'),
  phone,
  grade: z.coerce.number().int().min(6).max(12),
  guardian_name: z.string().trim().min(2, 'Enter the parent/guardian name').max(120),
  guardian_phone: phone,
  password: z.string().min(10, 'Use at least 10 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/[0-9]/, 'Include a number'),
  consent: z.literal(true, { errorMap: () => ({ message: 'Parent/guardian consent is required' }) }),
});
type Form = z.infer<typeof schema>;

export default function RegisterPage() {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  const onSubmit = async (v: Form) => {
    setError(null);
    // The role is NOT sent: every public signup is a student, enforced by a database trigger.
    const { error: err } = await supabase.auth.signUp({
      email: v.email, password: v.password,
      options: {
        emailRedirectTo: `${env.appUrl}/portal/login`,
        data: { signup_source: 'web', full_name: v.full_name, phone: v.phone, grade: String(v.grade), guardian_name: v.guardian_name, guardian_phone: v.guardian_phone, guardian_consent: 'true' },
      },
    });
    if (err) setError(/already registered/i.test(err.message) ? 'This email is already registered. Try signing in.' : 'We could not create your account. Please check the details and try again.');
    else setDone(v.email);
  };

  if (done) return (
    <div className="space-y-3"><h1 className="font-head text-2xl font-extrabold">Check your email</h1>
      <p className="text-sm text-muted">We sent a verification link to <b>{done}</b>. Open it to activate your account, then sign in.</p>
      <Button asChild variant="navy" className="w-full"><Link to="/login">Go to sign in</Link></Button></div>
  );

  return (
    <div>
      <h1 className="font-head text-2xl font-extrabold">Student registration</h1>
      <p className="mt-1 text-sm text-muted">A parent or guardian must agree before a student account is created.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
        {error && <ErrorState message={error} />}
        <Field id="full_name" label="Student name" error={errors.full_name?.message}><Input id="full_name" autoComplete="name" {...register('full_name')} /></Field>
        <Field id="email" label="Email" error={errors.email?.message}><Input id="email" type="email" autoComplete="email" inputMode="email" {...register('email')} /></Field>
        <Field id="phone" label="Student mobile" error={errors.phone?.message}><Input id="phone" type="tel" autoComplete="tel" {...register('phone')} /></Field>
        <Field id="grade" label="Class" error={errors.grade?.message}>
          <select id="grade" className="min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-base" defaultValue="" {...register('grade')}>
            <option value="" disabled>Select class</option>{[6, 7, 8, 9, 10, 11, 12].map((g) => <option key={g} value={g}>Class {g}</option>)}
          </select>
        </Field>
        <Field id="guardian_name" label="Parent / guardian name" error={errors.guardian_name?.message}><Input id="guardian_name" {...register('guardian_name')} /></Field>
        <Field id="guardian_phone" label="Parent / guardian mobile" error={errors.guardian_phone?.message}><Input id="guardian_phone" type="tel" {...register('guardian_phone')} /></Field>
        <Field id="password" label="Password" error={errors.password?.message}><Input id="password" type="password" autoComplete="new-password" {...register('password')} /></Field>
        <div>
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#12324a]" {...register('consent')} />
            <span>I am the parent/guardian (or have their permission) and agree that Akshaya Educational Foundation may store the student’s name, class and contact details to run classes, tests and fee records. No data is shared publicly.</span></label>
          {errors.consent && <p role="alert" className="mt-1 text-sm text-red-700">{errors.consent.message}</p>}
        </div>
        <Button type="submit" variant="navy" className="w-full" disabled={isSubmitting || !env.configured}>{isSubmitting ? 'Creating account…' : 'Create account'}</Button>
      </form>
      <p className="mt-4 text-sm">Already registered? <Link className="font-semibold text-navy underline" to="/login">Sign in</Link></p>
    </div>
  );
}
