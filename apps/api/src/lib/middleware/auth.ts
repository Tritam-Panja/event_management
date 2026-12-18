import type { NextFunction, Request, Response } from 'express';
import { hasPermission, type AuthUser, type Permission, type StoredRole } from '@celebration/shared';
import { getEnv } from '../env.js';
import { getCookieOptions, SESSION_COOKIE_NAME } from '../cookies.js';
import { ForbiddenError, UnauthenticatedError } from '../errors.js';
import { getSessionUser } from '../../modules/auth/service.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export async function attachUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (!token) {
      next();
      return;
    }

    const result = await getSessionUser(token);
    if (!result) {
      next();
      return;
    }

    req.user = result.user;

    if (result.refreshed) {
      const env = getEnv();
      res.cookie(SESSION_COOKIE_NAME, token, {
        ...getCookieOptions(env),
        maxAge: result.ttlMs,
      });
    }

    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new UnauthenticatedError());
    return;
  }
  next();
}

export function requireRole(...roles: StoredRole[]) {
  return function roleGuard(req: Request, _res: Response, next: NextFunction): void {
    if (!req.user) {
      next(new UnauthenticatedError());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError('Insufficient role permissions'));
      return;
    }
    next();
  };
}

export function requirePermission(permission: Permission) {
  return function permissionGuard(req: Request, _res: Response, next: NextFunction): void {
    if (!req.user) {
      next(new UnauthenticatedError());
      return;
    }
    if (!hasPermission(req.user.role, permission)) {
      next(new ForbiddenError(`Missing permission: ${permission}`));
      return;
    }
    next();
  };
}
