import { z } from 'zod';

export function stripControlChars(val: string): string {
  // eslint-disable-next-line no-control-regex
  return val.replace(/[\x00-\x1F\x7F]/g, '');
}

/**
 * Normalises an Indian mobile number by stripping whitespace/punctuation,
 * +91 / 91 country prefix, and leading zeroes.
 */
export function normalizeIndianPhone(raw: string): string {
  let cleaned = stripControlChars(raw).replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+91')) {
    cleaned = cleaned.slice(3);
  } else if (cleaned.startsWith('91') && cleaned.length === 12) {
    cleaned = cleaned.slice(2);
  }
  if (cleaned.startsWith('0')) {
    cleaned = cleaned.replace(/^0+/, '');
  }
  return cleaned;
}

export const indianPhoneSchema = z
  .string()
  .transform(normalizeIndianPhone)
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'));

export function maskPhone(phone: string): string {
  const digits = normalizeIndianPhone(phone);
  if (digits.length < 4) return '******';
  return `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}
