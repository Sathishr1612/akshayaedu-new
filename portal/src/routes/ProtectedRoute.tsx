import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { homeFor } from '@/features/auth/navigation';
import type { AppRole } from '@/types/auth';
import { FullPageSpinner } from '@/components/common/States';

/** Client-side gate for UX only. The database (RLS) is the real authority. */
export function ProtectedRoute({ roles }: { roles: AppRole[] }) {
  const { loading, state } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!state) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!roles.includes(state.role)) return <Navigate to={homeFor(state.role)} replace />;
  return <Outlet />;
}

export function RedirectHome() {
  const { loading, state } = useAuth();
  if (loading) return <FullPageSpinner />;
  return <Navigate to={state ? homeFor(state.role) : '/login'} replace />;
}
