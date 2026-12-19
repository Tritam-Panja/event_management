import {
  publicCmsPageResponseSchema,
  publicSettingsSchema,
  type LeadCreateInput,
  type PublicCmsPageResponse,
  type PublicSettings,
} from '@celebration/shared';
import { prisma } from '../../lib/db.js';
import { NotFoundError } from '../../lib/errors.js';

export const PUBLIC_SETTINGS_ALLOWLIST = [
  'site_name',
  'whatsapp_number',
  'support_phone',
  'why_choose_us',
  'trust_stats',
  'social_links',
  'faq_items',
  'cancellation_summary',
] as const;

function sanitizeSocialLinks(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const safe: Record<string, string> = {};
  for (const key of ['instagram', 'facebook', 'youtube']) {
    const val = typeof obj[key] === 'string' ? obj[key].trim() : '';
    safe[key] = val.startsWith('https://') ? val : '';
  }
  return safe;
}

export async function getPublicSettings(): Promise<PublicSettings> {
  const rows = await prisma.setting.findMany({
    where: { key: { in: [...PUBLIC_SETTINGS_ALLOWLIST] } },
    select: { key: true, value: true },
  });

  const byKey = new Map(rows.map((r) => [r.key, r.value]));

  return publicSettingsSchema.parse({
    siteName: typeof byKey.get('site_name') === 'string' ? byKey.get('site_name') : 'Celebration Mumbai',
    whatsappNumber:
      typeof byKey.get('whatsapp_number') === 'string' ? byKey.get('whatsapp_number') : '',
    supportPhone:
      typeof byKey.get('support_phone') === 'string' ? byKey.get('support_phone') : '',
    whyChooseUs: Array.isArray(byKey.get('why_choose_us')) ? byKey.get('why_choose_us') : [],
    trustStats: byKey.get('trust_stats') ?? {},
    socialLinks: sanitizeSocialLinks(byKey.get('social_links')),
    faqItems: Array.isArray(byKey.get('faq_items')) ? byKey.get('faq_items') : [],
    cancellationSummary:
      typeof byKey.get('cancellation_summary') === 'string'
        ? byKey.get('cancellation_summary')
        : '',
  });
}

export async function getEffectiveDefaultLeadHours(): Promise<number> {
  const row = await prisma.setting.findUnique({
    where: { key: 'min_lead_hours' },
    select: { value: true },
  });
  return typeof row?.value === 'number' && row.value >= 0 ? Math.floor(row.value) : 6;
}

export async function getPublicCmsPage(slug: string): Promise<PublicCmsPageResponse> {
  const page = await prisma.cmsPage.findUnique({
    where: { slug },
    select: { slug: true, title: true, content: true, updatedAt: true },
  });
  if (!page) {
    throw new NotFoundError('Page not found');
  }
  return publicCmsPageResponseSchema.parse({
    slug: page.slug,
    title: page.title,
    content: page.content,
    updatedAt: page.updatedAt.toISOString(),
  });
}

export async function submitContactLead(input: LeadCreateInput): Promise<{ received: true }> {
  // Silent honeypot drop: return generic success without inserting
  if (input.website && input.website.trim().length > 0) {
    return { received: true };
  }

  await prisma.lead.create({
    data: {
      name: input.name,
      phone: input.phone,
      email: input.email && input.email.length > 0 ? input.email : null,
      message: input.message,
      source: 'contact',
      status: 'NEW',
    },
  });

  return { received: true };
}
