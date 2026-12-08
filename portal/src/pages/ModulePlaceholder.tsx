import { useLocation } from 'react-router-dom';
import { managementNav, studentNav } from '@/features/auth/navigation';
import { EmptyState } from '@/components/common/States';

/** Honest stand-in for modules scheduled in later phases (no fake data). */
export default function ModulePlaceholder() {
  const { pathname } = useLocation();
  const item = [...managementNav, ...studentNav].find((i) => i.to === pathname);
  return (
    <div className="space-y-4">
      <h1 className="font-head text-2xl font-extrabold">{item?.label ?? 'Page'}</h1>
      <EmptyState title="Not built yet" hint={item?.phase ? `This module is scheduled for Phase ${item.phase} of the implementation plan.` : undefined} />
    </div>
  );
}
