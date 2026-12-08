import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard, Users, GraduationCap, BookOpen, Library, Layers, ClipboardList, FolderOpen, CalendarDays,
  CheckSquare, FileQuestion, CreditCard, Inbox, BarChart3, Megaphone, Settings, UserCircle, Upload, Target,
  Clock, Bell, Trophy, LineChart, Database,
} from 'lucide-react';
import type { AppRole, PermissionCode } from '@/types/auth';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Who sees the item. Staff additionally need `perm` (admin always passes). */
  roles: AppRole[];
  perm?: PermissionCode;
  /** Phase in which the page is implemented (shown on placeholder pages). */
  phase?: number;
}

// NOTE: hiding a link is only a convenience. Every query is authorised by Row Level Security.
export const managementNav: NavItem[] = [
  { label: 'Overview', to: '/management', icon: LayoutDashboard, roles: ['admin', 'teacher', 'staff'] },
  { label: 'Students', to: '/management/students', icon: Users, roles: ['admin', 'staff'], perm: 'students.read' },
  { label: 'Faculty', to: '/management/faculty', icon: GraduationCap, roles: ['admin'] },
  { label: 'Courses', to: '/management/courses', icon: BookOpen, roles: ['admin'] },
  { label: 'My Courses', to: '/management/my-courses', icon: BookOpen, roles: ['teacher'] },
  { label: 'Subjects', to: '/management/subjects', icon: Library, roles: ['admin'] },
  { label: 'Batches', to: '/management/batches', icon: Layers, roles: ['admin'] },
  { label: 'Enrollments', to: '/management/enrollments', icon: ClipboardList, roles: ['admin', 'staff'], perm: 'enrollments.manage' },
  { label: 'My Students', to: '/management/my-students', icon: Users, roles: ['teacher'], phase: 5 },
  { label: 'Study Materials', to: '/management/materials', icon: FolderOpen, roles: ['admin'] },
  { label: 'Upload Materials', to: '/management/materials', icon: Upload, roles: ['teacher'] },
  { label: 'Class Schedule', to: '/management/schedule', icon: CalendarDays, roles: ['admin', 'teacher', 'staff'], perm: 'schedules.read' },
  { label: 'Attendance', to: '/management/attendance', icon: CheckSquare, roles: ['admin', 'teacher', 'staff'], perm: 'attendance.mark' },
  { label: 'Question Bank', to: '/management/question-bank', icon: Database, roles: ['admin', 'teacher'], phase: 8 },
  { label: 'Tests and Results', to: '/management/tests', icon: FileQuestion, roles: ['admin', 'teacher'], phase: 8 },
  { label: 'Student Performance', to: '/management/performance', icon: Target, roles: ['admin', 'teacher'], phase: 8 },
  { label: 'Payments', to: '/management/payments', icon: CreditCard, roles: ['admin', 'staff'], perm: 'payments.read' },
  { label: 'Admission Enquiries', to: '/management/enquiries', icon: Inbox, roles: ['admin', 'staff'], perm: 'enquiries.manage' },
  { label: 'Reports', to: '/management/reports', icon: BarChart3, roles: ['admin', 'staff'], perm: 'reports.view', phase: 8 },
  { label: 'Announcements', to: '/management/announcements', icon: Megaphone, roles: ['admin', 'teacher'], phase: 8 },
  { label: 'Settings', to: '/management/settings', icon: Settings, roles: ['admin'], phase: 4 },
  { label: 'My Profile', to: '/management/profile', icon: UserCircle, roles: ['teacher', 'staff'] },
];

export const studentNav: NavItem[] = [
  { label: 'Overview', to: '/student', icon: LayoutDashboard, roles: ['student'] },
  { label: 'Browse Courses', to: '/student/browse', icon: Library, roles: ['student'] },
  { label: 'My Courses', to: '/student/courses', icon: BookOpen, roles: ['student'] },
  { label: 'Study Materials', to: '/student/materials', icon: FolderOpen, roles: ['student'], phase: 6 },
  { label: 'Online Classes', to: '/student/classes', icon: Clock, roles: ['student'] },
  { label: 'Timetable', to: '/student/timetable', icon: CalendarDays, roles: ['student'] },
  { label: 'Attendance', to: '/student/attendance', icon: CheckSquare, roles: ['student'] },
  { label: 'Tests and Results', to: '/student/tests', icon: Trophy, roles: ['student'] },
  { label: 'My Performance', to: '/student/performance', icon: LineChart, roles: ['student'] },
  { label: 'Payment History', to: '/student/payments', icon: CreditCard, roles: ['student'] },
  { label: 'Announcements', to: '/student/announcements', icon: Bell, roles: ['student'], phase: 8 },
  { label: 'My Profile', to: '/student/profile', icon: UserCircle, roles: ['student'] },
];

export const visibleNav = (items: NavItem[], role: AppRole, permissions: PermissionCode[]): NavItem[] =>
  items.filter((i) => i.roles.includes(role) && (role !== 'staff' || !i.perm || permissions.includes(i.perm)));

export const homeFor = (role: AppRole) => (role === 'student' ? '/student' : '/management');
