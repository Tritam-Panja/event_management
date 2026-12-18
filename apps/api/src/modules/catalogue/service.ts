import {
  hasPermission,
  PERMISSIONS,
  type AuthUser,
  type CategoryCreateInput,
  type CategoryUpdateInput,
  type ExperienceCreateInput,
  type ExperienceUpdateInput,
} from '@celebration/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { writeAudit } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors.js';
import { assertUploadFileExists, deleteUploadFiles } from './upload.js';

function requirePerm(actor: AuthUser, permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) {
  if (!hasPermission(actor.role, permission)) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
}

export function slugify(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'item';
}

function isUniqueConstraintError(err: unknown, field: string): boolean {
  const prismaErr = err as { code?: string; meta?: { target?: string[] } } | null;
  if (!prismaErr || prismaErr.code !== 'P2002') return false;
  const target = prismaErr.meta?.target;
  return !target || target.includes(field);
}

async function getDefaultCityId(): Promise<string> {
  const mumbai = await prisma.city.findUnique({ where: { slug: 'mumbai' } });
  if (!mumbai) {
    throw new NotFoundError('Default city (Mumbai) not found');
  }
  return mumbai.id;
}

// ============================================================================
// CATEGORIES
// ============================================================================

export async function listCategories(
  actor: AuthUser,
  query: { page: number; limit: number },
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);
  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    prisma.category.findMany({
      orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      skip,
      take: query.limit,
    }),
    prisma.category.count(),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function createCategory(actor: AuthUser, input: CategoryCreateInput) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  await assertUploadFileExists(input.imageUrl);
  await assertUploadFileExists(input.iconUrl);

  const cityId = await getDefaultCityId();

  if (input.parentId) {
    const parent = await prisma.category.findUnique({ where: { id: input.parentId } });
    if (!parent) {
      throw new NotFoundError('Parent category not found');
    }
    if (parent.parentId !== null) {
      throw new ValidationError('Categories support a maximum of two levels');
    }
  }

  const baseSlug = input.slug ?? slugify(input.name);
  let created = null;

  for (let attempt = 0; attempt < 5; attempt++) {
    const candidateSlug = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`;
    try {
      created = await prisma.category.create({
        data: {
          cityId,
          parentId: input.parentId ?? null,
          name: input.name,
          slug: candidateSlug,
          description: input.description ?? null,
          imageUrl: input.imageUrl ?? null,
          iconUrl: input.iconUrl ?? null,
          seoTitle: input.seoTitle ?? null,
          seoDescription: input.seoDescription ?? null,
          showOnHome: input.showOnHome ?? false,
          homeSortOrder: input.homeSortOrder ?? 0,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
        },
      });
      break;
    } catch (err) {
      if (isUniqueConstraintError(err, 'slug') && !input.slug && attempt < 4) {
        continue;
      }
      if (isUniqueConstraintError(err, 'slug')) {
        throw new ConflictError('Category slug is already in use');
      }
      throw err;
    }
  }

  if (!created) {
    throw new ConflictError('Unable to allocate unique category slug');
  }

  await writeAudit(actor.id, 'catalogue.category.create', 'category', created.id, {
    before: null,
    after: created,
  });

  return created;
}

export async function updateCategory(actor: AuthUser, id: string, input: CategoryUpdateInput) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError('Category not found');
  }

  if (input.parentId !== undefined && input.parentId !== null) {
    if (input.parentId === id) {
      throw new ValidationError('A category cannot be its own parent');
    }
    const parent = await prisma.category.findUnique({ where: { id: input.parentId } });
    if (!parent) {
      throw new NotFoundError('Parent category not found');
    }
    if (parent.parentId !== null) {
      throw new ValidationError('Categories support a maximum of two levels');
    }
    const childCount = await prisma.category.count({ where: { parentId: id } });
    if (childCount > 0) {
      throw new ValidationError('Cannot nest a category that already has child categories');
    }
  }

  await assertUploadFileExists(input.imageUrl);
  await assertUploadFileExists(input.iconUrl);

  try {
    const updated = await prisma.category.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
        ...(input.iconUrl !== undefined ? { iconUrl: input.iconUrl } : {}),
        ...(input.seoTitle !== undefined ? { seoTitle: input.seoTitle } : {}),
        ...(input.seoDescription !== undefined ? { seoDescription: input.seoDescription } : {}),
        ...(input.showOnHome !== undefined ? { showOnHome: input.showOnHome } : {}),
        ...(input.homeSortOrder !== undefined ? { homeSortOrder: input.homeSortOrder } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    await writeAudit(actor.id, 'catalogue.category.update', 'category', id, {
      before: existing,
      after: updated,
    });

    return updated;
  } catch (err) {
    if (isUniqueConstraintError(err, 'slug')) {
      throw new ConflictError('Category slug is already in use');
    }
    throw err;
  }
}

export async function reorderCategories(actor: AuthUser, orderedIds: string[]) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const before = await prisma.category.findMany({
    where: { id: { in: orderedIds } },
    select: { id: true, sortOrder: true },
  });

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.category.update({
        where: { id },
        data: { sortOrder: index + 1 },
      }),
    ),
  );

  await writeAudit(actor.id, 'catalogue.category.reorder', 'category', 'batch', {
    before,
    after: orderedIds.map((id, index) => ({ id, sortOrder: index + 1 })),
  });
}

// ============================================================================
// EXPERIENCES
// ============================================================================

export async function listExperiences(
  actor: AuthUser,
  query: {
    page: number;
    limit: number;
    search?: string;
    categoryId?: string;
    badge?: 'NONE' | 'HOT_SELLER' | 'EXCLUSIVE';
    isActive?: boolean;
  },
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);
  const skip = (query.page - 1) * query.limit;

  const where: Prisma.ExperienceWhereInput = {
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: 'insensitive' } },
            { slug: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(query.badge ? { badge: query.badge } : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.categoryId
      ? { categories: { some: { categoryId: query.categoryId } } }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.experience.findMany({
      where,
      include: {
        categories: { include: { category: { select: { id: true, name: true } } } },
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
      },
      orderBy: [{ createdAt: 'desc' }],
      skip,
      take: query.limit,
    }),
    prisma.experience.count({ where }),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function getExperienceDetail(actor: AuthUser, id: string) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const experience = await prisma.experience.findUnique({
    where: { id },
    include: {
      categories: { include: { category: true } },
      images: { orderBy: { sortOrder: 'asc' } },
      faqs: { orderBy: { sortOrder: 'asc' } },
      packages: { orderBy: { sortOrder: 'asc' } },
      addons: { include: { addon: true } },
    },
  });

  if (!experience) {
    throw new NotFoundError('Experience not found');
  }

  return experience;
}

export async function createExperience(actor: AuthUser, input: ExperienceCreateInput) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_PRICE);

  const categoryCount = await prisma.category.count({
    where: { id: { in: input.categoryIds } },
  });
  if (categoryCount !== new Set(input.categoryIds).size) {
    throw new ValidationError('One or more selected categories do not exist');
  }

  const baseSlug = input.slug ?? slugify(input.title);
  let created = null;

  for (let attempt = 0; attempt < 5; attempt++) {
    const candidateSlug = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`;
    try {
      created = await prisma.experience.create({
        data: {
          title: input.title,
          slug: candidateSlug,
          shortDescription: input.shortDescription,
          description: input.description,
          basePricePaise: input.basePricePaise,
          compareAtPricePaise: input.compareAtPricePaise ?? null,
          badge: input.badge,
          locationLabel: input.locationLabel,
          durationMinutes: input.durationMinutes,
          minLeadHours: input.minLeadHours ?? null,
          customisationFields: input.customisationFields as Prisma.InputJsonValue,
          seoTitle: input.seoTitle ?? null,
          seoDescription: input.seoDescription ?? null,
          isFeatured: input.isFeatured,
          isActive: input.isActive,
          categories: {
            create: [...new Set(input.categoryIds)].map((categoryId) => ({ categoryId })),
          },
        },
      });
      break;
    } catch (err) {
      if (isUniqueConstraintError(err, 'slug') && !input.slug && attempt < 4) {
        continue;
      }
      if (isUniqueConstraintError(err, 'slug')) {
        throw new ConflictError('Experience slug is already in use');
      }
      throw err;
    }
  }

  if (!created) {
    throw new ConflictError('Unable to allocate unique experience slug');
  }

  await writeAudit(actor.id, 'catalogue.experience.create', 'experience', created.id, {
    before: null,
    after: created,
  });

  return created;
}

export async function updateExperience(actor: AuthUser, id: string, input: ExperienceUpdateInput) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  if (input.basePricePaise !== undefined || input.compareAtPricePaise !== undefined) {
    requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_PRICE);
  }

  const existing = await prisma.experience.findUnique({
    where: { id },
    include: { categories: { select: { categoryId: true } } },
  });
  if (!existing) {
    throw new NotFoundError('Experience not found');
  }

  if (existing.updatedAt.getTime() !== new Date(input.updatedAt).getTime()) {
    throw new ConflictError('This experience was changed by someone else. Reload and try again.');
  }

  if (input.categoryIds) {
    const categoryCount = await prisma.category.count({
      where: { id: { in: input.categoryIds } },
    });
    if (categoryCount !== new Set(input.categoryIds).size) {
      throw new ValidationError('One or more selected categories do not exist');
    }
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      if (input.categoryIds) {
        await tx.experienceCategory.deleteMany({ where: { experienceId: id } });
        await tx.experienceCategory.createMany({
          data: [...new Set(input.categoryIds)].map((categoryId) => ({
            experienceId: id,
            categoryId,
          })),
        });
      }

      return tx.experience.update({
        where: { id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.shortDescription !== undefined
            ? { shortDescription: input.shortDescription }
            : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.basePricePaise !== undefined
            ? { basePricePaise: input.basePricePaise }
            : {}),
          ...(input.compareAtPricePaise !== undefined
            ? { compareAtPricePaise: input.compareAtPricePaise }
            : {}),
          ...(input.badge !== undefined ? { badge: input.badge } : {}),
          ...(input.locationLabel !== undefined ? { locationLabel: input.locationLabel } : {}),
          ...(input.durationMinutes !== undefined
            ? { durationMinutes: input.durationMinutes }
            : {}),
          ...(input.minLeadHours !== undefined ? { minLeadHours: input.minLeadHours } : {}),
          ...(input.customisationFields !== undefined
            ? { customisationFields: input.customisationFields as Prisma.InputJsonValue }
            : {}),
          ...(input.seoTitle !== undefined ? { seoTitle: input.seoTitle } : {}),
          ...(input.seoDescription !== undefined
            ? { seoDescription: input.seoDescription }
            : {}),
          ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    });

    await writeAudit(actor.id, 'catalogue.experience.update', 'experience', id, {
      before: existing,
      after: updated,
    });

    return updated;
  } catch (err) {
    if (isUniqueConstraintError(err, 'slug')) {
      throw new ConflictError('Experience slug is already in use');
    }
    throw err;
  }
}

// ============================================================================
// EXPERIENCE IMAGES
// ============================================================================

export async function addExperienceImage(
  actor: AuthUser,
  experienceId: string,
  input: { url: string; thumbUrl?: string | null; altText?: string | null },
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const exp = await prisma.experience.findUnique({ where: { id: experienceId } });
  if (!exp) throw new NotFoundError('Experience not found');

  await assertUploadFileExists(input.url);
  await assertUploadFileExists(input.thumbUrl);

  const maxSort = await prisma.experienceImage.aggregate({
    where: { experienceId },
    _max: { sortOrder: true },
  });

  const created = await prisma.experienceImage.create({
    data: {
      experienceId,
      url: input.url,
      thumbUrl: input.thumbUrl ?? null,
      altText: input.altText ?? null,
      sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
    },
  });

  await writeAudit(actor.id, 'catalogue.image.create', 'experience_image', created.id, {
    before: null,
    after: created,
  });

  return created;
}

export async function reorderExperienceImages(
  actor: AuthUser,
  experienceId: string,
  orderedIds: string[],
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const before = await prisma.experienceImage.findMany({
    where: { experienceId },
    select: { id: true, sortOrder: true },
  });

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.experienceImage.updateMany({
        where: { id, experienceId },
        data: { sortOrder: index + 1 },
      }),
    ),
  );

  await writeAudit(actor.id, 'catalogue.image.reorder', 'experience_image', experienceId, {
    before,
    after: orderedIds.map((id, index) => ({ id, sortOrder: index + 1 })),
  });
}

export async function deleteExperienceImage(
  actor: AuthUser,
  experienceId: string,
  imageId: string,
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const existing = await prisma.experienceImage.findFirst({
    where: { id: imageId, experienceId },
  });
  if (!existing) throw new NotFoundError('Image not found');

  await prisma.experienceImage.delete({ where: { id: imageId } });

  await writeAudit(actor.id, 'catalogue.image.delete', 'experience_image', imageId, {
    before: existing,
    after: null,
  });

  // Delete files from disk only after DB commit succeeds
  await deleteUploadFiles([existing.url, existing.thumbUrl]);
}

// ============================================================================
// EXPERIENCE FAQS
// ============================================================================

export async function createExperienceFaq(
  actor: AuthUser,
  experienceId: string,
  input: { question: string; answer: string },
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const exp = await prisma.experience.findUnique({ where: { id: experienceId } });
  if (!exp) throw new NotFoundError('Experience not found');

  const maxSort = await prisma.experienceFaq.aggregate({
    where: { experienceId },
    _max: { sortOrder: true },
  });

  const created = await prisma.experienceFaq.create({
    data: {
      experienceId,
      question: input.question,
      answer: input.answer,
      sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
    },
  });

  await writeAudit(actor.id, 'catalogue.faq.create', 'experience_faq', created.id, {
    before: null,
    after: created,
  });

  return created;
}

export async function updateExperienceFaq(
  actor: AuthUser,
  experienceId: string,
  faqId: string,
  input: { question?: string; answer?: string },
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const existing = await prisma.experienceFaq.findFirst({
    where: { id: faqId, experienceId },
  });
  if (!existing) throw new NotFoundError('FAQ not found');

  const updated = await prisma.experienceFaq.update({
    where: { id: faqId },
    data: {
      ...(input.question !== undefined ? { question: input.question } : {}),
      ...(input.answer !== undefined ? { answer: input.answer } : {}),
    },
  });

  await writeAudit(actor.id, 'catalogue.faq.update', 'experience_faq', faqId, {
    before: existing,
    after: updated,
  });

  return updated;
}

export async function reorderExperienceFaqs(
  actor: AuthUser,
  experienceId: string,
  orderedIds: string[],
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const before = await prisma.experienceFaq.findMany({
    where: { experienceId },
    select: { id: true, sortOrder: true },
  });

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.experienceFaq.updateMany({
        where: { id, experienceId },
        data: { sortOrder: index + 1 },
      }),
    ),
  );

  await writeAudit(actor.id, 'catalogue.faq.reorder', 'experience_faq', experienceId, {
    before,
    after: orderedIds.map((id, index) => ({ id, sortOrder: index + 1 })),
  });
}

export async function deleteExperienceFaq(actor: AuthUser, experienceId: string, faqId: string) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const existing = await prisma.experienceFaq.findFirst({
    where: { id: faqId, experienceId },
  });
  if (!existing) throw new NotFoundError('FAQ not found');

  await prisma.experienceFaq.delete({ where: { id: faqId } });

  await writeAudit(actor.id, 'catalogue.faq.delete', 'experience_faq', faqId, {
    before: existing,
    after: null,
  });
}

// ============================================================================
// PACKAGES
// ============================================================================

export async function createPackage(
  actor: AuthUser,
  experienceId: string,
  input: { name: string; pricePaise: number; inclusions: string[]; isActive?: boolean },
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_PRICE);

  const exp = await prisma.experience.findUnique({ where: { id: experienceId } });
  if (!exp) throw new NotFoundError('Experience not found');

  const maxSort = await prisma.package.aggregate({
    where: { experienceId },
    _max: { sortOrder: true },
  });

  const created = await prisma.package.create({
    data: {
      experienceId,
      name: input.name,
      pricePaise: input.pricePaise,
      inclusions: input.inclusions,
      sortOrder: (maxSort._max.sortOrder ?? 0) + 1,
      isActive: input.isActive ?? true,
    },
  });

  await writeAudit(actor.id, 'catalogue.package.create', 'package', created.id, {
    before: null,
    after: created,
  });

  return created;
}

export async function updatePackage(
  actor: AuthUser,
  experienceId: string,
  packageId: string,
  input: { name?: string; pricePaise?: number; inclusions?: string[]; isActive?: boolean },
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);
  if (input.pricePaise !== undefined) {
    requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_PRICE);
  }

  const existing = await prisma.package.findFirst({
    where: { id: packageId, experienceId },
  });
  if (!existing) throw new NotFoundError('Package not found');

  const updated = await prisma.package.update({
    where: { id: packageId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.pricePaise !== undefined ? { pricePaise: input.pricePaise } : {}),
      ...(input.inclusions !== undefined ? { inclusions: input.inclusions } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });

  await writeAudit(actor.id, 'catalogue.package.update', 'package', packageId, {
    before: existing,
    after: updated,
  });

  return updated;
}

export async function reorderPackages(
  actor: AuthUser,
  experienceId: string,
  orderedIds: string[],
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const before = await prisma.package.findMany({
    where: { experienceId },
    select: { id: true, sortOrder: true },
  });

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.package.updateMany({
        where: { id, experienceId },
        data: { sortOrder: index + 1 },
      }),
    ),
  );

  await writeAudit(actor.id, 'catalogue.package.reorder', 'package', experienceId, {
    before,
    after: orderedIds.map((id, index) => ({ id, sortOrder: index + 1 })),
  });
}

// ============================================================================
// ADD-ONS & EXPERIENCE-ADDON LINKS
// ============================================================================

export async function listAddons(actor: AuthUser, query: { page: number; limit: number }) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);
  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    prisma.addon.findMany({
      orderBy: [{ name: 'asc' }],
      skip,
      take: query.limit,
    }),
    prisma.addon.count(),
  ]);

  return { items, total, page: query.page, limit: query.limit };
}

export async function createAddon(
  actor: AuthUser,
  input: {
    name: string;
    description?: string | null;
    pricePaise: number;
    imageUrl?: string | null;
    isActive?: boolean;
  },
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_PRICE);
  await assertUploadFileExists(input.imageUrl);

  const created = await prisma.addon.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      pricePaise: input.pricePaise,
      imageUrl: input.imageUrl ?? null,
      isActive: input.isActive ?? true,
    },
  });

  await writeAudit(actor.id, 'catalogue.addon.create', 'addon', created.id, {
    before: null,
    after: created,
  });

  return created;
}

export async function updateAddon(
  actor: AuthUser,
  id: string,
  input: {
    name?: string;
    description?: string | null;
    pricePaise?: number;
    imageUrl?: string | null;
    isActive?: boolean;
  },
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);
  if (input.pricePaise !== undefined) {
    requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_PRICE);
  }

  const existing = await prisma.addon.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError('Add-on not found');

  await assertUploadFileExists(input.imageUrl);

  const updated = await prisma.addon.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.pricePaise !== undefined ? { pricePaise: input.pricePaise } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });

  await writeAudit(actor.id, 'catalogue.addon.update', 'addon', id, {
    before: existing,
    after: updated,
  });

  return updated;
}

export async function syncExperienceAddons(
  actor: AuthUser,
  experienceId: string,
  addonIds: string[],
) {
  requirePerm(actor, PERMISSIONS.CATALOGUE_EDIT_TEXT);

  const exp = await prisma.experience.findUnique({ where: { id: experienceId } });
  if (!exp) throw new NotFoundError('Experience not found');

  const uniqueIds = [...new Set(addonIds)];
  if (uniqueIds.length > 0) {
    const count = await prisma.addon.count({ where: { id: { in: uniqueIds } } });
    if (count !== uniqueIds.length) {
      throw new ValidationError('One or more selected add-ons do not exist');
    }
  }

  const before = await prisma.experienceAddon.findMany({
    where: { experienceId },
    select: { addonId: true },
  });

  await prisma.$transaction(async (tx) => {
    await tx.experienceAddon.deleteMany({ where: { experienceId } });
    if (uniqueIds.length > 0) {
      await tx.experienceAddon.createMany({
        data: uniqueIds.map((addonId) => ({ experienceId, addonId })),
      });
    }
  });

  await writeAudit(actor.id, 'catalogue.experience_addons.sync', 'experience', experienceId, {
    before: before.map((b) => b.addonId),
    after: uniqueIds,
  });

  return uniqueIds;
}
