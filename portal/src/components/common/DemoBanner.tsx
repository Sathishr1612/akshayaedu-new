import { isDemo } from '@/lib/env';
import { supabase } from '@/lib/supabase';

/** Shown only on the local demo server (never in production: isDemo is the constant false there). */
export function DemoBanner() {
  if (!isDemo) return null;
  return (
    <div role="note" className="flex min-h-[40px] flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-gold px-3 py-1 text-center text-xs font-bold text-navy-2 sm:text-sm">
      <span>DEMO MODE: fictional sample data · payments are SIMULATED · nothing is saved to a server</span>
      <button className="rounded-lg border border-navy-2 px-2 py-1 hover:bg-gold-soft" onClick={() => { if (window.confirm('Reset all demo data to the starting state?')) (supabase as any).__demoReset(); }}>Reset demo data</button>
    </div>
  );
}
