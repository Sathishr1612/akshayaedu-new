export type AppRole = 'admin' | 'teacher' | 'staff' | 'student';

/** Mirrors the permission codes seeded in supabase/migrations (…_public_views_storage_seed.sql). */
export type PermissionCode =
  | 'students.read' | 'students.write' | 'enquiries.manage' | 'enrollments.manage' | 'payments.read'
  | 'payments.record' | 'attendance.mark' | 'schedules.read' | 'schedules.write' | 'reports.view';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  is_active: boolean;
}

export interface AuthState {
  profile: Profile;
  role: AppRole;
  permissions: PermissionCode[];
}
