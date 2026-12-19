import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publicOffersResponseSchema } from '@celebration/shared';
import { createApp } from '../src/app.js';
import { SESSION_COOKIE_NAME } from '../src/lib/cookies.js';
import { prisma } from '../src/lib/db.js';
import { getEnv } from '../src/lib/env.js';
import { hashSessionToken } from '../src/modules/auth/service.js';
import { clearSeoTemplateCache } from '../src/modules/seo/service.js';

/**
 * SEO, Supporting Pages, Offers & Leads DB integration tests: REQUIRE PostgreSQL.
 * Creates and cleans up only its own test rows (never touches seeded data).
 */
describe('SEO, Leads & Offers DB integration tests (requires PostgreSQL)', () => {
  const baseEnv = getEnv();
  let tempDistDir = '';
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let baseUrl = '';

  const ts = Date.now();
  const adminEmail = `seo.admin.${ts}@celebration.test`;
  let adminId = '';
  let adminToken = '';

  beforeAll(async () => {
    tempDistDir = await fs.mkdtemp(path.join(os.tmpdir(), 'celebration-seo-dist-'));
    await fs.writeFile(
      path.join(tempDistDir, 'index.html'),
      '<!doctype html><html><head><!--SEO_HEAD--></head><body><div id="root"></div></body></html>',
      'utf8',
    );
    clearSeoTemplateCache();

    const app = createApp({ ...baseEnv, WEB_DIST_DIR: tempDistDir });
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const passwordHash = await bcrypt.hash('TestPassword1234!', 10);
    const admin = await prisma.user.create({
      data: { role: 'ADMIN', email: adminEmail, passwordHash, isActive: true, name: 'SEO Admin' },
    });
    adminId = admin.id;
    adminToken = crypto.randomBytes(32).toString('hex');
    await prisma.session.create({
      data: {
        userId: adminId,
        tokenHash: hashSessionToken(adminToken),
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
  });

  afterAll(async () => {
    clearSeoTemplateCache();
    await fs.rm(tempDistDir, { recursive: true, force: true });
    await prisma.auditLog.deleteMany({ where: { actorId: adminId } });
    await prisma.session.deleteMany({ where: { userId: adminId } });
    await prisma.user.deleteMany({ where: { id: adminId } });
    server?.close();
    await prisma.$disconnect();
  });

  it('handles 404 HTML with noindex, /api/unknown JSON 404, /login 200 noindex, and canonical ignoring query string', async () => {
    const unknownHtml = await fetch(`${baseUrl}/non-existent-page-xyz`);
    expect(unknownHtml.status).toBe(404);
    const unknownBody = await unknownHtml.text();
    expect(unknownBody).toContain('content="noindex, nofollow"');

    const unknownApi = await fetch(`${baseUrl}/api/non-existent-endpoint`);
    expect(unknownApi.status).toBe(404);
    expect(unknownApi.headers.get('content-type')).toContain('application/json');
    const apiJson = (await unknownApi.json()) as { ok: false; error: { code: string } };
    expect(apiJson.ok).toBe(false);
    expect(apiJson.error.code).toBe('NOT_FOUND');

    const loginRes = await fetch(`${baseUrl}/login`);
    expect(loginRes.status).toBe(200);
    expect(await loginRes.text()).toContain('content="noindex, nofollow"');

    const homeWithQuery = await fetch(`${baseUrl}/?utm_source=test&ref=123`);
    expect(homeWithQuery.status).toBe(200);
    const homeBody = await homeWithQuery.text();
    expect(homeBody).toContain(`<link rel="canonical" href="${baseEnv.APP_URL.replace(/\/+$/, '')}/" />`);
  });

  it('escapes </script>, &, and quotes in experience title, updates sitemap, and invalidates cache on admin mutation', async () => {
    const cat = await prisma.category.findFirst({ where: { isActive: true } });
    expect(cat).not.toBeNull();

    const slug = `seo-xss-exp-${ts}`;
    const createRes = await fetch(`${baseUrl}/api/admin/catalogue/experiences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: baseEnv.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${adminToken}`,
      },
      body: JSON.stringify({
        title: 'Love & "Glow" </script><script>alert(1)</script>',
        slug,
        shortDescription: 'Short plain description for SEO test',
        description: 'Full description for SEO test.',
        basePricePaise: 249900,
        durationMinutes: 60,
        categoryIds: [cat!.id],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = ((await createRes.json()) as { data: { id: string; updatedAt: string } }).data;

    try {
      const pageRes = await fetch(`${baseUrl}/experience/${slug}`);
      expect(pageRes.status).toBe(200);
      expect(pageRes.headers.get('cache-control')).toBe('no-cache');
      expect(pageRes.headers.get('etag')).toBeTruthy();

      const html = await pageRes.text();
      expect(html).toContain('Love &amp; &quot;Glow&quot;');
      expect(html).not.toContain('</script><script>alert(1)</script>');
      expect(html).toContain('\\u003c/script>');

      const sitemap1 = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
      expect(sitemap1).toContain(`/experience/${slug}</loc>`);
      expect(sitemap1).toContain('<lastmod>');

      // Hide experience via admin PATCH -> SEO cache auto-clears -> returns 404 & removed from sitemap
      const hideRes = await fetch(`${baseUrl}/api/admin/catalogue/experiences/${created.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: baseEnv.APP_URL,
          Cookie: `${SESSION_COOKIE_NAME}=${adminToken}`,
        },
        body: JSON.stringify({ updatedAt: created.updatedAt, isActive: false }),
      });
      expect(hideRes.status).toBe(200);

      const hiddenPageRes = await fetch(`${baseUrl}/experience/${slug}`);
      expect(hiddenPageRes.status).toBe(404);

      const sitemap2 = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
      expect(sitemap2).not.toContain(`/experience/${slug}</loc>`);
    } finally {
      await prisma.experienceCategory.deleteMany({ where: { experienceId: created.id } });
      await prisma.experience.deleteMany({ where: { id: created.id } });
    }
  });

  it('hides sold-out coupons from /api/public/offers and normalizes/saves contact leads', async () => {
    const soldOutCode = `SOLDOUT${String(ts).slice(-4)}`;
    await prisma.coupon.create({
      data: {
        code: soldOutCode,
        discountType: 'FLAT',
        value: 10000,
        minOrderPaise: 50000,
        maxUses: 5,
        usedCount: 5,
        isActive: true,
      },
    });

    const testPhone = `98${String(ts).slice(-8)}`;
    try {
      const offersRes = await fetch(`${baseUrl}/api/public/offers`);
      expect(offersRes.status).toBe(200);
      const parsedOffers = publicOffersResponseSchema.parse(
        ((await offersRes.json()) as { data: unknown }).data,
      );
      expect(parsedOffers.offers.some((o) => o.code === soldOutCode)).toBe(false);

      // Lead submission with +91 and spaces -> normalized 10 digits
      const leadRes = await fetch(`${baseUrl}/api/public/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseEnv.APP_URL },
        body: JSON.stringify({
          name: 'Priya Test',
          phone: `+91 ${testPhone}`,
          email: 'PRIYA@Example.COM',
          message: 'Looking for an anniversary setup in Powai.',
        }),
      });
      expect(leadRes.status).toBe(201);

      const savedLead = await prisma.lead.findFirst({ where: { phone: testPhone } });
      expect(savedLead).not.toBeNull();
      expect(savedLead?.email).toBe('priya@example.com');
      expect(savedLead?.source).toBe('contact');

      // Honeypot filled -> returns 201 generic success without inserting
      const botRes = await fetch(`${baseUrl}/api/public/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseEnv.APP_URL },
        body: JSON.stringify({
          name: 'Bot',
          phone: '9999988888',
          message: 'Spam message longer than ten chars.',
          website: 'http://spam.example',
        }),
      });
      expect(botRes.status).toBe(201);
      expect(await prisma.lead.findFirst({ where: { phone: '9999988888' } })).toBeNull();
    } finally {
      await prisma.coupon.deleteMany({ where: { code: soldOutCode } });
      await prisma.lead.deleteMany({ where: { phone: testPhone } });
    }
  });
});
