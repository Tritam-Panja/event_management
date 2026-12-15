import type { CookieOptions } from 'express';
import type { Env } from './env.js';

export const SESSION_COOKIE_NAME = 'celebration_sid';

export function getCookieOptions(env: Env): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}
