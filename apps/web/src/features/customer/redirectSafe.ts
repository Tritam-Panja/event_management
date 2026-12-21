/**
 * Accepts only safe internal paths starting with a single '/'.
 * Rejects '//' protocol-relative URLs, backslashes, and absolute URLs.
 */
export function getSafeRedirectPath(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return '/';
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return '/';
  return trimmed;
}
