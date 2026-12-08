import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';

export const FullPageSpinner = () => (
  <div role="status" aria-live="polite" className="grid min-h-screen place-items-center text-navy">
    <Loader2 className="h-8 w-8 animate-spin" aria-hidden /><span className="sr-only">Loading</span>
  </div>
);

export const ErrorState = ({ message, action }: { message: string; action?: ReactNode }) => (
  <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><div className="space-y-2"><p>{message}</p>{action}</div>
  </div>
);

export const EmptyState = ({ title, hint }: { title: string; hint?: string }) => (
  <div className="grid place-items-center rounded-2xl border border-dashed border-line bg-white p-10 text-center">
    <Inbox className="mb-2 h-8 w-8 text-muted" aria-hidden /><p className="font-head font-semibold text-navy">{title}</p>
    {hint && <p className="mt-1 max-w-sm text-sm text-muted">{hint}</p>}
  </div>
);
