import { z } from 'zod';
import { BOOKING_STATUSES } from '../bookingState.js';
import { indianPhoneSchema, stripControlChars } from '../phone.js';

export const bookingAddonSelectionSchema = z
  .object({
    addonId: z.string().uuid(),
    quantity: z.number().int().min(1).max(10).default(1),
  })
  .strict();

export type BookingAddonSelection = z.infer<typeof bookingAddonSelectionSchema>;

export const pricingQuoteRequestSchema = z
  .object({
    experienceId: z.string().uuid(),
    packageId: z.string().uuid(),
    addons: z.array(bookingAddonSelectionSchema).max(30).optional(),
    addonIds: z.array(z.string().uuid()).max(30).optional(),
    pincode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter a valid 6-digit pincode')
      .optional(),
    couponCode: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().max(40))
      .optional(),
  })
  .strict();

export type PricingQuoteRequest = z.infer<typeof pricingQuoteRequestSchema>;

export const pricingQuoteResponseSchema = z.object({
  packagePricePaise: z.number().int().min(0),
  addonsTotalPaise: z.number().int().min(0),
  travelChargePaise: z.number().int().min(0),
  discountPaise: z.number().int().min(0),
  totalPaise: z.number().int().min(0),
  advanceDuePaise: z.number().int().min(0),
  appliedCouponCode: z.string().nullable().default(null),
});

export type PricingQuoteResponse = z.infer<typeof pricingQuoteResponseSchema>;

export const couponValidateRequestSchema = z
  .object({
    experienceId: z.string().uuid(),
    packageId: z.string().uuid(),
    addons: z.array(bookingAddonSelectionSchema).max(30).optional(),
    addonIds: z.array(z.string().uuid()).max(30).optional(),
    couponCode: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(1, 'Enter a coupon code').max(40)),
  })
  .strict();

export type CouponValidateRequest = z.infer<typeof couponValidateRequestSchema>;

export const couponValidateResponseSchema = z.object({
  valid: z.literal(true),
  code: z.string(),
  discountType: z.enum(['PERCENT', 'FLAT']),
  value: z.number().int().min(0),
  discountPaise: z.number().int().min(0),
  message: z.string(),
});

export type CouponValidateResponse = z.infer<typeof couponValidateResponseSchema>;

const optionalPlainText = (max: number) =>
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

export const bookingCreateSchema = z
  .object({
    experienceId: z.string().uuid(),
    packageId: z.string().uuid(),
    slotId: z.string().uuid(),
    addons: z.array(bookingAddonSelectionSchema).max(30).optional(),
    addonIds: z.array(z.string().uuid()).max(30).optional(),
    addressId: z.string().uuid().optional(),
    addressLine: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(3, 'Enter your address').max(300))
      .optional(),
    landmark: optionalPlainText(120),
    area: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(2, 'Enter your area').max(100))
      .optional(),
    pincode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
    contactName: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(2, 'Enter contact name').max(100)),
    contactPhone: indianPhoneSchema.optional(),
    contactEmail: z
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
    recipientName: optionalPlainText(100),
    occasion: optionalPlainText(80),
    specialNote: optionalPlainText(500),
    customisationAnswers: z
      .record(
        z.string().max(60),
        z.string().transform(stripControlChars).pipe(z.string().trim().max(200)),
      )
      .default({}),
    couponCode: optionalPlainText(40),
    expectedTotalPaise: z.number().int().min(0).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.addressId && (!data.addressLine || !data.area)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['addressLine'],
        message: 'Select a saved address or enter your address and area',
      });
    }
  });

export type BookingCreateInput = z.infer<typeof bookingCreateSchema>;

export const bookingDetailAddonSchema = z.object({
  id: z.string().uuid(),
  addonId: z.string().uuid(),
  nameSnapshot: z.string(),
  unitPricePaise: z.number().int().min(0),
  quantity: z.number().int().min(1),
});

export const bookingDetailResponseSchema = z.object({
  id: z.string().uuid(),
  bookingCode: z.string(),
  experienceId: z.string().uuid(),
  experienceTitle: z.string(),
  experienceSlug: z.string(),
  status: z.enum(BOOKING_STATUSES),
  paymentStatus: z.enum([
    'PENDING',
    'PARTIALLY_PAID',
    'PAID',
    'FAILED',
    'PARTIALLY_REFUNDED',
    'REFUNDED',
  ]),
  eventDate: z.string(),
  startTime: z.string(),
  packageNameSnapshot: z.string(),
  packagePricePaise: z.number().int().min(0),
  addonsTotalPaise: z.number().int().min(0),
  travelChargePaise: z.number().int().min(0),
  discountPaise: z.number().int().min(0),
  totalPaise: z.number().int().min(0),
  advanceDuePaise: z.number().int().min(0),
  amountPaidPaise: z.number().int().min(0),
  couponCodeSnapshot: z.string().nullable(),
  holdExpiresAt: z.string().nullable(),
  addressLine: z.string(),
  landmark: z.string().nullable(),
  area: z.string(),
  pincode: z.string(),
  recipientName: z.string().nullable(),
  occasion: z.string().nullable(),
  addons: z.array(bookingDetailAddonSchema),
  createdAt: z.string(),
});

export type BookingDetailResponse = z.infer<typeof bookingDetailResponseSchema>;
