import { cn } from '@/lib/utils';
const tone: Record<string, string> = {
  green: 'bg-green-100 text-green-800', amber: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-800',
  blue: 'bg-blue-100 text-blue-800', grey: 'bg-slate-100 text-slate-700',
};
export const statusTone = (s: string) =>
  ({ published: 'green', active: 'green', captured: 'green', present: 'green', draft: 'grey', pending: 'amber', new: 'blue', created: 'amber',
     contacted: 'amber', interested: 'blue', enrolled: 'green', closed: 'grey', unpublished: 'amber', archived: 'grey', revoked: 'red',
     failed: 'red', cancelled: 'red', expired: 'grey', absent: 'red', late: 'amber' } as Record<string, string>)[s] ?? 'grey';
export const Badge = ({ children, tone: t = 'grey' }: { children: React.ReactNode; tone?: string }) =>
  <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-xs font-bold capitalize', tone[t] ?? tone.grey)}>{children}</span>;
