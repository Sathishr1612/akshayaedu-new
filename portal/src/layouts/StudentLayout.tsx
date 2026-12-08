import { AppShell } from '@/components/common/AppShell';
import { studentNav } from '@/features/auth/navigation';

export default function StudentLayout() {
  return <AppShell items={studentNav} portalName="Student Portal" basePath="/student" />;
}
