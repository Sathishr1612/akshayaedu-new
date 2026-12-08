import { AppShell } from '@/components/common/AppShell';
import { managementNav } from '@/features/auth/navigation';

export default function ManagementLayout() {
  return <AppShell items={managementNav} portalName="Management Portal" basePath="/management" />;
}
