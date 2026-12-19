import { describe, expect, it } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import {
  adminLoginSchema,
  buildCustomisationAnswersSchema,
  customisationFieldsSchema,
  experienceUpdateSchema,
  formatINR,
  hasPermission,
  leadCreateSchema,
  PERMISSIONS,
  pincodeCheckSchema,
  publicListingQuerySchema,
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
