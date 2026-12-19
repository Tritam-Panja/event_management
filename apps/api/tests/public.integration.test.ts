import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  publicExperienceDetailResponseSchema,
  publicHomeResponseSchema,
  publicListingResponseSchema,
  publicSearchResponseSchema,
  serviceAreaCheckResponseSchema,
} from '@celebration/shared';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { getEnv } from '../src/lib/env.js';

/**
 * Public API DB integration tests: REQUIRE PostgreSQL.
 * Creates and cleans up only its own test rows (never touches seeded data).
 */
describe('Public API DB integration tests (requires PostgreSQL)', () => {
  const env = getEnv();
  const app = createApp(env);
  let server: ReturnType<typeof app.listen>;
  let baseUrl = '';

  const ts = Date.now();
  const inactiveCatSlug = `pub-inactive-cat-${ts}`;
  const inactiveExpSlug = `pub-inactive-exp-${ts}`;
  const inactivePincode = '499999';
  const activePincode = '499998';

  let cityId = '';
  let inactiveCatId = '';
  let inactiveExpId = '';

  beforeAll(async () => {
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const city = await prisma.city.upsert({
      where: { slug: 'mumbai' },
      update: {},
      create: { name: 'Mumbai', slug: 'mumbai', isActive: true },
    });
    cityId = city.id;

    const inactiveCat = await prisma.category.create({
      data: {
        cityId,
        name: `Hidden Cat ${ts}`,
        slug: inactiveCatSlug,
        isActive: false,
      },
    });
    inactiveCatId = inactiveCat.id;

    const inactiveExp = await prisma.experience.create({
      data: {
        title: `Hidden Exp ${ts}`,
        slug: inactiveExpSlug,
        shortDescription: 'Hidden short description',
        description: 'Hidden full description',
        basePricePaise: 10000,
        durationMinutes: 60,
        isFeatured: true,
        isActive: false,
      },
    });
    inactiveExpId = inactiveExp.id;

    await prisma.serviceArea.createMany({
      data: [
        { cityId, pincode: inactivePincode, areaName: 'Inactive Test', travelChargePaise: 0, isActive: false },
        { cityId, pincode: activePincode, areaName: 'Active Test', travelChargePaise: 15000, isActive: true },
      ],
    });
  });

  afterAll(async () => {
    await prisma.serviceArea.deleteMany({
      where: { pincode: { in: [inactivePincode, activePincode] } },
    });
    if (inactiveExpId) {
      await prisma.experience.deleteMany({ where: { id: inactiveExpId } });
    }
    if (inactiveCatId) {
      await prisma.category.deleteMany({ where: { id: inactiveCatId } });
    }
    server?.close();
    await prisma.$disconnect();
  });

  it('GET /api/public/home excludes inactive items, admin fields, and non-allowlisted settings', async () => {
    const res = await fetch(`${baseUrl}/api/public/home`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');

    const json = (await res.json()) as { ok: true; data: unknown };
    const parsed = publicHomeResponseSchema.parse(json.data);

    // No unknown fields on top-level or settings
    expect(Object.keys(json.data as Record<string, unknown>).sort()).toEqual(
      ['featuredExperiences', 'homeCategories', 'navCategories', 'reviews', 'settings'].sort(),
    );
    expect('owner_email' in (parsed.settings as Record<string, unknown>)).toBe(false);
    expect('advance_percentage' in (parsed.settings as Record<string, unknown>)).toBe(false);

    // Inactive items excluded
    expect(parsed.navCategories.some((c) => c.slug === inactiveCatSlug)).toBe(false);
    expect(parsed.featuredExperiences.some((e) => e.slug === inactiveExpSlug)).toBe(false);
    expect(parsed.featuredExperiences.length).toBeLessThanOrEqual(8);
    expect(parsed.reviews.length).toBeLessThanOrEqual(6);
  });

  it('GET /api/public/search validates length, escapes % and _, and caps results', async () => {
    const shortRes = await fetch(`${baseUrl}/api/public/search?q=a`);
    expect(shortRes.status).toBe(400);

    const wildcardRes = await fetch(`${baseUrl}/api/public/search?q=${encodeURIComponent('____')}`);
    expect(wildcardRes.status).toBe(200);
    expect(wildcardRes.headers.get('cache-control')).toBe('no-store');
    const wildcardJson = (await wildcardRes.json()) as { ok: true; data: unknown };
    const parsedWildcard = publicSearchResponseSchema.parse(wildcardJson.data);
    expect(parsedWildcard.experiences.length).toBe(0);
    expect(parsedWildcard.categories.length).toBe(0);

    const percentRes = await fetch(`${baseUrl}/api/public/search?q=${encodeURIComponent('%%')}`);
    expect(percentRes.status).toBe(200);
    const percentJson = (await percentRes.json()) as { ok: true; data: unknown };
    const parsedPercent = publicSearchResponseSchema.parse(percentJson.data);
    expect(parsedPercent.experiences.length).toBe(0);

    const hiddenRes = await fetch(
      `${baseUrl}/api/public/search?q=${encodeURIComponent(`Hidden Exp ${ts}`)}`,
    );
    const hiddenJson = (await hiddenRes.json()) as { ok: true; data: unknown };
    const parsedHidden = publicSearchResponseSchema.parse(hiddenJson.data);
    expect(parsedHidden.experiences.length).toBe(0);
  });

  it('GET /api/service-areas/check validates 6 digits and returns only active areas', async () => {
    const badRes = await fetch(`${baseUrl}/api/service-areas/check?pincode=4000`);
    expect(badRes.status).toBe(400);

    const inactiveRes = await fetch(`${baseUrl}/api/service-areas/check?pincode=${inactivePincode}`);
    expect(inactiveRes.status).toBe(200);
    expect(inactiveRes.headers.get('cache-control')).toBe('no-store');
    const inactiveData = serviceAreaCheckResponseSchema.parse(
      ((await inactiveRes.json()) as { data: unknown }).data,
    );
    expect(inactiveData.serviceable).toBe(false);

    const activeRes = await fetch(`${baseUrl}/api/service-areas/check?pincode=${activePincode}`);
    expect(activeRes.status).toBe(200);
    const activeData = serviceAreaCheckResponseSchema.parse(
      ((await activeRes.json()) as { data: unknown }).data,
    );
    expect(activeData).toEqual({
      serviceable: true,
      pincode: activePincode,
      areaName: 'Active Test',
      travelChargePaise: 15000,
    });
  });

  it('GET /api/public/experiences/:categorySlug handles multi-category dedupe, pagination, weighted rating, and validation', async () => {
    const pCat = await prisma.category.create({
      data: { cityId, name: `List Parent ${ts}`, slug: `list-parent-${ts}`, isActive: true },
    });
    const cCat = await prisma.category.create({
      data: {
        cityId,
        parentId: pCat.id,
        name: `List Child ${ts}`,
        slug: `list-child-${ts}`,
        isActive: true,
      },
    });
    const otherCat = await prisma.category.create({
      data: { cityId, name: `Other Cat ${ts}`, slug: `other-cat-${ts}`, isActive: true },
    });
    const otherChild = await prisma.category.create({
      data: {
        cityId,
        parentId: otherCat.id,
        name: `Other Child ${ts}`,
        slug: `other-child-${ts}`,
        isActive: true,
      },
    });

    const exp1 = await prisma.experience.create({
      data: {
        title: `Multi Cat Exp ${ts}`,
        slug: `multi-cat-exp-${ts}`,
        shortDescription: 'Linked to both parent and child',
        description: 'Plain text description',
        basePricePaise: 100000,
        durationMinutes: 60,
        ratingAvg: 4.0,
        ratingCount: 2,
        isActive: true,
        categories: { create: [{ categoryId: pCat.id }, { categoryId: cCat.id }] },
      },
    });

    const exp2 = await prisma.experience.create({
      data: {
        title: `Child Only Exp ${ts}`,
        slug: `child-only-exp-${ts}`,
        shortDescription: 'Linked to child only',
        description: 'Plain text description',
        basePricePaise: 300000,
        durationMinutes: 60,
        ratingAvg: 5.0,
        ratingCount: 4,
        isActive: true,
        categories: { create: [{ categoryId: cCat.id }] },
      },
    });

    try {
      // 1. Multi-category exp appears once, total is 2, weighted rating = (4*2 + 5*4) / 6 = 4.67
      // Even when minPricePaise=200000 filters to 1 item, aggregateRating stays 4.67 for the whole category
      const filteredRes = await fetch(
        `${baseUrl}/api/public/experiences/${pCat.slug}?minPricePaise=200000`,
      );
      expect(filteredRes.status).toBe(200);
      const filteredData = publicListingResponseSchema.parse(
        ((await filteredRes.json()) as { data: unknown }).data,
      );
      expect(filteredData.total).toBe(1);
      expect(filteredData.aggregateRating).toEqual({ ratingAvg: 4.67, ratingCount: 6 });

      // 2. Pagination: page 1 (limit 1) + page 2 (limit 1) have no duplicates or gaps
      const p1 = publicListingResponseSchema.parse(
        ((await (await fetch(`${baseUrl}/api/public/experiences/${pCat.slug}?page=1&limit=1`)).json()) as {
          data: unknown;
        }).data,
      );
      const p2 = publicListingResponseSchema.parse(
        ((await (await fetch(`${baseUrl}/api/public/experiences/${pCat.slug}?page=2&limit=1`)).json()) as {
          data: unknown;
        }).data,
      );
      expect(p1.total).toBe(2);
      expect(p1.items.length).toBe(1);
      expect(p2.items.length).toBe(1);
      expect(p1.items[0]!.id).not.toBe(p2.items[0]!.id);

      // 3. Invalid query params & foreign childSlug return 400
      expect((await fetch(`${baseUrl}/api/public/experiences/${pCat.slug}?limit=49`)).status).toBe(
        400,
      );
      expect(
        (
          await fetch(
            `${baseUrl}/api/public/experiences/${pCat.slug}?minPricePaise=5000&maxPricePaise=1000`,
          )
        ).status,
      ).toBe(400);
      expect(
        (await fetch(`${baseUrl}/api/public/experiences/${pCat.slug}?childSlug=${otherChild.slug}`))
          .status,
      ).toBe(400);
      expect((await fetch(`${baseUrl}/api/public/experiences/BAD%20SLUG!`)).status).toBe(400);
    } finally {
      await prisma.experienceCategory.deleteMany({
        where: { experienceId: { in: [exp1.id, exp2.id] } },
      });
      await prisma.experience.deleteMany({ where: { id: { in: [exp1.id, exp2.id] } } });
      await prisma.category.deleteMany({
        where: { id: { in: [otherChild.id, otherCat.id, cCat.id, pCat.id] } },
      });
    }
  });

  it('GET /api/public/experience/:slug excludes inactive packages & add-ons and returns 404 for inactive experience', async () => {
    expect((await fetch(`${baseUrl}/api/public/experience/${inactiveExpSlug}`)).status).toBe(404);

    const addonActive = await prisma.addon.create({
      data: { name: `Active Addon ${ts}`, pricePaise: 50000, isActive: true },
    });
    const addonHidden = await prisma.addon.create({
      data: { name: `Hidden Addon ${ts}`, pricePaise: 50000, isActive: false },
    });

    const exp = await prisma.experience.create({
      data: {
        title: `Detail Exp ${ts}`,
        slug: `detail-exp-${ts}`,
        shortDescription: 'Detail short description',
        description: 'Detail full description',
        basePricePaise: 199900,
        durationMinutes: 90,
        isActive: true,
        packages: {
          create: [
            { name: 'Active Pkg', pricePaise: 199900, inclusions: ['Balloons'], isActive: true },
            { name: 'Hidden Pkg', pricePaise: 299900, inclusions: ['Hidden'], isActive: false },
          ],
        },
        addons: {
          create: [{ addonId: addonActive.id }, { addonId: addonHidden.id }],
        },
      },
    });

    try {
      const res = await fetch(`${baseUrl}/api/public/experience/${exp.slug}`);
      expect(res.status).toBe(200);
      const json = (await res.json()) as { data: unknown };
      const parsed = publicExperienceDetailResponseSchema.parse(json.data);

      expect(parsed.packages.map((p) => p.name)).toEqual(['Active Pkg']);
      expect(parsed.addons.map((a) => a.name)).toEqual([`Active Addon ${ts}`]);
      expect(Object.keys(json.data as Record<string, unknown>).sort()).toEqual(
        Object.keys(parsed).sort(),
      );
    } finally {
      await prisma.experienceAddon.deleteMany({ where: { experienceId: exp.id } });
      await prisma.package.deleteMany({ where: { experienceId: exp.id } });
      await prisma.experience.deleteMany({ where: { id: exp.id } });
      await prisma.addon.deleteMany({ where: { id: { in: [addonActive.id, addonHidden.id] } } });
    }
  });
});
