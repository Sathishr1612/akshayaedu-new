import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { friendlyError } from '@/lib/errors';
import type { Msg } from '@/components/common/Notice';

/** Runs a write, shows a success/error message, then refreshes the listed query keys. */
export function useAction(invalidate: string[]) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true); setMsg(null);
    try {
      const { error } = await fn();
      if (error) throw new Error(error.message);
      setMsg({ ok: true, text: ok });
      await Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      return true;
    } catch (e) { setMsg({ ok: false, text: friendlyError(e) }); return false; }
    finally { setBusy(false); }
  };
  return { run, busy, msg, setMsg };
}
