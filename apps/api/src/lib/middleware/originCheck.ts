import type { NextFunction, Request, Response } from 'express';
import type { Env } from '../env.js';
import { SESSION_COOKIE_NAME } from '../cookies.js';
import { ForbiddenError } from '../errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const WEBHOOK_PREFIX = '/api/payments/webhook/';

function extractOrigin(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).origin;
  } catch {
    return null;
  }
}

export function createOriginCheckMiddleware(env: Env) {
  const allowedOrigins = new Set<string>([
    new URL(env.APP_URL).origin,
    ...env.CORS_ORIGINS.map((origin) => new URL(origin).origin),
  ]);

  return function originCheck(req: Request, _res: Response, next: NextFunction): void {
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    if (req.path.startsWith(WEBHOOK_PREFIX)) {
      next();
      return;
    }

    const originHeader = req.header('origin');
    const refererHeader = req.header('referer');

    if (!originHeader && !refererHeader) {
      const hasSessionCookie = Boolean(req.cookies?.[SESSION_COOKIE_NAME]);
      if (hasSessionCookie) {
        next(new ForbiddenError('Missing Origin or Referer header'));
        return;
      }
      next();
      return;
    }

    const requestOrigin = originHeader
      ? extractOrigin(originHeader)
      : refererHeader
        ? extractOrigin(refererHeader)
        : null;

    if (!requestOrigin || !allowedOrigins.has(requestOrigin)) {
      next(new ForbiddenError('Origin not allowed'));
      return;
    }

    next();
  };
}
