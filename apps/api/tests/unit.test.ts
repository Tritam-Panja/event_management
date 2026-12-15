import { describe, expect, it } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import {
  formatINR,
  hasPermission,
  PERMISSIONS,
  pincodeCheckSchema,
  rupeesToPaise,
} from '@celebration/shared';
import { parseEnv } from '../src/lib/env.js';
import { NotFoundError, ValidationError } from '../src/lib/errors.js';
import { errorHandler } from '../src/lib/middleware/errorHandler.js';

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
    expect(hasPermission('ADMIN', PERMISSIONS.AUDIT_READ)).toBe(true);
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
