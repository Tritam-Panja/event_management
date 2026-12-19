import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  isNoindexPath,
  PUBLIC_STATIC_PATHS,
  slugSchema,
} from '@celebration/shared';
import { prisma } from '../../lib/db.js';
import { getPublicSettings } from '../content/public.service.js';

const SEO_CACHE_TTL_MS = 60_000;

interface CachedPage {
  html: string;
  etag: string;
  status: number;
  expiresAt: number;
}

const templateCache = new Map<string, string>();
const seoHtmlCache = new Map<string, CachedPage>();
let sitemapCache: { xml: string; expiresAt: number } | null = null;

export function clearSeoCache(): void {
  seoHtmlCache.clear();
  sitemapCache = null;
}

export function clearSeoTemplateCache(): void {
  templateCache.clear();
  clearSeoCache();
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function truncateMetaDescription(text: string, maxLen = 155): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, maxLen - 1).trimEnd()}…`;
}

async function getIndexTemplate(webDistDir: string): Promise<string | null> {
  const resolved = path.resolve(webDistDir);
  const cached = templateCache.get(resolved);
  if (cached) return cached;

  try {
    const html = await fs.readFile(path.join(resolved, 'index.html'), 'utf8');
    templateCache.set(resolved, html);
    return html;
  } catch {
    return null;
  }
}

interface SeoPayload {
  status: number;
  title: string;
  description: string;
  canonicalPath: string;
  ogType: 'website' | 'product';
  imagePath: string | null;
  noindex: boolean;
  jsonLd: unknown[];
}

function buildAbsoluteUrl(appUrl: string, pathOrUrl: string): string {
  if (pathOrUrl.startsWith('https://') || pathOrUrl.startsWith('http://')) {
    return pathOrUrl;
  }
  const base = appUrl.replace(/\/+$/, '');
  const rel = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${rel}`;
}

function renderHeadTags(appUrl: string, siteName: string, seo: SeoPayload): string {
  const canonicalUrl = buildAbsoluteUrl(appUrl, seo.canonicalPath);
  const defaultImage = '/placeholders/cat-birthday-decorations.svg';
  const imageUrl = buildAbsoluteUrl(appUrl, seo.imagePath || defaultImage);

  const lines = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(truncateMetaDescription(seo.description))}" />`,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    ...(seo.noindex ? ['<meta name="robots" content="noindex, nofollow" />'] : []),
    `<meta property="og:site_name" content="${escapeHtml(siteName)}" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta property="og:type" content="${escapeHtml(seo.ogType)}" />`,
    `<meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(truncateMetaDescription(seo.description))}" />`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="og:image" content="${escapeHtml(imageUrl)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(truncateMetaDescription(seo.description))}" />`,
    `<meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`,
    ...seo.jsonLd.map(
      (schema) => `<script type="application/ld+json">${safeJsonLd(schema)}</script>`,
    ),
  ];

  return lines.join('\n    ');
}

async function resolveSeoForPath(pathname: string, appUrl: string): Promise<SeoPayload> {
  const settings = await getPublicSettings();
  const siteName = settings.siteName || 'Celebration Mumbai';
  const baseUrl = appUrl.replace(/\/+$/, '');

  const socialSameAs = [
    settings.socialLinks.instagram,
    settings.socialLinks.facebook,
    settings.socialLinks.youtube,
  ].filter((u) => u.startsWith('https://'));

  const faqSchema =
    settings.faqItems.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: settings.faqItems.map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: { '@type': 'Answer', text: f.answer },
          })),
        }
      : null;

  // 1. Noindex utility routes (200)
  if (isNoindexPath(pathname)) {
    return {
      status: 200,
      title: `Account & Search | ${siteName}`,
      description: `Browse and manage celebration bookings on ${siteName}.`,
      canonicalPath: pathname,
      ogType: 'website',
      imagePath: null,
      noindex: true,
      jsonLd: [],
    };
  }

  // 2. Home page
  if (pathname === '/') {
    const orgSchema = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: siteName,
      url: baseUrl,
      ...(socialSameAs.length > 0 ? { sameAs: socialSameAs } : {}),
    };
    const localBizSchema = {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: siteName,
      url: baseUrl,
      ...(settings.supportPhone ? { telephone: settings.supportPhone } : {}),
      areaServed: 'Mumbai',
      ...(socialSameAs.length > 0 ? { sameAs: socialSameAs } : {}),
    };

    return {
      status: 200,
      title: `${siteName} — Mumbai Celebrations & Surprises`,
      description:
        'Book birthday decorations, candlelight dinners, anniversary setups, and baby showers across Mumbai.',
      canonicalPath: '/',
      ogType: 'website',
      imagePath: null,
      noindex: false,
      jsonLd: [orgSchema, localBizSchema, ...(faqSchema ? [faqSchema] : [])],
    };
  }

  // 3. All experiences listing
  if (pathname === '/experiences') {
    return {
      status: 200,
      title: `All Experiences in Mumbai | ${siteName}`,
      description: 'Explore birthday, anniversary, candlelight, and surprise setups in Mumbai.',
      canonicalPath: '/experiences',
      ogType: 'website',
      imagePath: null,
      noindex: false,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
            { '@type': 'ListItem', position: 2, name: 'Experiences', item: `${baseUrl}/experiences` },
          ],
        },
        ...(faqSchema ? [faqSchema] : []),
      ],
    };
  }

  // 4. Category listing (/experiences/:categorySlug)
  if (pathname.startsWith('/experiences/')) {
    const slug = pathname.slice('/experiences/'.length);
    if (slugSchema.safeParse(slug).success) {
      const cat = await prisma.category.findFirst({
        where: { slug, isActive: true },
        select: {
          name: true,
          slug: true,
          description: true,
          seoTitle: true,
          seoDescription: true,
          imageUrl: true,
        },
      });
      if (cat) {
        return {
          status: 200,
          title: cat.seoTitle || `${cat.name} in Mumbai | ${siteName}`,
          description: cat.seoDescription || cat.description || `${cat.name} setups in Mumbai.`,
          canonicalPath: `/experiences/${cat.slug}`,
          ogType: 'website',
          imagePath: cat.imageUrl,
          noindex: false,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: cat.name,
                  item: `${baseUrl}/experiences/${cat.slug}`,
                },
              ],
            },
            ...(faqSchema ? [faqSchema] : []),
          ],
        };
      }
    }
  }

  // 5. Experience detail (/experience/:slug)
  if (pathname.startsWith('/experience/')) {
    const slug = pathname.slice('/experience/'.length);
    if (slugSchema.safeParse(slug).success) {
      const exp = await prisma.experience.findFirst({
        where: { slug, isActive: true },
        select: {
          title: true,
          slug: true,
          shortDescription: true,
          basePricePaise: true,
          ratingAvg: true,
          ratingCount: true,
          seoTitle: true,
          seoDescription: true,
          images: {
            orderBy: { sortOrder: 'asc' },
            take: 1,
            select: { url: true, thumbUrl: true },
          },
          faqs: {
            orderBy: { sortOrder: 'asc' },
            select: { question: true, answer: true },
          },
          reviews: {
            where: { isVisible: true },
            orderBy: { createdAt: 'desc' },
            take: 5,
            select: { reviewerName: true, rating: true, comment: true },
          },
        },
      });

      if (exp) {
        const imagePath = exp.images[0]?.url ?? exp.images[0]?.thumbUrl ?? null;
        const priceRupees = (exp.basePricePaise / 100).toFixed(2);

        const productJsonLd: Record<string, unknown> = {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: exp.title,
          description: truncateMetaDescription(exp.seoDescription || exp.shortDescription),
          ...(imagePath ? { image: buildAbsoluteUrl(appUrl, imagePath) } : {}),
          offers: {
            '@type': 'Offer',
            price: priceRupees,
            priceCurrency: 'INR',
            availability: 'https://schema.org/InStock',
            url: `${baseUrl}/experience/${exp.slug}`,
          },
          ...(exp.ratingCount > 0
            ? {
                aggregateRating: {
                  '@type': 'AggregateRating',
                  ratingValue: Number(exp.ratingAvg).toFixed(1),
                  reviewCount: exp.ratingCount,
                },
              }
            : {}),
          ...(exp.reviews.length > 0
            ? {
                review: exp.reviews.map((r) => ({
                  '@type': 'Review',
                  author: { '@type': 'Person', name: r.reviewerName },
                  reviewRating: {
                    '@type': 'Rating',
                    ratingValue: r.rating,
                    bestRating: 5,
                    worstRating: 1,
                  },
                  reviewBody: r.comment,
                })),
              }
            : {}),
        };

        const breadcrumbJsonLd = {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
            {
              '@type': 'ListItem',
              position: 2,
              name: exp.title,
              item: `${baseUrl}/experience/${exp.slug}`,
            },
          ],
        };

        const expFaqJsonLd =
          exp.faqs.length > 0
            ? {
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: exp.faqs.map((f) => ({
                  '@type': 'Question',
                  name: f.question,
                  acceptedAnswer: { '@type': 'Answer', text: f.answer },
                })),
              }
            : null;

        return {
          status: 200,
          title: exp.seoTitle || `${exp.title} | ${siteName}`,
          description: exp.seoDescription || exp.shortDescription,
          canonicalPath: `/experience/${exp.slug}`,
          ogType: 'product',
          imagePath,
          noindex: false,
          jsonLd: [
            breadcrumbJsonLd,
            productJsonLd,
            ...(expFaqJsonLd ? [expFaqJsonLd] : []),
          ],
        };
      }
    }
  }

  // 6. Static pages
  const staticTitles: Record<string, { title: string; desc: string; includeFaq?: boolean }> = {
    '/about': { title: 'About Us', desc: `Learn about ${siteName} and our Mumbai decor team.` },
    '/contact': { title: 'Contact Us', desc: `Get in touch with ${siteName} for Mumbai bookings.` },
    '/help': {
      title: 'Help & FAQs',
      desc: `Frequently asked questions about booking with ${siteName}.`,
      includeFaq: true,
    },
    '/offers': { title: 'Offers & Coupons', desc: `Active promo codes for ${siteName}.` },
    '/terms': { title: 'Terms & Conditions', desc: `Terms of service for ${siteName}.` },
    '/privacy': { title: 'Privacy Policy', desc: `Privacy policy for ${siteName}.` },
    '/refund-policy': { title: 'Refund Policy', desc: `Cancellation and refund policy for ${siteName}.` },
  };

  const staticMeta = staticTitles[pathname];
  if (staticMeta) {
    return {
      status: 200,
      title: `${staticMeta.title} | ${siteName}`,
      description: staticMeta.desc,
      canonicalPath: pathname,
      ogType: 'website',
      imagePath: null,
      noindex: false,
      jsonLd: staticMeta.includeFaq && faqSchema ? [faqSchema] : [],
    };
  }

  // 7. Unknown / inactive / hidden -> HTTP 404 with noindex
  return {
    status: 404,
    title: `Page Not Found | ${siteName}`,
    description: 'The requested page could not be found.',
    canonicalPath: pathname,
    ogType: 'website',
    imagePath: null,
    noindex: true,
    jsonLd: [],
  };
}

export async function renderSeoHtml(
  pathname: string,
  appUrl: string,
  webDistDir: string,
): Promise<{ html: string; etag: string; status: number } | null> {
  const template = await getIndexTemplate(webDistDir);
  if (!template) return null;

  const now = Date.now();
  const cached = seoHtmlCache.get(pathname);
  if (cached && cached.expiresAt > now) {
    return { html: cached.html, etag: cached.etag, status: cached.status };
  }

  const seo = await resolveSeoForPath(pathname, appUrl);
  const settings = await getPublicSettings();
  const headHtml = renderHeadTags(appUrl, settings.siteName || 'Celebration Mumbai', seo);
  const html = template.replace('<!--SEO_HEAD-->', headHtml);
  const etag = `"${crypto.createHash('sha256').update(html).digest('hex').slice(0, 24)}"`;

  seoHtmlCache.set(pathname, {
    html,
    etag,
    status: seo.status,
    expiresAt: now + SEO_CACHE_TTL_MS,
  });

  return { html, etag, status: seo.status };
}

export async function generateSitemapXml(appUrl: string): Promise<string> {
  const now = Date.now();
  if (sitemapCache && sitemapCache.expiresAt > now) {
    return sitemapCache.xml;
  }

  const baseUrl = appUrl.replace(/\/+$/, '');
  const [categories, experiences] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }],
      select: { slug: true, updatedAt: true },
    }),
    prisma.experience.findMany({
      where: { isActive: true },
      orderBy: [{ updatedAt: 'desc' }],
      select: { slug: true, updatedAt: true },
    }),
  ]);

  const urls: Array<{ loc: string; lastmod?: string }> = [];

  for (const staticPath of PUBLIC_STATIC_PATHS) {
    urls.push({ loc: `${baseUrl}${staticPath}` });
  }
  for (const cat of categories) {
    urls.push({
      loc: `${baseUrl}/experiences/${cat.slug}`,
      lastmod: cat.updatedAt.toISOString(),
    });
  }
  for (const exp of experiences) {
    urls.push({
      loc: `${baseUrl}/experience/${exp.slug}`,
      lastmod: exp.updatedAt.toISOString(),
    });
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) =>
      `  <url><loc>${escapeHtml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`,
  )
  .join('\n')}
</urlset>
`;

  sitemapCache = { xml, expiresAt: now + SEO_CACHE_TTL_MS };
  return xml;
}
