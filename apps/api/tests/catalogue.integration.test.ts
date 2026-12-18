import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { SESSION_COOKIE_NAME } from '../src/lib/cookies.js';
import { prisma } from '../src/lib/db.js';
import { getEnv } from '../src/lib/env.js';
import { hashSessionToken } from '../src/modules/auth/service.js';
import { deleteUploadFiles } from '../src/modules/catalogue/upload.js';

/**
 * Catalogue & Upload DB integration tests: REQUIRE PostgreSQL.
 * Creates and cleans up only its own test rows (never touches seeded data).
 * Run with: npm run test:integration -w @celebration/api
 */
describe('Catalogue & Upload DB integration tests (requires PostgreSQL)', () => {
  const env = getEnv();
  const app = createApp(env);
  let server: ReturnType<typeof app.listen>;
  let baseUrl = '';

  const testPassword = 'TestPassword1234!';
  const adminEmail = `cat.admin.${Date.now()}@celebration.test`;
  const staffEmail = `cat.staff.${Date.now()}@celebration.test`;
  const customerPhone = `+9199${String(Date.now()).slice(-8)}`;

  let adminId = '';
  let staffId = '';
  let customerId = '';
  let adminToken = '';
  let staffToken = '';
  let customerToken = '';

  const createdCategoryIds: string[] = [];
  const createdExperienceIds: string[] = [];
  const createdAddonIds: string[] = [];
  const uploadedUrls: string[] = [];

  beforeAll(async () => {
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const passwordHash = await bcrypt.hash(testPassword, 10);

    const admin = await prisma.user.create({
      data: { role: 'ADMIN', email: adminEmail, passwordHash, isActive: true, name: 'Cat Admin' },
    });
    adminId = admin.id;

    const staff = await prisma.user.create({
      data: { role: 'STAFF', email: staffEmail, passwordHash, isActive: true, name: 'Cat Staff' },
    });
    staffId = staff.id;

    const customer = await prisma.user.create({
      data: { role: 'CUSTOMER', phone: customerPhone, isActive: true, name: 'Cat Customer' },
    });
    customerId = customer.id;

    adminToken = crypto.randomBytes(32).toString('hex');
    staffToken = crypto.randomBytes(32).toString('hex');
    customerToken = crypto.randomBytes(32).toString('hex');

    const expiresAt = new Date(Date.now() + 3_600_000);
    await prisma.session.createMany({
      data: [
        { userId: adminId, tokenHash: hashSessionToken(adminToken), expiresAt },
        { userId: staffId, tokenHash: hashSessionToken(staffToken), expiresAt },
        { userId: customerId, tokenHash: hashSessionToken(customerToken), expiresAt },
      ],
    });

    // Ensure default city mumbai exists
    await prisma.city.upsert({
      where: { slug: 'mumbai' },
      update: {},
      create: { name: 'Mumbai', slug: 'mumbai', isActive: true },
    });
  });

  afterAll(async () => {
    await deleteUploadFiles(uploadedUrls, env.UPLOAD_DIR);

    if (createdExperienceIds.length > 0) {
      await prisma.package.deleteMany({ where: { experienceId: { in: createdExperienceIds } } });
      await prisma.experienceImage.deleteMany({
        where: { experienceId: { in: createdExperienceIds } },
      });
      await prisma.experience.deleteMany({ where: { id: { in: createdExperienceIds } } });
    }
    if (createdAddonIds.length > 0) {
      await prisma.addon.deleteMany({ where: { id: { in: createdAddonIds } } });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.category.deleteMany({ where: { id: { in: createdCategoryIds } } });
    }

    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminId, staffId, customerId] } },
    });
    await prisma.session.deleteMany({
      where: { userId: { in: [adminId, staffId, customerId] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminId, staffId, customerId] } },
    });

    server?.close();
    await prisma.$disconnect();
  });

  it('rejects CUSTOMER on upload (403), .exe renamed to .jpg (400), >10MB file (400), and traversal /uploads/..%2f.env (404)', async () => {
    const validPng = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 255, g: 0, b: 100 } },
    })
      .png()
      .toBuffer();

    // 1. CUSTOMER -> 403
    const custForm = new FormData();
    custForm.append('file', new Blob([new Uint8Array(validPng)], { type: 'image/png' }), 'test.png');
    const custRes = await fetch(`${baseUrl}/api/admin/uploads`, {
      method: 'POST',
      headers: { Origin: env.APP_URL, Cookie: `${SESSION_COOKIE_NAME}=${customerToken}` },
      body: custForm,
    });
    expect(custRes.status).toBe(403);

    // 2. .exe renamed to .jpg -> 400
    const exeForm = new FormData();
    exeForm.append(
      'file',
      new Blob([Buffer.from('MZ\x90\x00\x03\x00\x00\x00fake-exe')], { type: 'image/jpeg' }),
      'malware.jpg',
    );
    const exeRes = await fetch(`${baseUrl}/api/admin/uploads`, {
      method: 'POST',
      headers: { Origin: env.APP_URL, Cookie: `${SESSION_COOKIE_NAME}=${staffToken}` },
      body: exeForm,
    });
    expect(exeRes.status).toBe(400);

    // 3. >10 MB file -> clean JSON 400
    const bigForm = new FormData();
    bigForm.append(
      'file',
      new Blob([Buffer.alloc(10 * 1024 * 1024 + 100)], { type: 'image/png' }),
      'huge.png',
    );
    const bigRes = await fetch(`${baseUrl}/api/admin/uploads`, {
      method: 'POST',
      headers: { Origin: env.APP_URL, Cookie: `${SESSION_COOKIE_NAME}=${staffToken}` },
      body: bigForm,
    });
    expect(bigRes.status).toBe(400);
    const bigJson = (await bigRes.json()) as { ok: false; error: { code: string; message: string } };
    expect(bigJson.ok).toBe(false);
    expect(bigJson.error.code).toBe('VALIDATION_ERROR');

    // 4. Path traversal -> 404
    const travRes = await fetch(`${baseUrl}/uploads/..%2f.env`);
    expect(travRes.status).toBe(404);
  });

  it('uploads valid PNG -> WebP main + thumb, serves with nosniff, and deletes files on image delete', async () => {
    const validPng = await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 240, g: 180, b: 200 } },
    })
      .png()
      .toBuffer();

    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(validPng)], { type: 'image/png' }), 'photo.png');
    const upRes = await fetch(`${baseUrl}/api/admin/uploads`, {
      method: 'POST',
      headers: { Origin: env.APP_URL, Cookie: `${SESSION_COOKIE_NAME}=${adminToken}` },
      body: form,
    });
    expect(upRes.status).toBe(201);
    const upJson = (await upRes.json()) as {
      ok: true;
      data: { url: string; thumbUrl: string };
    };
    uploadedUrls.push(upJson.data.url, upJson.data.thumbUrl);

    // Serve static file with nosniff & cache headers
    const staticRes = await fetch(`${baseUrl}${upJson.data.url}`);
    expect(staticRes.status).toBe(200);
    expect(staticRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(staticRes.headers.get('cache-control')).toContain('immutable');

    // Create category & experience to attach and then delete the image
    const catRes = await fetch(`${baseUrl}/api/admin/catalogue/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${adminToken}`,
      },
      body: JSON.stringify({ name: `Test Cat ${Date.now()}` }),
    });
    const catJson = (await catRes.json()) as { ok: true; data: { id: string } };
    createdCategoryIds.push(catJson.data.id);

    const expRes = await fetch(`${baseUrl}/api/admin/catalogue/experiences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${adminToken}`,
      },
      body: JSON.stringify({
        title: `Test Exp ${Date.now()}`,
        shortDescription: 'A test experience short description',
        description: 'Full plain text description for test experience.',
        basePricePaise: 199900,
        durationMinutes: 60,
        categoryIds: [catJson.data.id],
      }),
    });
    expect(expRes.status).toBe(201);
    const expJson = (await expRes.json()) as { ok: true; data: { id: string; updatedAt: string } };
    createdExperienceIds.push(expJson.data.id);

    const imgRes = await fetch(`${baseUrl}/api/admin/catalogue/experiences/${expJson.data.id}/images`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({ url: upJson.data.url, thumbUrl: upJson.data.thumbUrl }),
    });
    expect(imgRes.status).toBe(201);
    const imgJson = (await imgRes.json()) as { ok: true; data: { id: string } };

    // Delete image -> files removed from disk
    const delRes = await fetch(
      `${baseUrl}/api/admin/catalogue/experiences/${expJson.data.id}/images/${imgJson.data.id}`,
      {
        method: 'DELETE',
        headers: { Origin: env.APP_URL, Cookie: `${SESSION_COOKIE_NAME}=${staffToken}` },
      },
    );
    expect(delRes.status).toBe(200);

    const mainPath = path.resolve(env.UPLOAD_DIR, upJson.data.url.replace('/uploads/', ''));
    await expect(fs.access(mainPath)).rejects.toThrow();
  });

  it('enforces STAFF 403 on price changes (create & update) and 409 on stale updatedAt', async () => {
    const catRes = await fetch(`${baseUrl}/api/admin/catalogue/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${adminToken}`,
      },
      body: JSON.stringify({ name: `Perm Cat ${Date.now()}` }),
    });
    const catId = ((await catRes.json()) as { data: { id: string } }).data.id;
    createdCategoryIds.push(catId);

    // STAFF cannot create experience (403)
    const staffCreateExp = await fetch(`${baseUrl}/api/admin/catalogue/experiences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({
        title: 'Staff Exp Attempt',
        shortDescription: 'Short description enough length',
        description: 'Long description enough length.',
        basePricePaise: 10000,
        durationMinutes: 60,
        categoryIds: [catId],
      }),
    });
    expect(staffCreateExp.status).toBe(403);

    // ADMIN creates experience, package, and addon
    const expRes = await fetch(`${baseUrl}/api/admin/catalogue/experiences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${adminToken}`,
      },
      body: JSON.stringify({
        title: `Perm Exp ${Date.now()}`,
        shortDescription: 'Short description enough length',
        description: 'Long description enough length.',
        basePricePaise: 250000,
        durationMinutes: 60,
        categoryIds: [catId],
      }),
    });
    const expData = ((await expRes.json()) as { data: { id: string; updatedAt: string } }).data;
    createdExperienceIds.push(expData.id);

    const pkgRes = await fetch(
      `${baseUrl}/api/admin/catalogue/experiences/${expData.id}/packages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: env.APP_URL,
          Cookie: `${SESSION_COOKIE_NAME}=${adminToken}`,
        },
        body: JSON.stringify({ name: 'Std', pricePaise: 250000, inclusions: ['Balloons'] }),
      },
    );
    const pkgId = ((await pkgRes.json()) as { data: { id: string } }).data.id;

    const addonRes = await fetch(`${baseUrl}/api/admin/catalogue/addons`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${adminToken}`,
      },
      body: JSON.stringify({ name: `Perm Addon ${Date.now()}`, pricePaise: 50000 }),
    });
    const addonId = ((await addonRes.json()) as { data: { id: string } }).data.id;
    createdAddonIds.push(addonId);

    // STAFF gets 403 when trying to update price on experience, package, or addon
    const staffPatchExpPrice = await fetch(
      `${baseUrl}/api/admin/catalogue/experiences/${expData.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: env.APP_URL,
          Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
        },
        body: JSON.stringify({ updatedAt: expData.updatedAt, basePricePaise: 100 }),
      },
    );
    expect(staffPatchExpPrice.status).toBe(403);

    const staffPatchPkgPrice = await fetch(
      `${baseUrl}/api/admin/catalogue/experiences/${expData.id}/packages/${pkgId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: env.APP_URL,
          Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
        },
        body: JSON.stringify({ pricePaise: 100 }),
      },
    );
    expect(staffPatchPkgPrice.status).toBe(403);

    const staffPatchAddonPrice = await fetch(`${baseUrl}/api/admin/catalogue/addons/${addonId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({ pricePaise: 100 }),
    });
    expect(staffPatchAddonPrice.status).toBe(403);

    // STAFF CAN edit text (200)
    const staffEditText = await fetch(
      `${baseUrl}/api/admin/catalogue/experiences/${expData.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Origin: env.APP_URL,
          Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
        },
        body: JSON.stringify({ updatedAt: expData.updatedAt, title: 'Updated Title By Staff' }),
      },
    );
    expect(staffEditText.status).toBe(200);

    // Re-using stale expData.updatedAt now returns 409 CONFLICT
    const staleRes = await fetch(`${baseUrl}/api/admin/catalogue/experiences/${expData.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({ updatedAt: expData.updatedAt, title: 'Stale Update' }),
    });
    expect(staleRes.status).toBe(409);
  });
});
