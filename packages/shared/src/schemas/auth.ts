import { z } from 'zod';
import { STORED_ROLES } from '../roles.js';
import { indianPhoneSchema, stripControlChars } from '../phone.js';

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

// ============================================================================
// CUSTOMER OTP & PROFILE SCHEMAS
// ============================================================================

export const otpSendSchema = z
  .object({
    phone: indianPhoneSchema,
  })
  .strict();

export type OtpSendInput = z.infer<typeof otpSendSchema>;

export const otpVerifySchema = z
  .object({
    phone: indianPhoneSchema,
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
  })
  .strict();

export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;

export const otpSendResponseSchema = z.object({
  sent: z.literal(true),
  cooldownSeconds: z.number().int().positive(),
  expiresInSeconds: z.number().int().positive(),
});

export type OtpSendResponse = z.infer<typeof otpSendResponseSchema>;

export const customerProfileUpdateSchema = z
  .object({
    name: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name is too long')),
    email: z
      .union([
        z
          .string()
          .transform((val) => stripControlChars(val).trim().toLowerCase())
          .refine(
            (val) => val === '' || z.string().email().safeParse(val).success,
            'Enter a valid email address',
          )
          .transform((val) => (val === '' ? null : val)),
        z.null(),
      ])
      .optional(),
  })
  .strict();

export type CustomerProfileUpdateInput = z.infer<typeof customerProfileUpdateSchema>;

const optionalAddressText = (max: number) =>
  z
    .union([
      z
        .string()
        .transform(stripControlChars)
        .pipe(z.string().trim().max(max))
        .transform((val) => (val === '' ? null : val)),
      z.null(),
    ])
    .optional();

export const customerAddressCreateSchema = z
  .object({
    label: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(1, 'Label is required').max(50, 'Label is too long')),
    line1: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(3, 'Address line 1 is required').max(200, 'Address line 1 is too long')),
    line2: optionalAddressText(200),
    landmark: optionalAddressText(120),
    area: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(2, 'Area is required').max(100, 'Area is too long')),
    pincode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
    isDefault: z.boolean().default(false),
  })
  .strict();

export type CustomerAddressCreateInput = z.infer<typeof customerAddressCreateSchema>;

export const customerAddressUpdateSchema = customerAddressCreateSchema
  .partial()
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'At least one field must be provided',
  });

export type CustomerAddressUpdateInput = z.infer<typeof customerAddressUpdateSchema>;

export const customerAddressSchema = z.object({
  id: z.string().uuid(),
  label: z.string(),
  line1: z.string(),
  line2: z.string().nullable(),
  landmark: z.string().nullable(),
  area: z.string(),
  pincode: z.string(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type CustomerAddress = z.infer<typeof customerAddressSchema>;
