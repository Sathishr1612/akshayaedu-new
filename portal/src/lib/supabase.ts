import { createClient } from '@supabase/supabase-js';
import { env } from './env';

// Only the public anon key is ever used in the browser. Authorisation is enforced by
// Row Level Security in PostgreSQL, never by this client.
export const supabase = createClient(env.supabaseUrl || 'http://localhost:54321', env.supabaseAnonKey || 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
