import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import {
  adminLoginSchema,
  adminSettingsUpdateSchema,
  assertValidBookingTransition,
  buildCustomisationAnswersSchema,
  canTransitionBookingStatus,
  customisationFieldsSchema,
  customerProfileUpdateSchema,
  experienceUpdateSchema,
  formatINR,
  getTodayIST,
  hasPermission,
  isSlotAfterLeadTimeIST,
  leadCreateSchema,
  maskPhone,
  normalizeIndianPhone,
  otpSendSchema,
  otpVerifySchema,
  PERMISSIONS,
  pincodeCheckSchema,
  publicListingQuerySchema,
  roundHalfUpPercent,
  rupeesToPaise,
  uploadUrlSchema,
} from '@celebration/shared';
import {
  escapeHtml,
  safeJsonLd,
  truncateMetaDescription,
} from '../src/modules/seo/service.js';
import { parseEnv } from '../src/lib/env.js';
import { NotFoundError, ValidationError } from '../src/lib/errors.js';
import { errorHandler } from '../src/lib/middleware/errorHandler.js';
import { logger } from '../src/lib/logger.js';
import { Msg91SmsProvider, SmsDeliveryError } from '../src/lib/sms/index.js';
import { hashOtpCode, verifyOtpDigest } from '../src/modules/auth/otp.service.js';
import {
  getSessionTtlMs,
  isRateLimitLocked,
  LOCKOUT_MAX_ATTEMPTS,
  LOCKOUT_WINDOW_MS,
  SESSION_REFRESH_THROTTLE_MS,
  shouldRefreshSession,
} from '../src/modules/auth/service.js';

/**
 * Pure unit tests: these do NOT require a running PostgreSQL database.
 */
describe('Shared money & role helpers (no DB)', () => {
  it('converts rupees to integer paise accurately', () => {
    expect(rupeesToPaise(1499)).toBe(149900);
    expect(rupeesToPaise('1499.50')).toBe(149950);
    expect(rupeesToPaise('0.05')).toBe(5);
    expect(() => rupeesToPaise('12.345')).toThrow(RangeError);
  });

  it('formats integer paise as INR', () => {
    expect(formatINR(149900)).toBe('₹1,499');
    expect(formatINR(149950)).toBe('₹1,499.50');
    expect(() => formatINR(12.5)).toThrow(RangeError);
  });

  it('validates Mumbai pincodes via shared Zod schema', () => {
    expect(pincodeCheckSchema.safeParse({ pincode: '400001' }).success).toBe(true);
    expect(pincodeCheckSchema.safeParse({ pincode: '110001' }).success).toBe(false);
  });

  it('enforces role permissions from @celebration/shared', () => {
    expect(hasPermission('GUEST', PERMISSIONS.CATALOGUE_READ)).toBe(true);
    expect(hasPermission('GUEST', PERMISSIONS.BOOKING_CREATE)).toBe(false);
    expect(hasPermission('CUSTOMER', PERMISSIONS.BOOKING_CREATE)).toBe(true);
    expect(hasPermission('CUSTOMER', PERMISSIONS.BOOKINGS_READ)).toBe(false);

    // STAFF allowed
    expect(hasPermission('STAFF', PERMISSIONS.BOOKINGS_READ)).toBe(true);
    expect(hasPermission('STAFF', PERMISSIONS.BOOKINGS_UPDATE_STATUS)).toBe(true);
    expect(hasPermission('STAFF', PERMISSIONS.BOOKINGS_MANUAL_PAYMENT)).toBe(true);
    expect(hasPermission('STAFF', PERMISSIONS.CATALOGUE_EDIT_TEXT)).toBe(true);
    expect(hasPermission('STAFF', PERMISSIONS.SLOTS_MANAGE)).toBe(true);
    expect(hasPermission('STAFF', PERMISSIONS.REVIEWS_MODERATE)).toBe(true);
    expect(hasPermission('STAFF', PERMISSIONS.LEADS_MANAGE)).toBe(true);

    // STAFF denied
    expect(hasPermission('STAFF', PERMISSIONS.CATALOGUE_EDIT_PRICE)).toBe(false);
    expect(hasPermission('STAFF', PERMISSIONS.COUPONS_MANAGE)).toBe(false);
    expect(hasPermission('STAFF', PERMISSIONS.REFUNDS_CREATE)).toBe(false);
    expect(hasPermission('STAFF', PERMISSIONS.SERVICE_AREAS_MANAGE)).toBe(false);
    expect(hasPermission('STAFF', PERMISSIONS.SETTINGS_MANAGE)).toBe(false);
    expect(hasPermission('STAFF', PERMISSIONS.STAFF_MANAGE)).toBe(false);
    expect(hasPermission('STAFF', PERMISSIONS.AUDIT_READ)).toBe(false);

    // ADMIN has everything
    for (const permission of Object.values(PERMISSIONS)) {
      expect(hasPermission('ADMIN', permission)).toBe(true);
    }
  });

  it('validates and lowercases adminLoginSchema email', () => {
    const parsed = adminLoginSchema.parse({
      email: '  Admin@Example.COM ',
      password: 'secret-password',
    });
    expect(parsed.email).toBe('admin@example.com');
  });

  it('enforces strict catalogue Zod schemas, uploadUrlSchema, and customisationFieldsSchema', () => {
    expect(
      uploadUrlSchema.safeParse('/uploads/123e4567-e89b-12d3-a456-426614174000.webp').success,
    ).toBe(true);
    expect(uploadUrlSchema.safeParse('https://evil.example/foo.jpg').success).toBe(false);

    expect(
      experienceUpdateSchema.safeParse({
        updatedAt: new Date().toISOString(),
        ratingAvg: 5,
      }).success,
    ).toBe(false);

    expect(
      customisationFieldsSchema.safeParse([
        { key: 'banner_name', label: 'Name on Banner', type: 'text', required: true },
        { key: 'theme_colour', label: 'Colour', type: 'select', required: true, options: ['Gold'] },
      ]).success,
    ).toBe(true);

    expect(
      customisationFieldsSchema.safeParse([
        { key: 'bad_select', label: 'Choice', type: 'select', required: true },
      ]).success,
    ).toBe(false);
  });

  it('builds dynamic customisationAnswers Zod schema and validates listing query params', () => {
    const answersSchema = buildCustomisationAnswersSchema([
      { key: 'banner_name', label: 'Banner Name', type: 'text', required: true },
      { key: 'age', label: 'Age', type: 'number', required: false },
      {
        key: 'palette',
        label: 'Palette',
        type: 'select',
        required: true,
        options: ['Gold', 'Pastel'],
      },
    ]);

    expect(
      answersSchema.safeParse({ banner_name: 'Aarav', age: '25', palette: 'Gold' }).success,
    ).toBe(true);
    expect(
      answersSchema.safeParse({ banner_name: '', age: '25', palette: 'Gold' }).success,
    ).toBe(false);
    expect(
      answersSchema.safeParse({ banner_name: 'Aarav', age: 'abc', palette: 'Gold' }).success,
    ).toBe(false);
    expect(
      answersSchema.safeParse({ banner_name: 'Aarav', age: '25', palette: 'Invalid' }).success,
    ).toBe(false);

    expect(publicListingQuerySchema.safeParse({ limit: 49 }).success).toBe(false);
    expect(
      publicListingQuerySchema.safeParse({ minPricePaise: 5000, maxPricePaise: 1000 }).success,
    ).toBe(false);
    expect(publicListingQuerySchema.safeParse({ minRating: 6 }).success).toBe(false);
  });

  it('normalizes lead phone numbers, lowercases email, and escapes HTML/JSON-LD safely', () => {
    const lead = leadCreateSchema.parse({
      name: '  Aarav\x00 Mehta ',
      phone: '+91 98765-43210',
      email: '  USER@Example.COM ',
      message: 'Need a birthday setup in Bandra next week.',
    });
    expect(lead.phone).toBe('9876543210');
    expect(lead.email).toBe('user@example.com');
    expect(lead.name).toBe('Aarav Mehta');

    const nasty = 'Rock & Roll "VIP" </script><script>alert(1)</script>';
    expect(escapeHtml(nasty)).not.toContain('<');
    expect(escapeHtml(nasty)).toContain('&amp;');
    expect(escapeHtml(nasty)).toContain('&quot;');

    const jsonLd = safeJsonLd({ name: nasty });
    expect(jsonLd).not.toContain('</script>');
    expect(jsonLd).toContain('\\u003c/script>');

    expect(truncateMetaDescription('a '.repeat(100), 155).length).toBeLessThanOrEqual(155);
  });

  it('handles IST midnight boundaries and lead-time cutoff with injected clock', () => {
    const justBeforeIstMidnight = new Date('2026-12-20T18:29:00.000Z'); // 23:59 IST on Dec 20
    const justAfterIstMidnight = new Date('2026-12-20T18:31:00.000Z'); // 00:01 IST on Dec 21

    expect(getTodayIST(justBeforeIstMidnight)).toBe('2026-12-20');
    expect(getTodayIST(justAfterIstMidnight)).toBe('2026-12-21');

    // 10:00 IST on Dec 21 is 10h away at 00:01 IST, so 6h lead passes, 12h lead fails
    expect(isSlotAfterLeadTimeIST('2026-12-21', '10:00', 6, justAfterIstMidnight)).toBe(true);
    expect(isSlotAfterLeadTimeIST('2026-12-21', '10:00', 12, justAfterIstMidnight)).toBe(false);
  });

  it('validates adminSettingsUpdateSchema strictly', () => {
    expect(adminSettingsUpdateSchema.safeParse({ advance_percentage: 50 }).success).toBe(true);
    expect(adminSettingsUpdateSchema.safeParse({ advance_percentage: 101 }).success).toBe(false);
    expect(adminSettingsUpdateSchema.safeParse({ hold_minutes: 4 }).success).toBe(false);
    expect(adminSettingsUpdateSchema.safeParse({ slot_generation_days: 181 }).success).toBe(false);
    expect(adminSettingsUpdateSchema.safeParse({ whatsapp_number: '+91-987' }).success).toBe(false);
    expect(adminSettingsUpdateSchema.safeParse({ unknown_key: 'bad' }).success).toBe(false);
  });
});

describe('Auth lockout & session expiry logic (no DB)', () => {
  it('locks after 5 attempts within 15 minutes and unlocks after 15 minutes', () => {
    const now = new Date('2026-12-18T10:00:00Z');
    expect(isRateLimitLocked(null, now)).toBe(false);
    expect(
      isRateLimitLocked({ count: LOCKOUT_MAX_ATTEMPTS - 1, windowStart: now }, now),
    ).toBe(false);

    const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);
    expect(
      isRateLimitLocked({ count: LOCKOUT_MAX_ATTEMPTS, windowStart: fiveMinAgo }, now),
    ).toBe(true);

    const sixteenMinAgo = new Date(now.getTime() - LOCKOUT_WINDOW_MS - 1000);
    expect(
      isRateLimitLocked({ count: LOCKOUT_MAX_ATTEMPTS, windowStart: sixteenMinAgo }, now),
    ).toBe(false);
  });

  it('computes role-based session TTLs and 1-minute sliding refresh throttle', () => {
    const adminTtl = getSessionTtlMs('ADMIN');
    const staffTtl = getSessionTtlMs('STAFF');
    const customerTtl = getSessionTtlMs('CUSTOMER');

    expect(adminTtl).toBe(8 * 60 * 60 * 1000);
    expect(staffTtl).toBe(8 * 60 * 60 * 1000);
    expect(customerTtl).toBe(30 * 24 * 60 * 60 * 1000);

    const now = new Date('2026-12-18T10:00:00Z');
    const justIssuedExpires = new Date(now.getTime() + adminTtl);
    expect(shouldRefreshSession(justIssuedExpires, adminTtl, now)).toBe(false);

    const twoMinLater = new Date(now.getTime() + SESSION_REFRESH_THROTTLE_MS + 60_000);
    expect(shouldRefreshSession(justIssuedExpires, adminTtl, twoMinLater)).toBe(true);
  });
});

describe('Environment parsing (no DB)', () => {
  const validEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'development',
    PORT: '4000',
    APP_URL: 'http://localhost:5173',
    TRUST_PROXY: '1',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    CORS_ORIGINS: 'http://localhost:5173, https://example.com',
    COOKIE_DOMAIN: '',
    COOKIE_SAMESITE: 'lax',
    SESSION_SECRET: 'super_secret_key_for_tests_1234',
    ADMIN_EMAIL: 'admin@example.com',
    ADMIN_PASSWORD: 'StrongPassword123',
    UPLOAD_DIR: './uploads',
    PAYMENT_PROVIDER: 'mock',
    SMS_PROVIDER: 'console',
    EMAIL_PROVIDER: 'console',
  };

  it('parses valid env and transforms TRUST_PROXY and CORS_ORIGINS', () => {
    const parsed = parseEnv(validEnv);
    expect(parsed.TRUST_PROXY).toBe(1);
    expect(parsed.CORS_ORIGINS).toEqual(['http://localhost:5173', 'https://example.com']);
    expect(parsed.COOKIE_DOMAIN).toBeUndefined();
  });

  it('fails fast with a clear message when required variables are missing', () => {
    expect(() => parseEnv({ ...validEnv, DATABASE_URL: '' })).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('refuses SMS_PROVIDER=console in production and requires MSG91 vars when msg91 is selected', () => {
    expect(() =>
      parseEnv({ ...validEnv, NODE_ENV: 'production', SMS_PROVIDER: 'console' }),
    ).toThrow(/cannot be "console" in production/);

    expect(() =>
      parseEnv({ ...validEnv, SMS_PROVIDER: 'msg91' }),
    ).toThrow(/MSG91_AUTH_KEY is required/);

    const validProd = parseEnv({
      ...validEnv,
      NODE_ENV: 'production',
      SMS_PROVIDER: 'msg91',
      MSG91_AUTH_KEY: 'key_123',
      MSG91_TEMPLATE_ID: 'tpl_123',
      MSG91_SENDER_ID: 'CELEBR',
    });
    expect(validProd.SMS_PROVIDER).toBe('msg91');
  });
});

describe('Indian phone normalization, OTP HMAC, and MSG91 adapter (no DB)', () => {
  it('normalizes Indian mobile numbers consistently and masks them', () => {
    expect(normalizeIndianPhone('+91 98765 43210')).toBe('9876543210');
    expect(normalizeIndianPhone('09876543210')).toBe('9876543210');
    expect(normalizeIndianPhone('919876543210')).toBe('9876543210');
    expect(otpSendSchema.safeParse({ phone: '09876543210' }).success).toBe(true);
    expect(otpSendSchema.safeParse({ phone: '5876543210' }).success).toBe(false);
    expect(otpVerifySchema.safeParse({ phone: '9876543210', code: '123456' }).success).toBe(true);
    expect(
      customerProfileUpdateSchema.safeParse({ name: 'Asha', phone: '9876543210' }).success,
    ).toBe(false);
    expect(maskPhone('9876543210')).toBe('******3210');
  });

  it('computes and verifies HMAC-SHA256 OTP digests in constant time', () => {
    const secret = 'test_session_secret_at_least_16_chars';
    const digest = hashOtpCode('9876543210', '482910', secret);
    expect(verifyOtpDigest(digest, hashOtpCode('9876543210', '482910', secret))).toBe(true);
    expect(verifyOtpDigest(digest, hashOtpCode('9876543210', '000000', secret))).toBe(false);
    expect(verifyOtpDigest(digest, hashOtpCode('9876543211', '482910', secret))).toBe(false);
  });

  it('MSG91 adapter handles success, failure, and timeout without logging code or authkey', async () => {
    const secretKey = 'super_secret_msg91_authkey';
    const otpCode = '739204';
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    try {
      const okFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ type: 'success', message: 'req_1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      const provider = new Msg91SmsProvider(
        { authKey: secretKey, templateId: 'tpl_1', senderId: 'CELEBR' },
        okFetch,
      );
      await expect(provider.sendOtp('9876543210', otpCode)).resolves.toBeUndefined();
      expect(okFetch).toHaveBeenCalledTimes(1);

      const failFetch = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ type: 'error', message: 'Invalid template' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      const failProvider = new Msg91SmsProvider(
        { authKey: secretKey, templateId: 'tpl_1', senderId: 'CELEBR' },
        failFetch,
      );
      await expect(failProvider.sendOtp('9876543210', otpCode)).rejects.toThrow(
        SmsDeliveryError,
      );

      const timeoutFetch = vi
        .fn<typeof fetch>()
        .mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
      const timeoutProvider = new Msg91SmsProvider(
        { authKey: secretKey, templateId: 'tpl_1', senderId: 'CELEBR' },
        timeoutFetch,
      );
      await expect(timeoutProvider.sendOtp('9876543210', otpCode)).rejects.toThrow(
        SmsDeliveryError,
      );

      const loggedText = JSON.stringify(warnSpy.mock.calls) + JSON.stringify(infoSpy.mock.calls);
      expect(loggedText).not.toContain(otpCode);
      expect(loggedText).not.toContain(secretKey);
    } finally {
      warnSpy.mockRestore();
      infoSpy.mockRestore();
    }
  });
});

describe('roundHalfUpPercent and booking state machine (no DB)', () => {
  it('rounds half up on integer paise boundaries', () => {
    expect(roundHalfUpPercent(0, 50)).toBe(0);
    expect(roundHalfUpPercent(1, 50)).toBe(1);
    expect(roundHalfUpPercent(101, 50)).toBe(51);
    expect(roundHalfUpPercent(99, 50)).toBe(50);
    expect(roundHalfUpPercent(100, 15)).toBe(15);
    expect(roundHalfUpPercent(333, 15)).toBe(50); // 333 * 15 = 4995 -> (4995 + 50)/100 = 50.45 -> 50
    expect(roundHalfUpPercent(334, 15)).toBe(50); // 334 * 15 = 5010 -> 50
    expect(roundHalfUpPercent(337, 15)).toBe(51); // 337 * 15 = 5055 -> (5055 + 50)/100 = 51
    expect(() => roundHalfUpPercent(-1, 50)).toThrow(RangeError);
    expect(() => roundHalfUpPercent(10.5, 50)).toThrow(RangeError);
    expect(() => roundHalfUpPercent(100, 101)).toThrow(RangeError);
  });

  it('enforces allowed booking status transitions', () => {
    expect(canTransitionBookingStatus('PENDING_PAYMENT', 'NEW')).toBe(true);
    expect(canTransitionBookingStatus('PENDING_PAYMENT', 'EXPIRED')).toBe(true);
    expect(canTransitionBookingStatus('NEW', 'CONFIRMED')).toBe(true);
    expect(canTransitionBookingStatus('CONFIRMED', 'COMPLETED')).toBe(true);
    expect(canTransitionBookingStatus('EXPIRED', 'NEW')).toBe(false);
    expect(canTransitionBookingStatus('CANCELLED', 'CONFIRMED')).toBe(false);
    expect(() => assertValidBookingTransition('EXPIRED', 'NEW')).toThrow(/Invalid booking status/);
  });
});

describe('Central error handler (no DB)', () => {
  function createMockRes() {
    let statusCode = 200;
    let body: unknown;
    const res = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(payload: unknown) {
        body = payload;
        return res;
      },
    } as unknown as Response;
    return { res, getResult: () => ({ statusCode, body }) };
  }

  it('formats typed AppError instances consistently', () => {
    const { res, getResult } = createMockRes();
    const err = new ValidationError('Invalid input', { field: 'pincode' });
    errorHandler(err, { id: 'req-1', path: '/test' } as Request, res, (() => {}) as NextFunction);

    expect(getResult()).toEqual({
      statusCode: 400,
      body: {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: { field: 'pincode' },
        },
      },
    });
  });

  it('formats NotFoundError with 404', () => {
    const { res, getResult } = createMockRes();
    errorHandler(
      new NotFoundError(),
      { id: 'req-2', path: '/missing' } as Request,
      res,
      (() => {}) as NextFunction,
    );

    expect(getResult().statusCode).toBe(404);
  });

  it('hides internal details on unexpected errors', () => {
    const { res, getResult } = createMockRes();
    errorHandler(
      new Error('secret database password leaked'),
      { id: 'req-3', path: '/boom' } as Request,
      res,
      (() => {}) as NextFunction,
    );

    expect(getResult()).toEqual({
      statusCode: 500,
      body: {
        ok: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      },
    });
  });
});
