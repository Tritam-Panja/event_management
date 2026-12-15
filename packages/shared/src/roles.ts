export const STORED_ROLES = ['CUSTOMER', 'STAFF', 'ADMIN'] as const;
export type StoredRole = (typeof STORED_ROLES)[number];

/**
 * GUEST is only the logged-out state, never a stored role in the database.
 */
export type Role = StoredRole | 'GUEST';

export const PERMISSIONS = {
  CATALOGUE_READ: 'catalogue:read',
  CATALOGUE_WRITE: 'catalogue:write',
  AVAILABILITY_READ: 'availability:read',
  AVAILABILITY_WRITE: 'availability:write',
  BOOKING_CREATE: 'booking:create',
  BOOKING_READ_OWN: 'booking:read:own',
  BOOKING_READ_ALL: 'booking:read:all',
  BOOKING_MANAGE: 'booking:manage',
  COUPON_VALIDATE: 'coupon:validate',
  COUPON_WRITE: 'coupon:write',
  CONTENT_READ: 'content:read',
  CONTENT_WRITE: 'content:write',
  AUDIT_READ: 'audit:read',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  GUEST: [PERMISSIONS.CATALOGUE_READ, PERMISSIONS.AVAILABILITY_READ, PERMISSIONS.CONTENT_READ],
  CUSTOMER: [
    PERMISSIONS.CATALOGUE_READ,
    PERMISSIONS.AVAILABILITY_READ,
    PERMISSIONS.CONTENT_READ,
    PERMISSIONS.BOOKING_CREATE,
    PERMISSIONS.BOOKING_READ_OWN,
    PERMISSIONS.COUPON_VALIDATE,
  ],
  STAFF: [
    PERMISSIONS.CATALOGUE_READ,
    PERMISSIONS.AVAILABILITY_READ,
    PERMISSIONS.CONTENT_READ,
    PERMISSIONS.BOOKING_READ_ALL,
    PERMISSIONS.BOOKING_MANAGE,
  ],
  ADMIN: Object.values(PERMISSIONS),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
