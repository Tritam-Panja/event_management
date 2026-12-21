import { z } from 'zod';
import { IST_TIMEZONE } from '../constants.js';
import { paiseSchema } from './catalogue.js';

export const YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const HHMM_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export const ymdDateSchema = z
  .string()
  .trim()
  .regex(YMD_REGEX, 'Date must be in YYYY-MM-DD format');

export const hhmmTimeSchema = z
  .string()
  .trim()
  .regex(HHMM_REGEX, 'Time must be in HH:MM (24-hour) format');

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getTodayIST(now: Date = new Date()): string {
  return istDateFormatter.format(now);
}

export function addDaysToYmd(ymd: string, days: number): string {
  const [yStr, mStr, dStr] = ymd.split('-');
  const dt = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr) + days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const [y1, m1, d1] = fromYmd.split('-').map(Number);
  const [y2, m2, d2] = toYmd.split('-').map(Number);
  const t1 = Date.UTC(y1!, m1! - 1, d1!);
  const t2 = Date.UTC(y2!, m2! - 1, d2!);
  return Math.round((t2 - t1) / 86_400_000);
}

export function ymdToDbDate(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

export function dbDateToYmd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function istSlotToUtcDate(ymd: string, hhmm: string): Date {
  return new Date(`${ymd}T${hhmm}:00+05:30`);
}

export function isSlotAfterLeadTimeIST(
  slotDateYmd: string,
  startTimeHhmm: string,
  effectiveMinLeadHours: number,
  now: Date = new Date(),
): boolean {
  const slotStartUtc = istSlotToUtcDate(slotDateYmd, startTimeHhmm);
  const cutoffUtc = new Date(now.getTime() + effectiveMinLeadHours * 60 * 60 * 1000);
  return slotStartUtc.getTime() >= cutoffUtc.getTime();
}

// ============================================================================
// SLOT TEMPLATES & SLOTS
// ============================================================================

export const slotTemplateCreateSchema = z
  .object({
    experienceId: z.string().uuid(),
    startTime: hhmmTimeSchema,
    endTime: hhmmTimeSchema,
    defaultCapacity: z.number().int().min(0).max(500),
    isActive: z.boolean().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.startTime >= val.endTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'startTime must be earlier than endTime',
        path: ['endTime'],
      });
    }
  });

export const slotTemplateUpdateSchema = z
  .object({
    startTime: hhmmTimeSchema.optional(),
    endTime: hhmmTimeSchema.optional(),
    defaultCapacity: z.number().int().min(0).max(500).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const slotGenerateSchema = z
  .object({
    days: z.number().int().min(1).max(90).optional(),
    experienceId: z.string().uuid().optional(),
  })
  .strict();

export const adminSlotsListQuerySchema = z
  .object({
    experienceId: z.string().uuid(),
    from: ymdDateSchema,
    to: ymdDateSchema,
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.from > val.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'from must be on or before to',
        path: ['from'],
      });
    } else if (diffDaysYmd(val.from, val.to) > 31) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Admin availability list is limited to a 31-day window',
        path: ['to'],
      });
    }
  });

export const slotCapacityUpdateSchema = z
  .object({
    capacity: z.number().int().min(0).max(500),
  })
  .strict();

export const slotBlockSchema = z
  .object({
    isBlocked: z.boolean(),
  })
  .strict();

export const dateBlockSchema = z
  .object({
    experienceId: z.string().uuid(),
    slotDate: ymdDateSchema,
    isBlocked: z.boolean(),
  })
  .strict();

export const publicSlotsQuerySchema = z
  .object({
    from: ymdDateSchema,
    to: ymdDateSchema,
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.from > val.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'from must be on or before to',
        path: ['from'],
      });
    } else if (diffDaysYmd(val.from, val.to) > 60) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Date range cannot exceed 60 days',
        path: ['to'],
      });
    }
  });

// ============================================================================
// SERVICE AREAS
// ============================================================================

export const serviceAreaCreateSchema = z
  .object({
    pincode: z.string().trim().regex(/^\d{6}$/, 'Pincode must be 6 digits'),
    areaName: z.string().trim().min(2).max(100),
    travelChargePaise: paiseSchema,
    isActive: z.boolean().optional(),
  })
  .strict();

export const serviceAreaUpdateSchema = serviceAreaCreateSchema.partial().strict();

// ============================================================================
// ADMIN SETTINGS (.strict() partial update)
// ============================================================================

const httpsOrEmptySchema = z
  .string()
  .trim()
  .refine((v) => v === '' || v.startsWith('https://'), 'URL must start with https://');

export const adminSettingsUpdateSchema = z
  .object({
    site_name: z.string().trim().min(2).max(80).optional(),
    advance_percentage: z.number().int().min(1).max(100).optional(),
    hold_minutes: z.number().int().min(5).max(60).optional(),
    min_lead_hours: z.number().int().min(0).max(168).optional(),
    slot_generation_days: z.number().int().min(7).max(180).optional(),
    whatsapp_number: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{10,15}$/.test(v), 'WhatsApp number must be digits only (10–15 digits)')
      .optional(),
    support_phone: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\+?\d{10,15}$/.test(v), 'Enter a valid phone number')
      .optional(),
    owner_email: z.string().trim().email('Enter a valid email').optional(),
    cancellation_summary: z.string().trim().max(500).optional(),
    why_choose_us: z.array(z.string().trim().min(2).max(200)).max(10).optional(),
    trust_stats: z
      .object({
        celebrationsCompleted: z.string().trim().max(40),
        citiesServed: z.string().trim().max(40),
        averageRating: z.string().trim().max(40),
        onTimeSetup: z.string().trim().max(40),
      })
      .strict()
      .optional(),
    social_links: z
      .object({
        instagram: httpsOrEmptySchema,
        facebook: httpsOrEmptySchema,
        youtube: httpsOrEmptySchema,
      })
      .strict()
      .optional(),
    faq_items: z
      .array(
        z
          .object({
            question: z.string().trim().min(3).max(300),
            answer: z.string().trim().min(3).max(2000),
          })
          .strict(),
      )
      .max(30)
      .optional(),
  })
  .strict();

export type AdminSettingsUpdateInput = z.infer<typeof adminSettingsUpdateSchema>;
