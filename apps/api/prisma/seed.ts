import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { getEnv } from '../src/lib/env.js';
import { prisma } from '../src/lib/db.js';
import {
  ADDONS,
  CHILD_CATEGORIES,
  DEFAULT_CUSTOMISATION_FIELDS,
  EXPERIENCES,
  MUMBAI_SERVICE_AREAS,
  SAMPLE_REVIEWS,
  TOP_CATEGORIES,
} from './seedData.js';

const PLACEHOLDERS_DIR = path.resolve(import.meta.dirname, '../../web/public/placeholders');

const PALETTE = ['#fce7f3', '#fef3c7', '#e0e7ff', '#dcfce7', '#f3e8ff', '#ffe4e6'];

function ensureSvgPlaceholder(filename: string, label: string, bg: string, isThumb: boolean): string {
  fs.mkdirSync(PLACEHOLDERS_DIR, { recursive: true });
  const width = isThumb ? 400 : 1200;
  const height = isThumb ? 300 : 800;
  const fontSize = isThumb ? 20 : 44;
  const safeLabel = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="${bg}" />
  <rect x="24" y="24" width="${width - 48}" height="${height - 48}" rx="16" fill="none" stroke="#1f2937" stroke-opacity="0.15" stroke-width="2" />
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${fontSize}" font-weight="600" fill="#1f2937">${safeLabel}</text>
</svg>
`;
  fs.writeFileSync(path.join(PLACEHOLDERS_DIR, filename), svg, 'utf8');
  return `/placeholders/${filename}`;
}

async function main() {
  const env = getEnv();

  // 1. City: Mumbai
  const mumbai = await prisma.city.upsert({
    where: { slug: 'mumbai' },
    update: { name: 'Mumbai', isActive: true },
    create: { name: 'Mumbai', slug: 'mumbai', isActive: true },
  });

  // 2. Admin & Staff users
  const adminEmail = env.ADMIN_EMAIL.trim().toLowerCase();
  const adminPasswordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: 'ADMIN',
      name: 'Platform Admin',
      passwordHash: adminPasswordHash,
      isActive: true,
    },
    create: {
      role: 'ADMIN',
      name: 'Platform Admin',
      email: adminEmail,
      passwordHash: adminPasswordHash,
      isActive: true,
    },
  });

  const staffEmail = 'staff.demo@celebration.local';
  const staffPlainPassword = 'StaffDemoPassword123!';
  const staffPasswordHash = await bcrypt.hash(staffPlainPassword, 10);
  await prisma.user.upsert({
    where: { email: staffEmail },
    update: {
      role: 'STAFF',
      name: 'Demo Staff',
      passwordHash: staffPasswordHash,
      isActive: true,
    },
    create: {
      role: 'STAFF',
      name: 'Demo Staff',
      email: staffEmail,
      passwordHash: staffPasswordHash,
      isActive: true,
    },
  });

  if (env.NODE_ENV === 'development') {
    console.log(`[seed] STAFF demo user: ${staffEmail} / ${staffPlainPassword}`);
  }

  // 3. Categories hierarchy
  const categoryMap = new Map<string, string>();
  for (let i = 0; i < TOP_CATEGORIES.length; i++) {
    const cat = TOP_CATEGORIES[i]!;
    const bg = PALETTE[i % PALETTE.length]!;
    const imageUrl = ensureSvgPlaceholder(`cat-${cat.slug}.svg`, cat.name, bg, false);
    const iconUrl = ensureSvgPlaceholder(`cat-${cat.slug}-icon.svg`, cat.name, bg, true);

    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        cityId: mumbai.id,
        parentId: null,
        name: cat.name,
        description: cat.description,
        imageUrl,
        iconUrl,
        showOnHome: cat.showOnHome,
        homeSortOrder: cat.homeSortOrder,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
      create: {
        cityId: mumbai.id,
        parentId: null,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        imageUrl,
        iconUrl,
        showOnHome: cat.showOnHome,
        homeSortOrder: cat.homeSortOrder,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });
    categoryMap.set(cat.slug, saved.id);
  }

  for (const cat of CHILD_CATEGORIES) {
    const parentId = cat.parentSlug ? (categoryMap.get(cat.parentSlug) ?? null) : null;
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        cityId: mumbai.id,
        parentId,
        name: cat.name,
        description: cat.description,
        showOnHome: false,
        homeSortOrder: 0,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
      create: {
        cityId: mumbai.id,
        parentId,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        showOnHome: false,
        homeSortOrder: 0,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });
    categoryMap.set(cat.slug, saved.id);
  }

  // 4. Add-ons (match by name for idempotency)
  const addonMap = new Map<string, string>();
  for (let i = 0; i < ADDONS.length; i++) {
    const addon = ADDONS[i]!;
    const imageUrl = ensureSvgPlaceholder(
      `addon-${addon.slug}.svg`,
      addon.name,
      PALETTE[i % PALETTE.length]!,
      true,
    );
    const existing = await prisma.addon.findFirst({ where: { name: addon.name } });
    const saved = existing
      ? await prisma.addon.update({
          where: { id: existing.id },
          data: {
            description: addon.description,
            pricePaise: addon.pricePaise,
            imageUrl,
            isActive: true,
          },
        })
      : await prisma.addon.create({
          data: {
            name: addon.name,
            description: addon.description,
            pricePaise: addon.pricePaise,
            imageUrl,
            isActive: true,
          },
        });
    addonMap.set(addon.name, saved.id);
  }

  // 5. Experiences, images, FAQs, packages, add-on links, slot templates
  const experienceMap = new Map<string, string>();
  const slotTimes = [
    { startTime: '11:00', endTime: '13:00' },
    { startTime: '15:00', endTime: '17:00' },
    { startTime: '19:00', endTime: '21:00' },
  ];

  for (let i = 0; i < EXPERIENCES.length; i++) {
    const exp = EXPERIENCES[i]!;
    const bg = PALETTE[i % PALETTE.length]!;

    const savedExp = await prisma.experience.upsert({
      where: { slug: exp.slug },
      update: {
        title: exp.title,
        shortDescription: exp.shortDescription,
        description: exp.description,
        basePricePaise: exp.basePricePaise,
        compareAtPricePaise: exp.compareAtPricePaise,
        badge: exp.badge,
        durationMinutes: exp.durationMinutes,
        minLeadHours: exp.minLeadHours,
        customisationFields: DEFAULT_CUSTOMISATION_FIELDS,
        seoTitle: `${exp.title} in Mumbai`,
        seoDescription: exp.shortDescription,
        isFeatured: exp.isFeatured,
        isActive: true,
      },
      create: {
        title: exp.title,
        slug: exp.slug,
        shortDescription: exp.shortDescription,
        description: exp.description,
        basePricePaise: exp.basePricePaise,
        compareAtPricePaise: exp.compareAtPricePaise,
        badge: exp.badge,
        durationMinutes: exp.durationMinutes,
        minLeadHours: exp.minLeadHours,
        customisationFields: DEFAULT_CUSTOMISATION_FIELDS,
        seoTitle: `${exp.title} in Mumbai`,
        seoDescription: exp.shortDescription,
        isFeatured: exp.isFeatured,
        isActive: true,
      },
    });
    experienceMap.set(exp.slug, savedExp.id);

    // Link categories (composite PK)
    for (const catSlug of exp.categorySlugs) {
      const categoryId = categoryMap.get(catSlug);
      if (!categoryId) continue;
      await prisma.experienceCategory.upsert({
        where: { experienceId_categoryId: { experienceId: savedExp.id, categoryId } },
        update: {},
        create: { experienceId: savedExp.id, categoryId },
      });
    }

    // Link addons (composite PK)
    for (const addonName of exp.addonNames) {
      const addonId = addonMap.get(addonName);
      if (!addonId) continue;
      await prisma.experienceAddon.upsert({
        where: { experienceId_addonId: { experienceId: savedExp.id, addonId } },
        update: {},
        create: { experienceId: savedExp.id, addonId },
      });
    }

    // 3 images (match by experienceId + sortOrder)
    for (let imgIdx = 1; imgIdx <= 3; imgIdx++) {
      const url = ensureSvgPlaceholder(
        `exp-${exp.slug}-${imgIdx}.svg`,
        `${exp.title} (${imgIdx})`,
        bg,
        false,
      );
      const thumbUrl = ensureSvgPlaceholder(
        `exp-${exp.slug}-${imgIdx}-thumb.svg`,
        `${exp.title} (${imgIdx})`,
        bg,
        true,
      );
      const existingImg = await prisma.experienceImage.findFirst({
        where: { experienceId: savedExp.id, sortOrder: imgIdx },
      });
      if (existingImg) {
        await prisma.experienceImage.update({
          where: { id: existingImg.id },
          data: { url, thumbUrl, altText: `${exp.title} view ${imgIdx}` },
        });
      } else {
        await prisma.experienceImage.create({
          data: {
            experienceId: savedExp.id,
            url,
            thumbUrl,
            altText: `${exp.title} view ${imgIdx}`,
            sortOrder: imgIdx,
          },
        });
      }
    }

    // 3 FAQs (match by experienceId + sortOrder)
    const faqs = [
      {
        question: 'How long does setup take?',
        answer: `Our Mumbai decor team completes the setup in approximately ${exp.durationMinutes} minutes before your event.`,
      },
      {
        question: 'Can I customise the colours and banner name?',
        answer: 'Yes, you can specify the name, milestone age, and preferred colours at checkout.',
      },
      {
        question: 'What areas in Mumbai do you cover?',
        answer: 'We serve major Mumbai pincodes; enter your pincode at checkout to check travel charges.',
      },
    ];
    for (let fIdx = 0; fIdx < faqs.length; fIdx++) {
      const faq = faqs[fIdx]!;
      const sortOrder = fIdx + 1;
      const existingFaq = await prisma.experienceFaq.findFirst({
        where: { experienceId: savedExp.id, sortOrder },
      });
      if (existingFaq) {
        await prisma.experienceFaq.update({
          where: { id: existingFaq.id },
          data: { question: faq.question, answer: faq.answer },
        });
      } else {
        await prisma.experienceFaq.create({
          data: {
            experienceId: savedExp.id,
            question: faq.question,
            answer: faq.answer,
            sortOrder,
          },
        });
      }
    }

    // 2 to 3 packages (match by experienceId + name)
    for (let pIdx = 0; pIdx < exp.packages.length; pIdx++) {
      const pkg = exp.packages[pIdx]!;
      const existingPkg = await prisma.package.findFirst({
        where: { experienceId: savedExp.id, name: pkg.name },
      });
      if (existingPkg) {
        await prisma.package.update({
          where: { id: existingPkg.id },
          data: {
            pricePaise: pkg.pricePaise,
            inclusions: pkg.inclusions,
            sortOrder: pIdx + 1,
            isActive: true,
          },
        });
      } else {
        await prisma.package.create({
          data: {
            experienceId: savedExp.id,
            name: pkg.name,
            pricePaise: pkg.pricePaise,
            inclusions: pkg.inclusions,
            sortOrder: pIdx + 1,
            isActive: true,
          },
        });
      }
    }

    // Slot templates at 11:00, 15:00, 19:00 with capacity 1
    for (const slot of slotTimes) {
      const existingTpl = await prisma.slotTemplate.findFirst({
        where: { experienceId: savedExp.id, startTime: slot.startTime },
      });
      if (existingTpl) {
        await prisma.slotTemplate.update({
          where: { id: existingTpl.id },
          data: { endTime: slot.endTime, defaultCapacity: 1, isActive: true },
        });
      } else {
        await prisma.slotTemplate.create({
          data: {
            experienceId: savedExp.id,
            startTime: slot.startTime,
            endTime: slot.endTime,
            defaultCapacity: 1,
            isActive: true,
          },
        });
      }
    }
  }

  // 6. 12 Mumbai service areas
  for (const area of MUMBAI_SERVICE_AREAS) {
    await prisma.serviceArea.upsert({
      where: { pincode: area.pincode },
      update: {
        cityId: mumbai.id,
        areaName: area.areaName,
        travelChargePaise: area.travelChargePaise,
        isActive: true,
      },
      create: {
        cityId: mumbai.id,
        pincode: area.pincode,
        areaName: area.areaName,
        travelChargePaise: area.travelChargePaise,
        isActive: true,
      },
    });
  }

  // 7. Settings
  const settingsData: Array<{ key: string; value: unknown }> = [
    { key: 'site_name', value: 'Celebration Mumbai' },
    { key: 'advance_percentage', value: 50 },
    { key: 'hold_minutes', value: 10 },
    { key: 'min_lead_hours', value: 6 },
    { key: 'whatsapp_number', value: '+919800000000' },
    { key: 'support_phone', value: '+919800000000' },
    {
      key: 'cancellation_summary',
      value:
        'Free rescheduling up to 24 hours before your slot. Cancellations within 24 hours are subject to material costs.',
    },
    { key: 'owner_email', value: 'hello@celebration-mumbai.example' },
    { key: 'slot_generation_days', value: 60 },
    {
      key: 'faq_items',
      value: [
        {
          question: 'Which areas in Mumbai do you serve?',
          answer:
            'We serve major Mumbai neighbourhoods from Colaba to Borivali and Powai.\nEnter your 6-digit pincode on the home page or at checkout to check availability and travel charges.',
        },
        {
          question: 'How early should I book a celebration setup?',
          answer:
            'Most setups can be booked at least 6 hours in advance, while custom marquee proposals require 24 hours.',
        },
        {
          question: 'Can I customise balloon colours and banner names?',
          answer:
            'Yes. Every experience lets you enter the banner name, milestone age, and preferred colour palette.',
        },
        {
          question: 'How much advance payment is needed to confirm a slot?',
          answer:
            'You pay 50% online to lock your date and time slot, and the remaining balance on completion.',
        },
      ],
    },
    {
      key: 'why_choose_us',
      value: [
        'On-time setup across Mumbai',
        'Premium balloons and fresh florals',
        'Transparent pricing with no hidden charges',
        'Customised colours, names, and themes',
        'Dedicated support before and during your event',
      ],
    },
    {
      key: 'trust_stats',
      value: {
        celebrationsCompleted: '',
        citiesServed: '',
        averageRating: '',
        onTimeSetup: '',
      },
    },
    {
      key: 'social_links',
      value: {
        instagram: 'https://instagram.com/placeholder',
        facebook: 'https://facebook.com/placeholder',
        youtube: 'https://youtube.com/@placeholder',
      },
    },
  ];
  for (const item of settingsData) {
    await prisma.setting.upsert({
      where: { key: item.key },
      update: { value: item.value as object },
      create: { key: item.key, value: item.value as object },
    });
  }

  // 8. CMS Pages
  const cmsPages = [
    {
      slug: 'terms',
      title: 'Terms and Conditions',
      content: 'Placeholder terms and conditions for Mumbai celebration bookings.',
    },
    {
      slug: 'privacy',
      title: 'Privacy Policy',
      content: 'Placeholder privacy policy explaining how customer booking details are handled.',
    },
    {
      slug: 'refund-policy',
      title: 'Cancellation and Refund Policy',
      content: 'Placeholder cancellation and refund policy for scheduled decor slots.',
    },
    {
      slug: 'about',
      title: 'About Us',
      content: 'Placeholder story about our Mumbai celebration and surprise setup team.',
    },
    {
      slug: 'faq',
      title: 'Frequently Asked Questions',
      content: 'Placeholder FAQs covering booking slots, Mumbai service areas, and customisation.',
    },
  ];
  for (const page of cmsPages) {
    await prisma.cmsPage.upsert({
      where: { slug: page.slug },
      update: { title: page.title, content: page.content, updatedBy: adminEmail },
      create: { slug: page.slug, title: page.title, content: page.content, updatedBy: adminEmail },
    });
  }

  // 9. 2 Sample Coupons
  await prisma.coupon.upsert({
    where: { code: 'CELEBRATE10' },
    update: {
      discountType: 'PERCENT',
      value: 10,
      maxDiscountPaise: 50000,
      minOrderPaise: 199900,
      maxUses: 100,
      perUserLimit: 1,
      isActive: true,
    },
    create: {
      code: 'CELEBRATE10',
      discountType: 'PERCENT',
      value: 10,
      maxDiscountPaise: 50000,
      minOrderPaise: 199900,
      maxUses: 100,
      perUserLimit: 1,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: 'FLAT300' },
    update: {
      discountType: 'FLAT',
      value: 30000,
      maxDiscountPaise: null,
      minOrderPaise: 249900,
      maxUses: 50,
      perUserLimit: 1,
      isActive: true,
    },
    create: {
      code: 'FLAT300',
      discountType: 'FLAT',
      value: 30000,
      maxDiscountPaise: null,
      minOrderPaise: 249900,
      maxUses: 50,
      perUserLimit: 1,
      isActive: true,
    },
  });

  // 10. 8 Sample Reviews + recompute rating_avg & rating_count
  const touchedExperienceIds = new Set<string>();
  for (const rev of SAMPLE_REVIEWS) {
    const experienceId = experienceMap.get(rev.experienceSlug);
    if (!experienceId) continue;
    touchedExperienceIds.add(experienceId);

    const existingRev = await prisma.review.findFirst({
      where: { experienceId, reviewerName: rev.reviewerName },
    });
    if (existingRev) {
      await prisma.review.update({
        where: { id: existingRev.id },
        data: { rating: rev.rating, comment: rev.comment, isVisible: true },
      });
    } else {
      await prisma.review.create({
        data: {
          experienceId,
          reviewerName: rev.reviewerName,
          rating: rev.rating,
          comment: rev.comment,
          isVisible: true,
        },
      });
    }
  }

  for (const experienceId of touchedExperienceIds) {
    const agg = await prisma.review.aggregate({
      where: { experienceId, isVisible: true },
      _avg: { rating: true },
      _count: { rating: true },
    });
    await prisma.experience.update({
      where: { id: experienceId },
      data: {
        ratingAvg: Number((agg._avg.rating ?? 0).toFixed(2)),
        ratingCount: agg._count.rating,
      },
    });
  }

  // Summary counts
  const counts = {
    cities: await prisma.city.count(),
    users: await prisma.user.count(),
    categories: await prisma.category.count(),
    experiences: await prisma.experience.count(),
    experienceCategories: await prisma.experienceCategory.count(),
    experienceImages: await prisma.experienceImage.count(),
    experienceFaqs: await prisma.experienceFaq.count(),
    packages: await prisma.package.count(),
    addons: await prisma.addon.count(),
    experienceAddons: await prisma.experienceAddon.count(),
    slotTemplates: await prisma.slotTemplate.count(),
    serviceAreas: await prisma.serviceArea.count(),
    settings: await prisma.setting.count(),
    cmsPages: await prisma.cmsPage.count(),
    coupons: await prisma.coupon.count(),
    reviews: await prisma.review.count(),
  };

  console.log('[seed] Summary row counts:', counts);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
