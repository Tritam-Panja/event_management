import crypto from 'node:crypto';
import {
  maskPhone,
  ROLE_PERMISSIONS,
  type AuthUser,
  type OtpSendInput,
  type OtpSendResponse,
  type OtpVerifyInput,
  type StoredRole,
} from '@celebration/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { writeAudit } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { getEnv } from '../../lib/env.js';
import { AppError, RateLimitError, UnauthenticatedError } from '../../lib/errors.js';
import { createSmsProvider, type SmsProvider } from '../../lib/sms/index.js';
import { getSessionTtlMs, hashSessionToken } from './service.js';

export const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
export const OTP_SEND_PHONE_LIMIT = 3;
export const OTP_SEND_PHONE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const OTP_SEND_IP_15M_LIMIT = 10;
export const OTP_SEND_IP_24H_LIMIT = 30;
export const OTP_SEND_IP_24H_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

export const OTP_VERIFY_PHONE_LIMIT = 5;
export const OTP_VERIFY_IP_LIMIT = 15;
export const OTP_VERIFY_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export function generateOtpCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashOtpCode(phone: string, code: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${phone}:${code}`).digest('hex');
}

export function verifyOtpDigest(expectedHex: string, providedHex: string): boolean {
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(providedHex, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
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

interface RateCheckRule {
  key: string;
  limit: number;
  windowMs: number;
}

async function assertWithinRateLimits(rules: RateCheckRule[], now: Date): Promise<void> {
  const records = await prisma.rateLimit.findMany({
    where: { key: { in: rules.map((r) => r.key) } },
  });
  const byKey = new Map(records.map((r) => [r.key, r]));

  for (const rule of rules) {
    const rec = byKey.get(rule.key);
    if (!rec) continue;
    const elapsed = now.getTime() - rec.windowStart.getTime();
    if (elapsed < rule.windowMs && rec.count >= rule.limit) {
      throw new RateLimitError('Too many attempts. Please try again later.');
    }
  }
}

async function incrementRateLimits(rules: RateCheckRule[], now: Date): Promise<void> {
  for (const rule of rules) {
    const existing = await prisma.rateLimit.findUnique({ where: { key: rule.key } });
    const windowExpired =
      !existing || now.getTime() - existing.windowStart.getTime() >= rule.windowMs;

    if (!existing) {
      await prisma.rateLimit.create({
        data: { key: rule.key, windowStart: now, count: 1 },
      });
    } else if (windowExpired) {
      await prisma.rateLimit.update({
        where: { key: rule.key },
        data: { windowStart: now, count: 1 },
      });
    } else {
      const nextCount = existing.count + 1;
      await prisma.rateLimit.update({
        where: { key: rule.key },
        data: {
          count: nextCount,
          ...(nextCount >= rule.limit ? { windowStart: now } : {}),
        },
      });
    }
  }
}

export async function sendCustomerOtp(
  input: OtpSendInput,
  meta: { ip: string },
  deps?: { smsProvider?: SmsProvider; now?: Date },
): Promise<OtpSendResponse> {
  const env = getEnv();
  const now = deps?.now ?? new Date();
  const phone = input.phone;

  // 1. Resend cooldown (30s) based on latest OTP created for this phone
  const latestOtp = await prisma.otpCode.findFirst({
    where: { phone },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  });

  if (latestOtp && now.getTime() - latestOtp.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    throw new RateLimitError('Please wait 30 seconds before requesting another OTP.');
  }

  // 2. Per-phone (3 / 15m) and per-IP (10 / 15m, 30 / 24h) limits
  const sendRules: RateCheckRule[] = [
    {
      key: `otp:send:phone:${phone}`,
      limit: OTP_SEND_PHONE_LIMIT,
      windowMs: OTP_SEND_PHONE_WINDOW_MS,
    },
    {
      key: `otp:send:ip:15m:${meta.ip}`,
      limit: OTP_SEND_IP_15M_LIMIT,
      windowMs: OTP_SEND_PHONE_WINDOW_MS,
    },
    {
      key: `otp:send:ip:24h:${meta.ip}`,
      limit: OTP_SEND_IP_24H_LIMIT,
      windowMs: OTP_SEND_IP_24H_WINDOW_MS,
    },
  ];
  await assertWithinRateLimits(sendRules, now);

  const code = generateOtpCode();
  const codeHash = hashOtpCode(phone, code, env.SESSION_SECRET);
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

  // 3. Invalidate previous active OTPs and store the new one
  const createdOtp = await prisma.$transaction(async (tx) => {
    await tx.otpCode.updateMany({
      where: { phone, consumedAt: null },
      data: { consumedAt: now },
    });

    return tx.otpCode.create({
      data: {
        phone,
        codeHash,
        expiresAt,
        createdAt: now,
      },
      select: { id: true },
    });
  });

  await incrementRateLimits(sendRules, now);

  // 4. Dispatch via SMS adapter; invalidate the OTP if delivery fails
  const smsProvider = deps?.smsProvider ?? createSmsProvider(env);
  try {
    await smsProvider.sendOtp(phone, code);
  } catch {
    await prisma.otpCode.updateMany({
      where: { id: createdOtp.id, consumedAt: null },
      data: { consumedAt: now },
    });
    throw new AppError(503, 'SMS_DELIVERY_FAILED', 'Could not send OTP, please try again.');
  }

  return {
    sent: true,
    cooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
  };
}

export async function verifyCustomerOtp(
  input: OtpVerifyInput,
  meta: { ip: string; userAgent?: string; previousToken?: string },
  deps?: { now?: Date },
): Promise<{ token: string; expiresAt: Date; ttlMs: number; user: AuthUser }> {
  const env = getEnv();
  const now = deps?.now ?? new Date();
  const phone = input.phone;
  const masked = maskPhone(phone);

  const verifyRules: RateCheckRule[] = [
    {
      key: `otp:verify:phone:${phone}`,
      limit: OTP_VERIFY_PHONE_LIMIT,
      windowMs: OTP_VERIFY_LOCKOUT_MS,
    },
    {
      key: `otp:verify:ip:${meta.ip}`,
      limit: OTP_VERIFY_IP_LIMIT,
      windowMs: OTP_VERIFY_LOCKOUT_MS,
    },
  ];

  // Check lockout BEFORE verifying
  await assertWithinRateLimits(verifyRules, now);

  const activeOtp = await prisma.otpCode.findFirst({
    where: {
      phone,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: 'desc' },
  });

  const providedHash = hashOtpCode(phone, input.code, env.SESSION_SECRET);
  const digestMatches = activeOtp ? verifyOtpDigest(activeOtp.codeHash, providedHash) : false;

  if (!activeOtp || !digestMatches) {
    if (activeOtp) {
      await prisma.otpCode.update({
        where: { id: activeOtp.id },
        data: { attempts: { increment: 1 } },
      });
    }
    await incrementRateLimits(verifyRules, now);
    await writeAudit(null, 'auth.otp_failed', 'auth', masked, {
      maskedPhone: masked,
      ip: meta.ip,
      reason: !activeOtp ? 'no_active_otp' : 'invalid_code',
    });
    throw new UnauthenticatedError('Invalid or expired OTP');
  }

  // Atomic single-use consumption under concurrency
  const consumed = await prisma.otpCode.updateMany({
    where: {
      id: activeOtp.id,
      codeHash: providedHash,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    data: { consumedAt: now },
  });

  if (consumed.count !== 1) {
    await incrementRateLimits(verifyRules, now);
    await writeAudit(null, 'auth.otp_failed', 'auth', masked, {
      maskedPhone: masked,
      ip: meta.ip,
      reason: 'already_consumed',
    });
    throw new UnauthenticatedError('Invalid or expired OTP');
  }

  // Find or create CUSTOMER user (handle first-login unique race cleanly)
  let user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    try {
      user = await prisma.user.create({
        data: {
          phone,
          role: 'CUSTOMER',
          isActive: true,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        user = await prisma.user.findUnique({ where: { phone } });
      } else {
        throw err;
      }
    }
  }

  if (!user || !user.isActive || user.role !== 'CUSTOMER') {
    await incrementRateLimits(verifyRules, now);
    await writeAudit(user?.id ?? null, 'auth.otp_failed', 'auth', user?.id ?? masked, {
      maskedPhone: masked,
      ip: meta.ip,
      reason: !user ? 'missing_user' : !user.isActive ? 'inactive_user' : 'disallowed_role',
    });
    throw new UnauthenticatedError('Invalid or expired OTP');
  }

  // Clear verify failures on success
  await prisma.rateLimit.deleteMany({
    where: { key: { in: verifyRules.map((r) => r.key) } },
  });

  if (meta.previousToken) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashSessionToken(meta.previousToken) },
    });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const ttlMs = getSessionTtlMs('CUSTOMER');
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

  await writeAudit(user.id, 'auth.customer_login_success', 'user', user.id, {
    maskedPhone: masked,
    ip: meta.ip,
  });

  return {
    token,
    expiresAt,
    ttlMs,
    user: toAuthUser(user),
  };
}
