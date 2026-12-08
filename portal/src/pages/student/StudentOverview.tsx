import { useAuth } from '@/features/auth/AuthProvider';
import { useCount } from '@/features/auth/useCount';
import { Card } from '@/components/ui/card';

export default function StudentOverview() {
  const { state } = useAuth();
  const active = useCount('enrollments', ['status', 'active']);
  if (!state) return null;
  return (
    <div className="space-y-5">
      <h1 className="font-head text-2xl font-extrabold sm:text-3xl">Hello, {state.profile.full_name.split(' ')[0]}!</h1>
      <Card><p className="text-sm text-muted">Active courses</p><p className="font-head text-4xl font-extrabold">{active.isLoading ? '…' : active.data ?? '–'}</p>
        {active.data === 0 && <p className="mt-2 text-sm text-muted">You are not enrolled in a course yet. Browse courses on the website and enrol to unlock study materials, classes and tests.</p>}</Card>
      <p className="text-sm text-muted">Course browsing, materials, classes and tests are added in the next phases.</p>
    </div>
  );
}
