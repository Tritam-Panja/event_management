export const STORED_ROLES = ['CUSTOMER', 'STAFF', 'ADMIN'] as const;
export type StoredRole = (typeof STORED_ROLES)[number];

/**
 * GUEST is only the logged-out state, never a stored role in the database.
 */
export type Role = StoredRole | 'GUEST';

export const PERMISSIONS = {
  // Public / customer permissions
  CATALOGUE_READ: 'catalogue:read',
  AVAILABILITY_READ: 'availability:read',
  CONTENT_READ: 'content:read',
  BOOKING_CREATE: 'booking:create',
  BOOKING_READ_OWN: 'booking:read:own',
  COUPON_VALIDATE: 'coupon:validate',

  // Admin & Staff permissions
  BOOKINGS_READ: 'bookings.read',
  BOOKINGS_UPDATE_STATUS: 'bookings.update_status',
  BOOKINGS_MANUAL_PAYMENT: 'bookings.manual_payment',
  CATALOGUE_EDIT_TEXT: 'catalogue.edit_text',
  CATALOGUE_EDIT_PRICE: 'catalogue.edit_price',
  SLOTS_MANAGE: 'slots.manage',
  COUPONS_MANAGE: 'coupons.manage',
  REFUNDS_CREATE: 'refunds.create',
  REVIEWS_MODERATE: 'reviews.moderate',
  LEADS_MANAGE: 'leads.manage',
  SERVICE_AREAS_MANAGE: 'service_areas.manage',
  SETTINGS_MANAGE: 'settings.manage',
  STAFF_MANAGE: 'staff.manage',
  AUDIT_READ: 'audit.read',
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
    PERMISSIONS.BOOKINGS_READ,
    PERMISSIONS.BOOKINGS_UPDATE_STATUS,
    PERMISSIONS.BOOKINGS_MANUAL_PAYMENT,
    PERMISSIONS.CATALOGUE_EDIT_TEXT,
    PERMISSIONS.SLOTS_MANAGE,
    PERMISSIONS.REVIEWS_MODERATE,
    PERMISSIONS.LEADS_MANAGE,
  ],
  ADMIN: Object.values(PERMISSIONS),
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
