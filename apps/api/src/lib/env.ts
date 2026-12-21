import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../.env') });

const trustProxySchema = z
  .string()
  .default('false')
  .transform((val): boolean | number | string => {
    const trimmed = val.trim();
    if (trimmed === 'true') return true;
    if (trimmed === 'false' || trimmed === '') return false;
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    return trimmed;
  });

const corsOriginsSchema = z
  .string()
  .default('')
  .transform((val) =>
    val
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.string().url('Each CORS_ORIGINS entry must be a valid URL')));

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_URL: z.string().url('APP_URL must be a valid URL'),
  TRUST_PROXY: trustProxySchema,
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  CORS_ORIGINS: corsOriginsSchema,
  COOKIE_DOMAIN: z
    .string()
    .optional()
    .transform((val) => (val && val.trim().length > 0 ? val.trim() : undefined)),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET must be at least 16 characters'),
  ADMIN_EMAIL: z.string().email('ADMIN_EMAIL must be a valid email'),
  ADMIN_PASSWORD: z.string().min(8, 'ADMIN_PASSWORD must be at least 8 characters'),
  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  WEB_DIST_DIR: z
    .string()
    .optional()
    .transform((val) => (val && val.trim().length > 0 ? val.trim() : undefined)),
  PAYMENT_PROVIDER: z.enum(['mock', 'razorpay']).default('mock'),
  SMS_PROVIDER: z.enum(['console', 'msg91']).default('console'),
  MSG91_AUTH_KEY: z
    .string()
    .optional()
    .transform((val) => (val && val.trim().length > 0 ? val.trim() : undefined)),
  MSG91_TEMPLATE_ID: z
    .string()
    .optional()
    .transform((val) => (val && val.trim().length > 0 ? val.trim() : undefined)),
  MSG91_SENDER_ID: z
    .string()
    .optional()
    .transform((val) => (val && val.trim().length > 0 ? val.trim() : undefined)),
  EMAIL_PROVIDER: z.enum(['console', 'smtp']).default('console'),
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production' && env.SMS_PROVIDER === 'console') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['SMS_PROVIDER'],
      message: 'SMS_PROVIDER cannot be "console" in production',
    });
  }
  if (env.SMS_PROVIDER === 'msg91') {
    if (!env.MSG91_AUTH_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MSG91_AUTH_KEY'],
        message: 'MSG91_AUTH_KEY is required when SMS_PROVIDER=msg91',
      });
    }
    if (!env.MSG91_TEMPLATE_ID) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MSG91_TEMPLATE_ID'],
        message: 'MSG91_TEMPLATE_ID is required when SMS_PROVIDER=msg91',
      });
    }
    if (!env.MSG91_SENDER_ID) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MSG91_SENDER_ID'],
        message: 'MSG91_SENDER_ID is required when SMS_PROVIDER=msg91',
      });
    }
  }
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }
  return result.data;
}

let cachedEnv: Env | undefined;

export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}
