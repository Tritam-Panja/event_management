import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  ROLE_PERMISSIONS,
  type AdminLoginInput,
  type AuthUser,
  type StoredRole,
} from '@celebration/shared';
import { prisma } from '../../lib/db.js';
import { writeAudit } from '../../lib/audit.js';
import { RateLimitError, UnauthenticatedError } from '../../lib/errors.js';

export const LOCKOUT_MAX_ATTEMPTS = 5;
export const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
export const SESSION_REFRESH_THROTTLE_MS = 60 * 1000;

const STAFF_ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const CUSTOMER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// Valid 60-char bcrypt hash used for constant-time dummy comparison when user is not found
const DUMMY_BCRYPT_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8S/6.5r9W2zY4dR9cB9p2r6q8S7K6W';

export function getSessionTtlMs(role: StoredRole): number {
  return role === 'CUSTOMER' ? CUSTOMER_SESSION_TTL_MS : STAFF_ADMIN_SESSION_TTL_MS;
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function isRateLimitLocked(
  record: { windowStart: Date; count: number } | null,
  now: Date = new Date(),
): boolean {
  if (!record) return false;
  if (record.count < LOCKOUT_MAX_ATTEMPTS) return false;
  return now.getTime() - record.windowStart.getTime() < LOCKOUT_WINDOW_MS;
}

export function shouldRefreshSession(
  expiresAt: Date,
  ttlMs: number,
  now: Date = new Date(),
): boolean {
  return expiresAt.getTime() - now.getTime() < ttlMs - SESSION_REFRESH_THROTTLE_MS;
}

function toAuthUser(user: {
  id: string;
  role: StoredRole;
  name: string | null;
  email: string | null;
  phone: string | null;
}): AuthUser {
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    phone: user.phone,
    permissions: [...ROLE_PERMISSIONS[user.role]],
  };
}

function getLockoutKeys(email: string, ip: string): [string, string] {
  return [`auth:login:email:${email}`, `auth:login:ip:${ip}`];
}

async function assertNotLocked(keys: string[], now: Date): Promise<void> {
  const records = await prisma.rateLimit.findMany({
    where: { key: { in: keys } },
  });
  for (const record of records) {
    if (isRateLimitLocked(record, now)) {
      throw new RateLimitError('Too many login attempts. Please try again later.');
    }
  }
}

async function recordLoginFailure(keys: string[], now: Date): Promise<void> {
  for (const key of keys) {
    const existing = await prisma.rateLimit.findUnique({ where: { key } });
    const windowExpired =
      !existing || now.getTime() - existing.windowStart.getTime() >= LOCKOUT_WINDOW_MS;

    if (!existing) {
      await prisma.rateLimit.create({
        data: { key, windowStart: now, count: 1 },
      });
    } else if (windowExpired) {
      await prisma.rateLimit.update({
        where: { key },
        data: { windowStart: now, count: 1 },
      });
    } else {
      const nextCount = existing.count + 1;
      await prisma.rateLimit.update({
        where: { key },
        data: {
          count: nextCount,
          // Block lasts 15 minutes from the 5th failure
          ...(nextCount >= LOCKOUT_MAX_ATTEMPTS ? { windowStart: now } : {}),
        },
      });
    }
  }
}

async function clearLoginFailures(keys: string[]): Promise<void> {
  await prisma.rateLimit.deleteMany({
    where: { key: { in: keys } },
  });
}

export async function loginAdminOrStaff(
  input: AdminLoginInput,
  meta: { ip: string; userAgent?: string; previousToken?: string },
): Promise<{ token: string; expiresAt: Date; ttlMs: number; user: AuthUser }> {
  const now = new Date();
  const [emailKey, ipKey] = getLockoutKeys(input.email, meta.ip);

  // Check lockout BEFORE password verification
  await assertNotLocked([emailKey, ipKey], now);

  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  const candidateHash = user?.passwordHash ?? DUMMY_BCRYPT_HASH;
  const passwordMatches = await bcrypt.compare(input.password, candidateHash);

  const isAllowedRole = user?.role === 'ADMIN' || user?.role === 'STAFF';
  const isValid = Boolean(user && user.isActive && isAllowedRole && user.passwordHash && passwordMatches);

  if (!isValid || !user) {
    await recordLoginFailure([emailKey, ipKey], now);
    await writeAudit(
      user?.id ?? null,
      'auth.login_failed',
      'auth',
      user?.id ?? 'unknown',
      {
        email: input.email,
        ip: meta.ip,
        reason: !user
          ? 'unknown_email'
          : !user.isActive
            ? 'inactive_user'
            : !isAllowedRole
              ? 'disallowed_role'
              : 'invalid_password',
      },
    );
    throw new UnauthenticatedError('Invalid email or password');
  }

  await clearLoginFailures([emailKey, ipKey]);

  if (meta.previousToken) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashSessionToken(meta.previousToken) },
    });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const ttlMs = getSessionTtlMs(user.role);
  const expiresAt = new Date(now.getTime() + ttlMs);

  await prisma.$transaction([
    prisma.session.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        ip: meta.ip,
        userAgent: meta.userAgent ?? null,
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: now },
    }),
  ]);

  await writeAudit(user.id, 'auth.login_success', 'user', user.id, {
    role: user.role,
    ip: meta.ip,
  });

  return {
    token,
    expiresAt,
    ttlMs,
    user: toAuthUser(user),
  };
}

export async function getSessionUser(
  token: string,
  now: Date = new Date(),
): Promise<{ user: AuthUser; refreshed: boolean; ttlMs: number } | null> {
  const tokenHash = hashSessionToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!session) {
    return null;
  }

  if (session.expiresAt <= now || !session.user.isActive) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  const ttlMs = getSessionTtlMs(session.user.role);
  let refreshed = false;

  if (shouldRefreshSession(session.expiresAt, ttlMs, now)) {
    const newExpiresAt = new Date(now.getTime() + ttlMs);
    await prisma.session.update({
      where: { id: session.id },
      data: { expiresAt: newExpiresAt },
    });
    refreshed = true;
  }

  return {
    user: toAuthUser(session.user),
    refreshed,
    ttlMs,
  };
}

export async function logoutSession(token: string | undefined, actorId: string | null): Promise<void> {
  if (token) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashSessionToken(token) },
    });
  }
  if (actorId) {
    await writeAudit(actorId, 'auth.logout', 'user', actorId);
  }
}

export function getAuthenticatedUser(user: AuthUser | undefined): AuthUser {
  if (!user) {
    throw new UnauthenticatedError();
  }
  return user;
}
