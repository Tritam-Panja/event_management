import type { NextFunction, Request, Response } from 'express';
import type { ApiSuccess, AuthUser } from '@celebration/shared';
import { getEnv } from '../../lib/env.js';
import { getCookieOptions, SESSION_COOKIE_NAME } from '../../lib/cookies.js';
import { adminLoginSchema } from './schemas.js';
import { getAuthenticatedUser, loginAdminOrStaff, logoutSession } from './service.js';

export async function loginAdminHandler(
  req: Request,
  res: Response<ApiSuccess<{ user: AuthUser }>>,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = adminLoginSchema.parse(req.body);
    const previousToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const ip = req.ip || 'unknown';
    const userAgent = req.header('user-agent');

    const result = await loginAdminOrStaff(parsed, {
      ip,
      ...(userAgent ? { userAgent } : {}),
      ...(previousToken ? { previousToken } : {}),
    });

    const env = getEnv();
    res.cookie(SESSION_COOKIE_NAME, result.token, {
      ...getCookieOptions(env),
      maxAge: result.ttlMs,
    });

    res.status(200).json({
      ok: true,
      data: { user: result.user },
    });
  } catch (error) {
    next(error);
  }
}

export async function logoutHandler(
  req: Request,
  res: Response<ApiSuccess<{ loggedOut: true }>>,
  next: NextFunction,
): Promise<void> {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    await logoutSession(token, req.user?.id ?? null);

    const env = getEnv();
    res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions(env));

    res.status(200).json({
      ok: true,
      data: { loggedOut: true },
    });
  } catch (error) {
    next(error);
  }
}

export function meHandler(
  req: Request,
  res: Response<ApiSuccess<{ user: AuthUser }>>,
  next: NextFunction,
): void {
  try {
    const user = getAuthenticatedUser(req.user);
    res.status(200).json({
      ok: true,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}
