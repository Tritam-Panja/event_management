export const PUBLIC_STATIC_PATHS = [
  '/',
  '/about',
  '/contact',
  '/help',
  '/offers',
  '/terms',
  '/privacy',
  '/refund-policy',
  '/experiences',
] as const;

export const PUBLIC_NOINDEX_EXACT_PATHS = ['/search', '/login', '/checkout'] as const;

export const PUBLIC_CMS_SLUGS = ['about', 'terms', 'privacy', 'refund-policy'] as const;
export type PublicCmsSlug = (typeof PUBLIC_CMS_SLUGS)[number];

const BOOKING_PAY_PATH_RE = /^\/bookings\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/pay$/i;

export function isNoindexPath(pathname: string): boolean {
  if (
    (PUBLIC_NOINDEX_EXACT_PATHS as readonly string[]).includes(pathname) ||
    BOOKING_PAY_PATH_RE.test(pathname) ||
    pathname.startsWith('/account/') ||
    pathname === '/account' ||
    pathname.startsWith('/admin/') ||
    pathname === '/admin'
  ) {
    return true;
  }
  return false;
}
