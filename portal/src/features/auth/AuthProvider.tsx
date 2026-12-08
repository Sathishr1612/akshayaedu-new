import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';
import type { AppRole, AuthState, PermissionCode, Profile } from '@/types/auth';

interface AuthContextValue {
  loading: boolean;
  session: Session | null;
  state: AuthState | null;
  /** Set when the account exists but may not use the portal (deactivated / no role). */
  blockedReason: string | null;
  signIn: (email: string, password: string) => Promise<AuthState>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Loads role + permissions with the user's own JWT. RLS guarantees they can only read their own rows. */
async function loadState(userId: string): Promise<{ state: AuthState | null; blocked: string | null }> {
  const [{ data: profile, error: pErr }, { data: roleRow, error: rErr }, { data: perms }] = await Promise.all([
    supabase.from('profiles').select('id,email,full_name,phone,is_active').eq('id', userId).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', userId).maybeSingle(),
    supabase.from('user_permissions').select('permission_code').eq('user_id', userId),
  ]);
  if (pErr || rErr) throw new Error('Could not load your account. Please try again.');
  if (!profile || !roleRow) return { state: null, blocked: 'Your account is not set up yet. Please contact the institute.' };
  if (!(profile as Profile).is_active) return { state: null, blocked: 'Your account has been deactivated. Please contact the institute.' };
  return {
    state: {
      profile: profile as Profile,
      role: roleRow.role as AppRole,
      permissions: (perms ?? []).map((p) => p.permission_code as PermissionCode),
    },
    blocked: null,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(env.configured);
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<AuthState | null>(null);
  const [blockedReason, setBlocked] = useState<string | null>(null);

  const hydrate = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) { setState(null); setBlocked(null); return null; }
    const r = await loadState(s.user.id);
    setState(r.state); setBlocked(r.blocked);
    return r.state;
  }, []);

  useEffect(() => {
    if (!env.configured) return;
    let live = true;
    supabase.auth.getSession()
      .then(({ data }) => hydrate(data.session))
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      // Defer to avoid calling Supabase inside its own auth callback (documented deadlock risk).
      if (event === 'SIGNED_OUT') { setState(null); setSession(null); return; }
      setTimeout(() => { hydrate(s).catch(() => undefined); }, 0);
    });
    return () => { live = false; sub.subscription.unsubscribe(); };
  }, [hydrate]);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); setState(null); setSession(null); }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Incorrect email or password.' : error.message);
    const next = await hydrate(data.session);
    if (!next) {
      const reason = (await loadState(data.session.user.id)).blocked ?? 'You cannot sign in with this account.';
      await supabase.auth.signOut();
      throw new Error(reason);
    }
    return next;
  }, [hydrate]);

  const refresh = useCallback(async () => { await hydrate(session); }, [hydrate, session]);

  const value = useMemo(() => ({ loading, session, state, blockedReason, signIn, signOut, refresh }), [loading, session, state, blockedReason, signIn, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
