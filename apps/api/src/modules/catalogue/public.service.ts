import {
  customisationFieldsSchema,
  publicCategorySchema,
  publicExperienceCardSchema,
  publicExperienceDetailResponseSchema,
  publicListingResponseSchema,
  publicReviewSchema,
  publicSearchResponseSchema,
  type PublicCategory,
  type PublicExperienceCard,
  type PublicExperienceDetailResponse,
  type PublicListingQuery,
  type PublicListingResponse,
  type PublicReview,
  type PublicSearchResponse,
} from '@celebration/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { NotFoundError, ValidationError } from '../../lib/errors.js';
import {
  getEffectiveDefaultLeadHours,
  getPublicSettings,
} from '../content/public.service.js';

export function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

export async function getPublicHomeCatalogue(): Promise<{
  navCategories: PublicCategory[];
  homeCategories: PublicCategory[];
  featuredExperiences: PublicExperienceCard[];
  reviews: PublicReview[];
}> {
  const [topCategories, rawFeatured, rawReviews] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true, parentId: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        iconUrl: true,
        showOnHome: true,
        homeSortOrder: true,
        sortOrder: true,
        children: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
    }),
    prisma.experience.findMany({
      where: { isActive: true, isFeatured: true },
      orderBy: [{ createdAt: 'desc' }],
      take: 8,
      select: {
        id: true,
        title: true,
        slug: true,
        basePricePaise: true,
        compareAtPricePaise: true,
        badge: true,
        locationLabel: true,
        ratingAvg: true,
        ratingCount: true,
        images: {
          orderBy: { sortOrder: 'asc' },
          take: 1,
          select: {
            url: true,
            thumbUrl: true,
          },
        },
      },
    }),
    prisma.review.findMany({
      where: { isVisible: true },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: {
        reviewerName: true,
        rating: true,
        comment: true,
      },
    }),
  ]);

  const navCategories = topCategories.map((c) => publicCategorySchema.parse(c));
  const homeCategories = navCategories
    .filter((c) => c.showOnHome)
    .sort((a, b) => a.homeSortOrder - b.homeSortOrder);

  const featuredExperiences = rawFeatured.map((exp) =>
    publicExperienceCardSchema.parse({
      id: exp.id,
      title: exp.title,
      slug: exp.slug,
      basePricePaise: exp.basePricePaise,
      compareAtPricePaise: exp.compareAtPricePaise,
      badge: exp.badge,
      locationLabel: exp.locationLabel,
      ratingAvg: Number(exp.ratingAvg),
      ratingCount: exp.ratingCount,
      thumbUrl: exp.images[0]?.thumbUrl ?? exp.images[0]?.url ?? null,
    }),
  );

  const reviews = rawReviews.map((r) => publicReviewSchema.parse(r));

  return {
    navCategories,
    homeCategories,
    featuredExperiences,
    reviews,
  };
}

export async function searchPublicCatalogue(query: string): Promise<PublicSearchResponse> {
  const escapedPattern = `%${escapeLikePattern(query)}%`;

  const [categories, experiences] = await Promise.all([
    prisma.$queryRaw<Array<{ id: string; name: string; slug: string }>>`
      SELECT id, name, slug
      FROM categories
      WHERE is_active = true
        AND name ILIKE ${escapedPattern} ESCAPE '\'
      ORDER BY sort_order ASC, name ASC
      LIMIT 5
    `,
    prisma.$queryRaw<
      Array<{
        id: string;
        title: string;
        slug: string;
        basePricePaise: number;
        thumbUrl: string | null;
      }>
    >`
      SELECT
        e.id,
        e.title,
        e.slug,
        e.base_price_paise AS "basePricePaise",
        COALESCE(img.thumb_url, img.url) AS "thumbUrl"
      FROM experiences e
      LEFT JOIN LATERAL (
        SELECT url, thumb_url
        FROM experience_images
        WHERE experience_id = e.id
        ORDER BY sort_order ASC
        LIMIT 1
      ) img ON true
      WHERE e.is_active = true
        AND (
          e.title ILIKE ${escapedPattern} ESCAPE '\'
          OR e.short_description ILIKE ${escapedPattern} ESCAPE '\'
        )
      ORDER BY e.is_featured DESC, e.rating_count DESC
      LIMIT 8
    `,
  ]);

  return publicSearchResponseSchema.parse({
    categories,
    experiences,
  });
}

export async function getPublicListing(
  categorySlug: string | undefined,
  query: PublicListingQuery,
): Promise<PublicListingResponse> {
  let category: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
    parent: { id: string; name: string; slug: string } | null;
    children: { id: string; name: string; slug: string }[];
  } | null = null;

  if (categorySlug) {
    const found = await prisma.category.findFirst({
      where: { slug: categorySlug, isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        seoTitle: true,
        seoDescription: true,
        parent: {
          select: { id: true, name: true, slug: true, isActive: true },
        },
        children: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          select: { id: true, name: true, slug: true },
        },
      },
    });

    if (!found) {
      throw new NotFoundError('Category not found');
    }

    category = {
      id: found.id,
      name: found.name,
      slug: found.slug,
      description: found.description,
      seoTitle: found.seoTitle,
      seoDescription: found.seoDescription,
      parent: found.parent && found.parent.isActive
        ? { id: found.parent.id, name: found.parent.name, slug: found.parent.slug }
        : null,
      children: found.children,
    };
  }

  if (query.childSlug) {
    if (!category) {
      throw new ValidationError('childSlug can only be used within a category');
    }
    const belongs = category.children.some((c) => c.slug === query.childSlug);
    if (!belongs) {
      throw new ValidationError('Selected child category does not belong to this category');
    }
  }

  const scopeCategoryIds = category
    ? [category.id, ...category.children.map((c) => c.id)]
    : null;

  // Weighted aggregate rating across the whole category (ignoring price/rating/child filters)
  const ratingWhere: Prisma.ExperienceWhereInput = {
    isActive: true,
    ...(scopeCategoryIds
      ? { categories: { some: { categoryId: { in: scopeCategoryIds } } } }
      : {}),
  };

  const ratingRows = await prisma.experience.findMany({
    where: ratingWhere,
    select: { ratingAvg: true, ratingCount: true },
  });

  let totalRatingCount = 0;
  let weightedSum = 0;
  for (const r of ratingRows) {
    totalRatingCount += r.ratingCount;
    weightedSum += Number(r.ratingAvg) * r.ratingCount;
  }
  const aggregateRatingAvg =
    totalRatingCount > 0 ? Number((weightedSum / totalRatingCount).toFixed(2)) : 0;

  // Filtered & paginated listing query
  const escapedQ = query.q ? escapeLikePattern(query.q) : undefined;
  const listWhere: Prisma.ExperienceWhereInput = {
    isActive: true,
    ...(escapedQ
      ? {
          OR: [
            { title: { contains: escapedQ, mode: 'insensitive' } },
            { shortDescription: { contains: escapedQ, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(query.childSlug
      ? { categories: { some: { category: { slug: query.childSlug, isActive: true } } } }
      : scopeCategoryIds
        ? { categories: { some: { categoryId: { in: scopeCategoryIds } } } }
        : {}),
    ...(query.minPricePaise !== undefined || query.maxPricePaise !== undefined
      ? {
          basePricePaise: {
            ...(query.minPricePaise !== undefined ? { gte: query.minPricePaise } : {}),
            ...(query.maxPricePaise !== undefined ? { lte: query.maxPricePaise } : {}),
          },
        }
      : {}),
    ...(query.minRating !== undefined ? { ratingAvg: { gte: query.minRating } } : {}),
  };

  const orderBy: Prisma.ExperienceOrderByWithRelationInput[] =
    query.sort === 'price_asc'
      ? [{ basePricePaise: 'asc' }, { id: 'asc' }]
      : query.sort === 'price_desc'
        ? [{ basePricePaise: 'desc' }, { id: 'asc' }]
        : [{ isFeatured: 'desc' }, { ratingAvg: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }];

  const skip = (query.page - 1) * query.limit;

  const [rawItems, total, relatedCategories, settings] = await Promise.all([
    prisma.experience.findMany({
      where: listWhere,
      orderBy,
      skip,
      take: query.limit,
      select: {
        id: true,
        title: true,
        slug: true,
        basePricePaise: true,
        compareAtPricePaise: true,
        badge: true,
        locationLabel: true,
        ratingAvg: true,
        ratingCount: true,
        images: {
          orderBy: { sortOrder: 'asc' },
          take: 1,
          select: { url: true, thumbUrl: true },
        },
      },
    }),
    prisma.experience.count({ where: listWhere }),
    prisma.category.findMany({
      where: {
        isActive: true,
        parentId: null,
        ...(category ? { id: { not: category.id } } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      take: 6,
      select: { id: true, name: true, slug: true },
    }),
    getPublicSettings(),
  ]);

  const items = rawItems.map((exp) =>
    publicExperienceCardSchema.parse({
      id: exp.id,
      title: exp.title,
      slug: exp.slug,
      basePricePaise: exp.basePricePaise,
      compareAtPricePaise: exp.compareAtPricePaise,
      badge: exp.badge,
      locationLabel: exp.locationLabel,
      ratingAvg: Number(exp.ratingAvg),
      ratingCount: exp.ratingCount,
      thumbUrl: exp.images[0]?.thumbUrl ?? exp.images[0]?.url ?? null,
    }),
  );

  return publicListingResponseSchema.parse({
    category,
    aggregateRating: {
      ratingAvg: aggregateRatingAvg,
      ratingCount: totalRatingCount,
    },
    items,
    total,
    page: query.page,
    limit: query.limit,
    relatedCategories,
    faqItems: settings.faqItems,
  });
}

export async function getPublicExperienceBySlug(
  slug: string,
): Promise<PublicExperienceDetailResponse> {
  const [exp, defaultLeadHours, settings] = await Promise.all([
    prisma.experience.findFirst({
      where: { slug, isActive: true },
      select: {
        id: true,
        title: true,
        slug: true,
        shortDescription: true,
        description: true,
        basePricePaise: true,
        compareAtPricePaise: true,
        badge: true,
        locationLabel: true,
        durationMinutes: true,
        minLeadHours: true,
        ratingAvg: true,
        ratingCount: true,
        seoTitle: true,
        seoDescription: true,
        customisationFields: true,
        categories: {
          where: { category: { isActive: true } },
          select: {
            category: {
              select: { id: true, name: true, slug: true },
            },
          },
        },
        images: {
          orderBy: { sortOrder: 'asc' },
          select: { id: true, url: true, thumbUrl: true, altText: true },
        },
        packages: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          select: { id: true, name: true, pricePaise: true, inclusions: true },
        },
        addons: {
          where: { addon: { isActive: true } },
          orderBy: { addon: { name: 'asc' } },
          select: {
            addon: {
              select: {
                id: true,
                name: true,
                description: true,
                pricePaise: true,
                imageUrl: true,
              },
            },
          },
        },
        faqs: {
          orderBy: { sortOrder: 'asc' },
          select: { question: true, answer: true },
        },
        reviews: {
          where: { isVisible: true },
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: { reviewerName: true, rating: true, comment: true },
        },
      },
    }),
    getEffectiveDefaultLeadHours(),
    getPublicSettings(),
  ]);

  if (!exp) {
    throw new NotFoundError('Experience not found');
  }

  const parsedFields = customisationFieldsSchema.safeParse(exp.customisationFields);

  return publicExperienceDetailResponseSchema.parse({
    id: exp.id,
    title: exp.title,
    slug: exp.slug,
    shortDescription: exp.shortDescription,
    description: exp.description,
    basePricePaise: exp.basePricePaise,
    compareAtPricePaise: exp.compareAtPricePaise,
    badge: exp.badge,
    locationLabel: exp.locationLabel,
    durationMinutes: exp.durationMinutes,
    effectiveMinLeadHours: exp.minLeadHours ?? defaultLeadHours,
    ratingAvg: Number(exp.ratingAvg),
    ratingCount: exp.ratingCount,
    seoTitle: exp.seoTitle,
    seoDescription: exp.seoDescription,
    customisationFields: parsedFields.success ? parsedFields.data : [],
    categories: exp.categories.map((c) => c.category),
    images: exp.images,
    packages: exp.packages,
    addons: exp.addons.map((a) => a.addon),
    faqs: exp.faqs,
    reviews: exp.reviews,
    goodToKnow: {
      cancellationSummary: settings.cancellationSummary,
      whatsappNumber: settings.whatsappNumber,
    },
  });
}
