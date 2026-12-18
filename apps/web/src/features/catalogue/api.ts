import type {
  CategoryCreateInput,
  CategoryUpdateInput,
  CustomisationField,
  ExperienceBadge,
  ExperienceCreateInput,
  ExperienceUpdateInput,
} from '@celebration/shared';
import { apiFetch } from '@/api/client';

export interface CategoryItem {
  id: string;
  cityId: string;
  parentId: string | null;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  iconUrl: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  showOnHome: boolean;
  homeSortOrder: number;
  sortOrder: number;
  isActive: boolean;
}

export interface AddonItem {
  id: string;
  name: string;
  description: string | null;
  pricePaise: number;
  imageUrl: string | null;
  isActive: boolean;
}

export interface ExperienceImageItem {
  id: string;
  url: string;
  thumbUrl: string | null;
  altText: string | null;
  sortOrder: number;
}

export interface ExperienceFaqItem {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
}

export interface PackageItem {
  id: string;
  name: string;
  pricePaise: number;
  inclusions: string[];
  sortOrder: number;
  isActive: boolean;
}

export interface ExperienceListItem {
  id: string;
  title: string;
  slug: string;
  basePricePaise: number;
  compareAtPricePaise: number | null;
  badge: ExperienceBadge;
  isFeatured: boolean;
  isActive: boolean;
  updatedAt: string;
  categories: { category: { id: string; name: string } }[];
  images: { url: string; thumbUrl: string | null }[];
}

export interface ExperienceDetail {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  basePricePaise: number;
  compareAtPricePaise: number | null;
  badge: ExperienceBadge;
  locationLabel: string;
  durationMinutes: number;
  minLeadHours: number | null;
  customisationFields: CustomisationField[];
  seoTitle: string | null;
  seoDescription: string | null;
  isFeatured: boolean;
  isActive: boolean;
  updatedAt: string;
  categories: { categoryId: string; category: CategoryItem }[];
  images: ExperienceImageItem[];
  faqs: ExperienceFaqItem[];
  packages: PackageItem[];
  addons: { addonId: string; addon: AddonItem }[];
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export const catalogueApi = {
  listCategories: (page = 1, limit = 100) =>
    apiFetch<PaginatedResult<CategoryItem>>(
      `/api/admin/catalogue/categories?page=${page}&limit=${limit}`,
    ),
  createCategory: (input: CategoryCreateInput) =>
    apiFetch<CategoryItem>('/api/admin/catalogue/categories', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateCategory: (id: string, input: CategoryUpdateInput) =>
    apiFetch<CategoryItem>(`/api/admin/catalogue/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  reorderCategories: (orderedIds: string[]) =>
    apiFetch<{ reordered: true }>('/api/admin/catalogue/categories/reorder', {
      method: 'PUT',
      body: JSON.stringify({ orderedIds }),
    }),

  listExperiences: (params: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    badge?: string;
    isActive?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.search) qs.set('search', params.search);
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    if (params.badge) qs.set('badge', params.badge);
    if (params.isActive) qs.set('isActive', params.isActive);
    return apiFetch<PaginatedResult<ExperienceListItem>>(
      `/api/admin/catalogue/experiences?${qs.toString()}`,
    );
  },
  getExperience: (id: string) =>
    apiFetch<ExperienceDetail>(`/api/admin/catalogue/experiences/${id}`),
  createExperience: (input: ExperienceCreateInput) =>
    apiFetch<{ id: string }>('/api/admin/catalogue/experiences', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateExperience: (id: string, input: ExperienceUpdateInput) =>
    apiFetch<ExperienceDetail>(`/api/admin/catalogue/experiences/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  addImage: (experienceId: string, input: { url: string; thumbUrl?: string | null; altText?: string | null }) =>
    apiFetch<ExperienceImageItem>(`/api/admin/catalogue/experiences/${experienceId}/images`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  reorderImages: (experienceId: string, orderedIds: string[]) =>
    apiFetch<{ reordered: true }>(`/api/admin/catalogue/experiences/${experienceId}/images/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ orderedIds }),
    }),
  deleteImage: (experienceId: string, imageId: string) =>
    apiFetch<{ deleted: true }>(`/api/admin/catalogue/experiences/${experienceId}/images/${imageId}`, {
      method: 'DELETE',
    }),

  createFaq: (experienceId: string, input: { question: string; answer: string }) =>
    apiFetch<ExperienceFaqItem>(`/api/admin/catalogue/experiences/${experienceId}/faqs`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateFaq: (experienceId: string, faqId: string, input: { question?: string; answer?: string }) =>
    apiFetch<ExperienceFaqItem>(`/api/admin/catalogue/experiences/${experienceId}/faqs/${faqId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  reorderFaqs: (experienceId: string, orderedIds: string[]) =>
    apiFetch<{ reordered: true }>(`/api/admin/catalogue/experiences/${experienceId}/faqs/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ orderedIds }),
    }),
  deleteFaq: (experienceId: string, faqId: string) =>
    apiFetch<{ deleted: true }>(`/api/admin/catalogue/experiences/${experienceId}/faqs/${faqId}`, {
      method: 'DELETE',
    }),

  createPackage: (
    experienceId: string,
    input: { name: string; pricePaise: number; inclusions: string[]; isActive?: boolean },
  ) =>
    apiFetch<PackageItem>(`/api/admin/catalogue/experiences/${experienceId}/packages`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updatePackage: (
    experienceId: string,
    packageId: string,
    input: { name?: string; pricePaise?: number; inclusions?: string[]; isActive?: boolean },
  ) =>
    apiFetch<PackageItem>(
      `/api/admin/catalogue/experiences/${experienceId}/packages/${packageId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    ),
  reorderPackages: (experienceId: string, orderedIds: string[]) =>
    apiFetch<{ reordered: true }>(
      `/api/admin/catalogue/experiences/${experienceId}/packages/reorder`,
      {
        method: 'PUT',
        body: JSON.stringify({ orderedIds }),
      },
    ),

  listAddons: (page = 1, limit = 100) =>
    apiFetch<PaginatedResult<AddonItem>>(`/api/admin/catalogue/addons?page=${page}&limit=${limit}`),
  createAddon: (input: {
    name: string;
    description?: string | null;
    pricePaise: number;
    imageUrl?: string | null;
    isActive?: boolean;
  }) =>
    apiFetch<AddonItem>('/api/admin/catalogue/addons', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateAddon: (
    id: string,
    input: {
      name?: string;
      description?: string | null;
      pricePaise?: number;
      imageUrl?: string | null;
      isActive?: boolean;
    },
  ) =>
    apiFetch<AddonItem>(`/api/admin/catalogue/addons/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  syncExperienceAddons: (experienceId: string, addonIds: string[]) =>
    apiFetch<{ addonIds: string[] }>(`/api/admin/catalogue/experiences/${experienceId}/addons`, {
      method: 'PUT',
      body: JSON.stringify({ addonIds }),
    }),
};
