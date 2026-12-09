import { Outlet } from 'react-router-dom';
import { env } from '@/lib/env';
import { ErrorState } from '@/components/common/States';
import { DemoBanner } from '@/components/common/DemoBanner';

export default function AuthLayout() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-navy to-navy-2"><DemoBanner /><div className="grid min-h-[calc(100vh-40px)] place-items-center p-4">
      <div className="w-full max-w-md space-y-4">
        <a href={`${import.meta.env.BASE_URL}../index.html`} aria-label="Back to the Akshaya Education website"><img src={`${import.meta.env.BASE_URL}logo.png`} alt="Akshaya Educational Foundation" className="mx-auto h-14 rounded-xl bg-white p-2" /></a>
        {!env.configured && <ErrorState message="The portal is not connected to its backend yet: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see portal/.env.example)." />}
        <div className="rounded-2xl bg-white p-6 shadow-card"><Outlet /></div>
        <p className="text-center text-sm text-white/70"><a className="underline" href={`${import.meta.env.BASE_URL}../index.html`}>← Back to website</a></p>
      </div>
    </div></div>
  );
}
