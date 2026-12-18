import { z } from 'zod';
import { STORED_ROLES } from '../roles.js';

export const adminLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .transform((val) => val.toLowerCase()),
  password: z.string().min(1, 'Password is required'),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export const authUserSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(STORED_ROLES),
  name: z.string().nullable(),
  email: z.string().email().nullable(),
  phone: z.string().nullable(),
  permissions: z.array(z.string()),
});

export type AuthUser = z.infer<typeof authUserSchema>;
