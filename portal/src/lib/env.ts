const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** True ONLY on the local dev server started with `npm run demo`. Vite replaces DEV/MODE at build time,
 *  so in a production bundle this is the constant `false` and all demo-only branches are removed. */
export const isPreview: boolean = import.meta.env.MODE === 'preview';   // public, clearly-labelled demo build (scripts/build-demo-preview.mjs only)
export const isDemo: boolean = (import.meta.env.DEV && import.meta.env.MODE === 'demo') || isPreview;

export const env = {
  supabaseUrl: url ?? '',
  supabaseAnonKey: anonKey ?? '',
  razorpayKeyId: (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined) ?? '',
  appUrl: (import.meta.env.VITE_APP_URL as string | undefined) ?? (typeof window !== 'undefined' ? window.location.origin : ''),
  whatsappNumber: (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) ?? '',
  /** false until .env is filled in; the UI then explains what is missing instead of failing silently. */
  configured: isDemo || Boolean(url && anonKey),
};
