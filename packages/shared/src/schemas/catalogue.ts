import { z } from 'zod';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../constants.js';

export const UPLOAD_URL_REGEX =
  /^\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(-thumb)?\.webp$/i;

export const uploadUrlSchema = z
  .string()
  .trim()
  .regex(UPLOAD_URL_REGEX, 'Image URL must be a valid /uploads/<uuid>.webp path');

export const paiseSchema = z.number().int().min(0, 'Amount must be 0 or greater');

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase letters, numbers, and hyphens');

export const EXPERIENCE_BADGES = ['NONE', 'HOT_SELLER', 'EXCLUSIVE'] as const;
export type ExperienceBadge = (typeof EXPERIENCE_BADGES)[number];

export const CUSTOMISATION_FIELD_TYPES = ['text', 'number', 'select', 'colour'] as const;
export type CustomisationFieldType = (typeof CUSTOMISATION_FIELD_TYPES)[number];

export const customisationFieldSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[a-z0-9_]+$/, 'Key must be lowercase alphanumeric/underscore'),
    label: z.string().trim().min(1).max(60),
    type: z.enum(CUSTOMISATION_FIELD_TYPES),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  })
  .strict()
  .superRefine((field, ctx) => {
    if (field.type === 'select' && (!field.options || field.options.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Select fields must include at least one option',
        path: ['options'],
      });
    }
  });

export type CustomisationField = z.infer<typeof customisationFieldSchema>;

export const customisationFieldsSchema = z.array(customisationFieldSchema).max(10);

export const reorderIdsSchema = z
  .object({
    orderedIds: z.array(z.string().uuid()).min(1),
  })
  .strict();

export const paginationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  })
  .strict();

// ============================================================================
// CATEGORIES
// ============================================================================

export const categoryCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    slug: slugSchema.optional(),
    parentId: z.string().uuid().nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    imageUrl: uploadUrlSchema.nullable().optional(),
    iconUrl: uploadUrlSchema.nullable().optional(),
    seoTitle: z.string().trim().max(160).nullable().optional(),
    seoDescription: z.string().trim().max(320).nullable().optional(),
    showOnHome: z.boolean().optional(),
    homeSortOrder: z.number().int().min(0).optional(),
    sortOrder: z.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const categoryUpdateSchema = categoryCreateSchema.partial().strict();

export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;

// ============================================================================
// EXPERIENCES
// ============================================================================

export const experienceListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    search: z.string().trim().max(100).optional(),
    categoryId: z.string().uuid().optional(),
    badge: z.enum(EXPERIENCE_BADGES).optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  })
  .strict();

export const experienceCreateSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    slug: slugSchema.optional(),
    shortDescription: z.string().trim().min(10).max(300),
    description: z.string().trim().min(10).max(10000),
    basePricePaise: paiseSchema,
    compareAtPricePaise: paiseSchema.nullable().optional(),
    badge: z.enum(EXPERIENCE_BADGES).default('NONE'),
    locationLabel: z.string().trim().min(2).max(100).default('At your location'),
    durationMinutes: z.number().int().min(15).max(1440),
    minLeadHours: z.number().int().min(0).max(720).nullable().optional(),
    customisationFields: customisationFieldsSchema.default([]),
    seoTitle: z.string().trim().max(160).nullable().optional(),
    seoDescription: z.string().trim().max(320).nullable().optional(),
    isFeatured: z.boolean().default(false),
    isActive: z.boolean().default(true),
    categoryIds: z.array(z.string().uuid()).min(1, 'Select at least one category'),
  })
  .strict();

export const experienceUpdateSchema = z
  .object({
    updatedAt: z.string().datetime(),
    title: z.string().trim().min(3).max(160).optional(),
    slug: slugSchema.optional(),
    shortDescription: z.string().trim().min(10).max(300).optional(),
    description: z.string().trim().min(10).max(10000).optional(),
    basePricePaise: paiseSchema.optional(),
    compareAtPricePaise: paiseSchema.nullable().optional(),
    badge: z.enum(EXPERIENCE_BADGES).optional(),
    locationLabel: z.string().trim().min(2).max(100).optional(),
    durationMinutes: z.number().int().min(15).max(1440).optional(),
    minLeadHours: z.number().int().min(0).max(720).nullable().optional(),
    customisationFields: customisationFieldsSchema.optional(),
    seoTitle: z.string().trim().max(160).nullable().optional(),
    seoDescription: z.string().trim().max(320).nullable().optional(),
    isFeatured: z.boolean().optional(),
    isActive: z.boolean().optional(),
    categoryIds: z.array(z.string().uuid()).min(1).optional(),
  })
  .strict();

export type ExperienceCreateInput = z.infer<typeof experienceCreateSchema>;
export type ExperienceUpdateInput = z.infer<typeof experienceUpdateSchema>;

// ============================================================================
// IMAGES, FAQS, PACKAGES, ADDONS
// ============================================================================

export const experienceImageCreateSchema = z
  .object({
    url: uploadUrlSchema,
    thumbUrl: uploadUrlSchema.nullable().optional(),
    altText: z.string().trim().max(200).nullable().optional(),
  })
  .strict();

export const experienceFaqCreateSchema = z
  .object({
    question: z.string().trim().min(5).max(300),
    answer: z.string().trim().min(5).max(2000),
  })
  .strict();

export const experienceFaqUpdateSchema = experienceFaqCreateSchema.partial().strict();

export const packageCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    pricePaise: paiseSchema,
    inclusions: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
    isActive: z.boolean().optional(),
  })
  .strict();

export const packageUpdateSchema = packageCreateSchema.partial().strict();

export const addonCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(1000).nullable().optional(),
    pricePaise: paiseSchema,
    imageUrl: uploadUrlSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const addonUpdateSchema = addonCreateSchema.partial().strict();

export const experienceAddonsSyncSchema = z
  .object({
    addonIds: z.array(z.string().uuid()),
  })
  .strict();

export const uploadResponseSchema = z.object({
  url: uploadUrlSchema,
  thumbUrl: uploadUrlSchema,
});

export type UploadResponse = z.infer<typeof uploadResponseSchema>;
