import { z } from 'zod';

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  timestamp: z.string().datetime(),
  database: z.enum(['connected', 'disconnected']),
  devInfo: z
    .object({
      nodeEnv: z.string(),
      corsMode: z.enum(['same-origin', 'cors']),
      cookieSameSite: z.enum(['lax', 'strict', 'none']),
      cookieSecure: z.boolean(),
      trustProxy: z.union([z.boolean(), z.number(), z.string()]),
      requestHasCookie: z.boolean(),
    })
    .optional(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

/**
 * Example shared schema proving both apps/web and apps/api import and validate
 * using the exact same Zod schema from @celebration/shared.
 */
export const pincodeCheckSchema = z.object({
  pincode: z
    .string()
    .trim()
    .regex(/^400\d{3}$/, 'Enter a valid Mumbai pincode (starts with 400)'),
});

export type PincodeCheckInput = z.infer<typeof pincodeCheckSchema>;
