import { z } from 'zod';
import {
  customisationFieldsSchema,
  EXPERIENCE_BADGES,
  slugSchema,
  type CustomisationField,
} from './catalogue.js';

export const publicChildCategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
});

export const publicCategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  imageUrl: z.string().nullable(),
  iconUrl: z.string().nullable(),
  showOnHome: z.boolean(),
  homeSortOrder: z.number().int(),
  sortOrder: z.number().int(),
  children: z.array(publicChildCategorySchema),
});

export type PublicCategory = z.infer<typeof publicCategorySchema>;

export const publicExperienceCardSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  basePricePaise: z.number().int().min(0),
  compareAtPricePaise: z.number().int().min(0).nullable(),
  badge: z.enum(EXPERIENCE_BADGES),
  locationLabel: z.string(),
  ratingAvg: z.number().min(0).max(5),
  ratingCount: z.number().int().min(0),
  thumbUrl: z.string().nullable(),
});

export type PublicExperienceCard = z.infer<typeof publicExperienceCardSchema>;

export const publicReviewSchema = z.object({
  reviewerName: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string(),
});

export type PublicReview = z.infer<typeof publicReviewSchema>;

export const publicFaqItemSchema = z.object({
  question: z.string(),
  answer: z.string(),
});

export type PublicFaqItem = z.infer<typeof publicFaqItemSchema>;

const httpsUrlSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || val.startsWith('https://'), 'Must be an https:// URL');

export const publicTrustStatsSchema = z.object({
  celebrationsCompleted: z.string().default(''),
  citiesServed: z.string().default(''),
  averageRating: z.string().default(''),
  onTimeSetup: z.string().default(''),
});

export const publicSocialLinksSchema = z.object({
  instagram: httpsUrlSchema.default(''),
  facebook: httpsUrlSchema.default(''),
  youtube: httpsUrlSchema.default(''),
});

export const publicSettingsSchema = z.object({
  siteName: z.string().default('Celebration Mumbai'),
  whatsappNumber: z.string().default(''),
  supportPhone: z.string().default(''),
  whyChooseUs: z.array(z.string()).default([]),
  trustStats: publicTrustStatsSchema.default({}),
  socialLinks: publicSocialLinksSchema.default({}),
  faqItems: z.array(publicFaqItemSchema).default([]),
  cancellationSummary: z.string().default(''),
});

export type PublicSettings = z.infer<typeof publicSettingsSchema>;

export const publicHomeResponseSchema = z.object({
  navCategories: z.array(publicCategorySchema),
  homeCategories: z.array(publicCategorySchema),
  featuredExperiences: z.array(publicExperienceCardSchema).max(8),
  reviews: z.array(publicReviewSchema).max(6),
  settings: publicSettingsSchema,
});

export type PublicHomeResponse = z.infer<typeof publicHomeResponseSchema>;

export const publicSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters')
    .max(80, 'Search query is too long'),
});

export const publicSearchResponseSchema = z.object({
  categories: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string(),
        slug: z.string(),
      }),
    )
    .max(5),
  experiences: z
    .array(
      z.object({
        id: z.string().uuid(),
        title: z.string(),
        slug: z.string(),
        basePricePaise: z.number().int().min(0),
        thumbUrl: z.string().nullable(),
      }),
    )
    .max(8),
});

export type PublicSearchResponse = z.infer<typeof publicSearchResponseSchema>;

export const serviceAreaCheckQuerySchema = z.object({
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
});

export const serviceAreaCheckResponseSchema = z.object({
  serviceable: z.boolean(),
  pincode: z.string(),
  areaName: z.string().nullable(),
  travelChargePaise: z.number().int().min(0).nullable(),
});

export type ServiceAreaCheckResponse = z.infer<typeof serviceAreaCheckResponseSchema>;

// ============================================================================
// LISTING & EXPERIENCE DETAIL
// ============================================================================

export const LISTING_SORT_VALUES = ['recommended', 'price_asc', 'price_desc'] as const;
export type ListingSort = (typeof LISTING_SORT_VALUES)[number];

export const publicListingQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(48).default(24),
    sort: z.enum(LISTING_SORT_VALUES).default('recommended'),
    minPricePaise: z.coerce.number().int().min(0).optional(),
    maxPricePaise: z.coerce.number().int().min(0).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    childSlug: slugSchema.optional(),
    q: z.string().trim().min(2).max(80).optional(),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (
      q.minPricePaise !== undefined &&
      q.maxPricePaise !== undefined &&
      q.minPricePaise > q.maxPricePaise
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'minPricePaise must be less than or equal to maxPricePaise',
        path: ['minPricePaise'],
      });
    }
  });

export type PublicListingQuery = z.infer<typeof publicListingQuerySchema>;

export const publicListingCategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  parent: publicChildCategorySchema.nullable(),
  children: z.array(publicChildCategorySchema),
});

export const publicListingResponseSchema = z.object({
  category: publicListingCategorySchema.nullable(),
  aggregateRating: z.object({
    ratingAvg: z.number().min(0).max(5),
    ratingCount: z.number().int().min(0),
  }),
  items: z.array(publicExperienceCardSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1).max(48),
  relatedCategories: z.array(publicChildCategorySchema),
  faqItems: z.array(publicFaqItemSchema),
});

export type PublicListingResponse = z.infer<typeof publicListingResponseSchema>;

export const publicExperienceDetailResponseSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  shortDescription: z.string(),
  description: z.string(),
  basePricePaise: z.number().int().min(0),
  compareAtPricePaise: z.number().int().min(0).nullable(),
  badge: z.enum(EXPERIENCE_BADGES),
  locationLabel: z.string(),
  durationMinutes: z.number().int().min(1),
  effectiveMinLeadHours: z.number().int().min(0),
  ratingAvg: z.number().min(0).max(5),
  ratingCount: z.number().int().min(0),
  seoTitle: z.string().nullable(),
  seoDescription: z.string().nullable(),
  customisationFields: customisationFieldsSchema,
  categories: z.array(publicChildCategorySchema),
  images: z.array(
    z.object({
      id: z.string().uuid(),
      url: z.string(),
      thumbUrl: z.string().nullable(),
      altText: z.string().nullable(),
    }),
  ),
  packages: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      pricePaise: z.number().int().min(0),
      inclusions: z.array(z.string()),
    }),
  ),
  addons: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      description: z.string().nullable(),
      pricePaise: z.number().int().min(0),
      imageUrl: z.string().nullable(),
    }),
  ),
  faqs: z.array(publicFaqItemSchema),
  reviews: z.array(publicReviewSchema).max(10),
  goodToKnow: z.object({
    cancellationSummary: z.string(),
    whatsappNumber: z.string(),
  }),
});

export type PublicExperienceDetailResponse = z.infer<typeof publicExperienceDetailResponseSchema>;

// ============================================================================
// BOOKING SELECTION, CUSTOMISATION VALIDATOR, SLOTS & QUOTE CONTRACTS
// ============================================================================

export function buildCustomisationAnswersSchema(fields: CustomisationField[]) {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const field of fields) {
    let fieldSchema: z.ZodTypeAny;

    if (field.type === 'select' && field.options && field.options.length > 0) {
      const allowed = field.options;
      fieldSchema = z
        .string()
        .trim()
        .refine(
          (val) => (!field.required && val === '') || allowed.includes(val),
          `Select a valid option for ${field.label}`,
        );
    } else if (field.type === 'number') {
      fieldSchema = z
        .string()
        .trim()
        .max(20, `${field.label} is too long`)
        .refine(
          (val) => (!field.required && val === '') || /^\d+(\.\d+)?$/.test(val),
          `${field.label} must be a number`,
        );
    } else {
      fieldSchema = z.string().trim().max(120, `${field.label} must be 120 characters or less`);
    }

    if (field.required) {
      fieldSchema = fieldSchema.refine(
        (val) => typeof val === 'string' && val.trim().length > 0,
        `${field.label} is required`,
      );
    }

    shape[field.key] = field.required ? fieldSchema : fieldSchema.optional().default('');
  }

  return z.object(shape).strict();
}

export const bookingSelectionSchema = z
  .object({
    experienceId: z.string().uuid(),
    packageId: z.string().uuid(),
    addonIds: z.array(z.string().uuid()).default([]),
    slotId: z.string().uuid(),
    pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
    customisationAnswers: z.record(z.string(), z.string()).default({}),
    couponCode: z.string().trim().max(40).optional(),
  })
  .strict();

export type BookingSelection = z.infer<typeof bookingSelectionSchema>;

export const publicSlotItemSchema = z.object({
  id: z.string().uuid(),
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string(),
  endTime: z.string(),
  remaining: z.number().int().min(0),
  isBlocked: z.boolean(),
});

export const publicSlotsResponseSchema = z.object({
  slots: z.array(publicSlotItemSchema),
});

export type PublicSlotItem = z.infer<typeof publicSlotItemSchema>;
export type PublicSlotsResponse = z.infer<typeof publicSlotsResponseSchema>;

export const pricingQuoteRequestSchema = z.object({
  experienceId: z.string().uuid(),
  packageId: z.string().uuid(),
  addonIds: z.array(z.string().uuid()).default([]),
  pincode: z.string().trim().regex(/^\d{6}$/).optional(),
  couponCode: z.string().trim().optional(),
});

export const pricingQuoteResponseSchema = z.object({
  packagePricePaise: z.number().int().min(0),
  addonsTotalPaise: z.number().int().min(0),
  travelChargePaise: z.number().int().min(0),
  discountPaise: z.number().int().min(0),
  totalPaise: z.number().int().min(0),
  advanceDuePaise: z.number().int().min(0),
});

export type PricingQuoteRequest = z.infer<typeof pricingQuoteRequestSchema>;
export type PricingQuoteResponse = z.infer<typeof pricingQuoteResponseSchema>;

// ============================================================================
// LEADS, CMS PAGES & OFFERS
// ============================================================================

function stripControlChars(val: string): string {
  // eslint-disable-next-line no-control-regex
  return val.replace(/[\x00-\x1F\x7F]/g, '');
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/[\s\-()]/g, '');
  if (digits.startsWith('+91')) return digits.slice(3);
  if (digits.startsWith('91') && digits.length === 12) return digits.slice(2);
  return digits;
}

export const leadCreateSchema = z
  .object({
    name: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(2, 'Enter your name').max(100)),
    phone: z
      .string()
      .transform((val) => normalizeIndianPhone(stripControlChars(val)))
      .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number')),
    email: z
      .string()
      .transform((val) => stripControlChars(val).trim().toLowerCase())
      .refine((val) => val === '' || z.string().email().safeParse(val).success, 'Enter a valid email')
      .optional(),
    message: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().trim().min(10, 'Message must be at least 10 characters').max(2000)),
    website: z.string().max(200).optional(), // Hidden honeypot field
  })
  .strict();

export type LeadCreateInput = z.infer<typeof leadCreateSchema>;

export const publicCmsPageResponseSchema = z.object({
  slug: z.string(),
  title: z.string(),
  content: z.string(),
  updatedAt: z.string(),
});

export type PublicCmsPageResponse = z.infer<typeof publicCmsPageResponseSchema>;

export const publicOfferSchema = z.object({
  code: z.string(),
  discountType: z.enum(['PERCENT', 'FLAT']),
  value: z.number().int().min(0),
  maxDiscountPaise: z.number().int().min(0).nullable(),
  minOrderPaise: z.number().int().min(0),
  expiresAt: z.string().nullable(),
});

export const publicOffersResponseSchema = z.object({
  offers: z.array(publicOfferSchema),
});

export type PublicOffer = z.infer<typeof publicOfferSchema>;
export type PublicOffersResponse = z.infer<typeof publicOffersResponseSchema>;
