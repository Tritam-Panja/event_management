import type { AddressInfo } from 'node:net';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { getEnv } from '../src/lib/env.js';
import { SESSION_COOKIE_NAME } from '../src/lib/cookies.js';
import { hashSessionToken } from '../src/modules/auth/service.js';

/**
 * Database integration tests: REQUIRE a running PostgreSQL database.
 * Run with: npm run test:integration -w @celebration/api
 */
describe('Auth DB integration tests (requires PostgreSQL)', () => {
  const env = getEnv();
  const app = createApp(env);
  let server: ReturnType<typeof app.listen>;
  let baseUrl = '';

  const adminEmail = 'int.admin@celebration.test';
  const staffEmail = 'int.staff@celebration.test';
  const customerPhone = '+919999900001';
  const testPassword = 'TestPassword1234!';

  let adminId = '';
  let staffId = '';
  let customerId = '';

  beforeAll(async () => {
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const passwordHash = await bcrypt.hash(testPassword, 10);

    const admin = await prisma.user.upsert({
      where: { email: adminEmail },
      update: { role: 'ADMIN', passwordHash, isActive: true, name: 'Int Admin' },
      create: { role: 'ADMIN', email: adminEmail, passwordHash, isActive: true, name: 'Int Admin' },
    });
    adminId = admin.id;

    const staff = await prisma.user.upsert({
      where: { email: staffEmail },
      update: { role: 'STAFF', passwordHash, isActive: true, name: 'Int Staff' },
      create: { role: 'STAFF', email: staffEmail, passwordHash, isActive: true, name: 'Int Staff' },
    });
    staffId = staff.id;

    const customer = await prisma.user.upsert({
      where: { phone: customerPhone },
      update: { role: 'CUSTOMER', isActive: true, name: 'Int Customer' },
      create: { role: 'CUSTOMER', phone: customerPhone, isActive: true, name: 'Int Customer' },
    });
    customerId = customer.id;
  });

  beforeEach(async () => {
    await prisma.session.deleteMany({
      where: { userId: { in: [adminId, staffId, customerId] } },
    });
    await prisma.rateLimit.deleteMany({
      where: { key: { startsWith: 'auth:login:' } },
    });
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [adminId, staffId, customerId] } },
    });
    await prisma.session.deleteMany({
      where: { userId: { in: [adminId, staffId, customerId] } },
    });
    await prisma.rateLimit.deleteMany({
      where: { key: { startsWith: 'auth:login:' } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [adminId, staffId, customerId] } },
    });
    server?.close();
    await prisma.$disconnect();
  });

  function extractCookie(res: globalThis.Response): string {
    const setCookie = res.headers.get('set-cookie') ?? '';
    const match = setCookie.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
    return match?.[1] ?? '';
  }

  it('logs in ADMIN, returns /api/auth/me, and deletes session on logout', async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
      },
      body: JSON.stringify({ email: adminEmail, password: testPassword }),
    });

    expect(loginRes.status).toBe(200);
    const token = extractCookie(loginRes);
    expect(token.length).toBeGreaterThan(20);

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` },
    });
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as { ok: true; data: { user: { role: string } } };
    expect(meJson.data.user.role).toBe('ADMIN');

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${token}`,
      },
    });
    expect(logoutRes.status).toBe(200);

    const sessionInDb = await prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
    });
    expect(sessionInDb).toBeNull();
  });

  it('rejects wrong password and locks out after 5 failures even for correct password', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`${baseUrl}/api/auth/admin/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: env.APP_URL,
        },
        body: JSON.stringify({ email: adminEmail, password: 'WrongPassword123!' }),
      });
      expect(res.status).toBe(401);
    }

    // 6th attempt with the CORRECT password must still be refused with 429
    const lockedRes = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
      },
      body: JSON.stringify({ email: adminEmail, password: testPassword }),
    });
    expect(lockedRes.status).toBe(429);
  });

  it('rejects expired sessions on /api/auth/me', async () => {
    const rawToken = crypto.randomBytes(32).toString('hex');
    await prisma.session.create({
      data: {
        userId: adminId,
        tokenHash: hashSessionToken(rawToken),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${rawToken}` },
    });
    expect(meRes.status).toBe(401);
  });

  it('allows STAFF on bookings probe (200) and denies STAFF on audit probe (403)', async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
      },
      body: JSON.stringify({ email: staffEmail, password: testPassword }),
    });
    expect(loginRes.status).toBe(200);
    const token = extractCookie(loginRes);

    const bookingsRes = await fetch(`${baseUrl}/api/admin/_probe/bookings`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` },
    });
    expect(bookingsRes.status).toBe(200);

    const auditRes = await fetch(`${baseUrl}/api/admin/_probe/audit`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` },
    });
    expect(auditRes.status).toBe(403);
  });

  it('denies CUSTOMER sessions on admin probe routes (403)', async () => {
    const rawToken = crypto.randomBytes(32).toString('hex');
    await prisma.session.create({
      data: {
        userId: customerId,
        tokenHash: hashSessionToken(rawToken),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    const bookingsRes = await fetch(`${baseUrl}/api/admin/_probe/bookings`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${rawToken}` },
    });
    expect(bookingsRes.status).toBe(403);
  });
});
