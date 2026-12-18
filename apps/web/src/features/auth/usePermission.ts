import { hasPermission, type Permission, type Role } from '@celebration/shared';
import { useAuth } from './AuthProvider';

export function usePermission(permission: Permission): boolean {
  const { user } = useAuth();
  const role: Role = user?.role ?? 'GUEST';
  return hasPermission(role, permission);
}
