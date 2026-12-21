import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/db.js';
import { getEnv } from '../src/lib/env.js';
import { SESSION_COOKIE_NAME } from '../src/lib/cookies.js';
import {
  hashOtpCode,
  OTP_VERIFY_LOCKOUT_MS,
  sendCustomerOtp,
  verifyCustomerOtp,
} from '../src/modules/auth/otp.service.js';
import { hashSessionToken, loginAdminOrStaff } from '../src/modules/auth/service.js';
import type { SmsProvider } from '../src/lib/sms/index.js';

describe('Customer OTP Auth, Profile & Addresses DB Integration Tests', () => {
  let server: Server;
  let baseUrl: string;
  const testPhones = ['9999010001', '9999010002', '9999010003', '9999010004', '9999010005', '9999010006'];
  const createdPhones: string[] = [];
  const createdIps = ['10.99.0.1', '10.99.0.2', '10.99.0.3', '10.99.0.4', '10.99.0.5'];

  async function cleanupTestRows() {
    const phones = Array.from(new Set([...testPhones, ...createdPhones]));
    const users = await prisma.user.findMany({
      where: { phone: { in: phones } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    }
    await prisma.otpCode.deleteMany({ where: { phone: { in: phones } } });
    await prisma.user.deleteMany({ where: { phone: { in: phones } } });
    await prisma.rateLimit.deleteMany({
      where: {
        OR: [
          ...phones.map((p) => ({ key: { contains: p } })),
          ...createdIps.map((ip) => ({ key: { contains: ip } })),
        ],
      },
    });
  }

  beforeAll(async () => {
    await cleanupTestRows();
    const env = getEnv();
    const app = createApp(env);
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await cleanupTestRows();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  function makeTestPhone(suffix: string): string {
    const phone = `99990${suffix}`.slice(0, 10);
    createdPhones.push(phone);
    return phone;
  }

  function makeCapturingSmsProvider(): { provider: SmsProvider; codes: string[] } {
    const codes: string[] = [];
    return {
      codes,
      provider: {
        async sendOtp(_phone: string, code: string) {
          codes.push(code);
        },
      },
    };
  }

  it('returns the same send response shape for new and existing numbers and enforces 30s cooldown & 3/15m limit', async () => {
    const phone = makeTestPhone('10001');
    const sms = makeCapturingSmsProvider();
    const t0 = new Date('2026-12-21T10:00:00Z');

    const res1 = await sendCustomerOtp({ phone }, { ip: createdIps[0]! }, { smsProvider: sms.provider, now: t0 });
    expect(res1).toEqual({ sent: true, cooldownSeconds: 30, expiresInSeconds: 300 });

    // Cooldown (< 30s)
    await expect(
      sendCustomerOtp(
        { phone },
        { ip: createdIps[0]! },
        { smsProvider: sms.provider, now: new Date(t0.getTime() + 10_000) },
      ),
    ).rejects.toThrow(/wait 30 seconds/i);

    // 2nd and 3rd sends after cooldown
    const res2 = await sendCustomerOtp(
      { phone },
      { ip: createdIps[0]! },
      { smsProvider: sms.provider, now: new Date(t0.getTime() + 35_000) },
    );
    expect(res2).toEqual(res1);

    await sendCustomerOtp(
      { phone },
      { ip: createdIps[0]! },
      { smsProvider: sms.provider, now: new Date(t0.getTime() + 70_000) },
    );

    // 4th send within 15 minutes hits per-phone limit
    await expect(
      sendCustomerOtp(
        { phone },
        { ip: createdIps[0]! },
        { smsProvider: sms.provider, now: new Date(t0.getTime() + 105_000) },
      ),
    ).rejects.toThrow(/Too many attempts/i);
  });

  it('rejects expired OTPs and locks out after 5 wrong verify attempts, allowing a new OTP after lock expires', async () => {
    const phone = makeTestPhone('10002');
    const sms = makeCapturingSmsProvider();
    const t0 = new Date('2026-12-21T11:00:00Z');

    await sendCustomerOtp({ phone }, { ip: createdIps[1]! }, { smsProvider: sms.provider, now: t0 });
    const code = sms.codes[0]!;

    // Expired after 5 minutes
    await expect(
      verifyCustomerOtp(
        { phone, code },
        { ip: createdIps[1]! },
        { now: new Date(t0.getTime() + 5 * 60 * 1000 + 1000) },
      ),
    ).rejects.toThrow(/Invalid or expired OTP/);

    // Fresh OTP for lockout test
    const t1 = new Date(t0.getTime() + 6 * 60 * 1000);
    await sendCustomerOtp({ phone }, { ip: createdIps[1]! }, { smsProvider: sms.provider, now: t1 });
    const code2 = sms.codes[1]!;

    // 4 more failed attempts (1 from expired test + 4 here = 5)
    for (let i = 0; i < 4; i++) {
      await expect(
        verifyCustomerOtp({ phone, code: '000000' }, { ip: createdIps[1]! }, { now: t1 }),
      ).rejects.toThrow(/Invalid or expired OTP/);
    }

    // 6th attempt even with correct code is locked
    await expect(
      verifyCustomerOtp({ phone, code: code2 }, { ip: createdIps[1]! }, { now: t1 }),
    ).rejects.toThrow(/Too many attempts/i);

    // After 15m lock expires, a new OTP can be requested and verified
    const afterLock = new Date(t1.getTime() + OTP_VERIFY_LOCKOUT_MS + 1000);
    await sendCustomerOtp(
      { phone },
      { ip: createdIps[1]! },
      { smsProvider: sms.provider, now: afterLock },
    );
    const code3 = sms.codes[2]!;
    const verified = await verifyCustomerOtp(
      { phone, code: code3 },
      { ip: createdIps[1]! },
      { now: afterLock },
    );
    expect(verified.user.phone).toBe(phone);
    expect(verified.user.role).toBe('CUSTOMER');
  });

  it('prevents double-use of an OTP under parallel verifies and handles first-login race cleanly', async () => {
    const phone = makeTestPhone('10003');
    const sms = makeCapturingSmsProvider();
    const t0 = new Date('2026-12-21T12:00:00Z');

    await sendCustomerOtp({ phone }, { ip: createdIps[2]! }, { smsProvider: sms.provider, now: t0 });
    const code = sms.codes[0]!;

    const results = await Promise.allSettled([
      verifyCustomerOtp({ phone, code }, { ip: createdIps[2]! }, { now: t0 }),
      verifyCustomerOtp({ phone, code }, { ip: createdIps[2]! }, { now: t0 }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const users = await prisma.user.findMany({ where: { phone } });
    expect(users).toHaveLength(1);
    const sessions = await prisma.session.findMany({ where: { userId: users[0]!.id } });
    expect(sessions).toHaveLength(1);
  });

  it('returns the same generic failure for inactive users and enforces role boundaries & logout', async () => {
    const env = getEnv();
    const phone = makeTestPhone('10004');
    const sms = makeCapturingSmsProvider();
    const t0 = new Date('2026-12-21T13:00:00Z');

    // Create inactive customer
    await prisma.user.create({
      data: { phone, role: 'CUSTOMER', isActive: false },
    });

    await sendCustomerOtp({ phone }, { ip: createdIps[3]! }, { smsProvider: sms.provider, now: t0 });
    await expect(
      verifyCustomerOtp({ phone, code: sms.codes[0]! }, { ip: createdIps[3]! }, { now: t0 }),
    ).rejects.toThrow(/Invalid or expired OTP/);

    // Activate and log in via HTTP
    await prisma.user.update({ where: { phone }, data: { isActive: true } });
    const activeOtp = '654321';
    await prisma.otpCode.create({
      data: {
        phone,
        codeHash: hashOtpCode(phone, activeOtp, env.SESSION_SECRET),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });

    const verifyRes = await fetch(`${baseUrl}/api/auth/otp/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
      },
      body: JSON.stringify({ phone, code: activeOtp }),
    });
    expect(verifyRes.status).toBe(200);
    const setCookie = verifyRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    const cookieHeader = setCookie.split(';')[0]!;
    const rawToken = cookieHeader.slice(`${SESSION_COOKIE_NAME}=`.length);

    // Customer cannot access /api/admin/* routes
    const adminProbeRes = await fetch(`${baseUrl}/api/admin/_probe/bookings`, {
      headers: { cookie: cookieHeader },
    });
    expect(adminProbeRes.status).toBe(403);

    // Customer can access /api/me
    const meRes = await fetch(`${baseUrl}/api/me`, {
      headers: { cookie: cookieHeader },
    });
    expect(meRes.status).toBe(200);

    // Admin session cannot access /api/me
    const adminLogin = await loginAdminOrStaff(
      { email: env.ADMIN_EMAIL.toLowerCase(), password: env.ADMIN_PASSWORD },
      { ip: createdIps[3]! },
    );
    const adminOnMeRes = await fetch(`${baseUrl}/api/me`, {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${adminLogin.token}` },
    });
    expect(adminOnMeRes.status).toBe(403);

    // Customer logout deletes session row
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        cookie: cookieHeader,
        Origin: env.APP_URL,
      },
    });
    expect(logoutRes.status).toBe(200);
    const sessionRow = await prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(rawToken) },
    });
    expect(sessionRow).toBeNull();
  });

  it('enforces profile rules (409 duplicate email) and address CRUD (max 10, cross-user 404, transactional default)', async () => {
    const env = getEnv();
    const phoneA = makeTestPhone('10005');
    const phoneB = makeTestPhone('10006');
    const sms = makeCapturingSmsProvider();

    await sendCustomerOtp({ phone: phoneA }, { ip: createdIps[4]! }, { smsProvider: sms.provider });
    const loginA = await verifyCustomerOtp({ phone: phoneA, code: sms.codes[0]! }, { ip: createdIps[4]! });

    await sendCustomerOtp({ phone: phoneB }, { ip: createdIps[4]! }, { smsProvider: sms.provider });
    const loginB = await verifyCustomerOtp({ phone: phoneB, code: sms.codes[1]! }, { ip: createdIps[4]! });

    const cookieA = `${SESSION_COOKIE_NAME}=${loginA.token}`;
    const cookieB = `${SESSION_COOKIE_NAME}=${loginB.token}`;

    // Profile update + duplicate email 409
    const patchA = await fetch(`${baseUrl}/api/me`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_URL, cookie: cookieA },
      body: JSON.stringify({ name: 'Riya Sharma', email: 'riya.unique@example.com' }),
    });
    expect(patchA.status).toBe(200);

    const patchBDup = await fetch(`${baseUrl}/api/me`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_URL, cookie: cookieB },
      body: JSON.stringify({ name: 'Other User', email: 'riya.unique@example.com' }),
    });
    expect(patchBDup.status).toBe(409);

    // Addresses: first becomes default; 11th rejected; cross-user returns 404
    const firstAddrRes = await fetch(`${baseUrl}/api/me/addresses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_URL, cookie: cookieA },
      body: JSON.stringify({
        label: 'Home',
        line1: '101 Sea Breeze',
        area: 'Bandra West',
        pincode: '400050',
      }),
    });
    expect(firstAddrRes.status).toBe(201);
    const firstAddr = ((await firstAddrRes.json()) as { data: { address: { id: string; isDefault: boolean } } }).data.address;
    expect(firstAddr.isDefault).toBe(true);

    // Cross-user PATCH returns 404
    const crossPatch = await fetch(`${baseUrl}/api/me/addresses/${firstAddr.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_URL, cookie: cookieB },
      body: JSON.stringify({ label: 'Hacked' }),
    });
    expect(crossPatch.status).toBe(404);

    // Create 9 more (total 10), then 11th fails
    for (let i = 2; i <= 10; i++) {
      const r = await fetch(`${baseUrl}/api/me/addresses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: env.APP_URL, cookie: cookieA },
        body: JSON.stringify({
          label: `Addr ${i}`,
          line1: `${i}00 Marine Drive`,
          area: 'Churchgate',
          pincode: '400001',
          isDefault: i === 2,
        }),
      });
      expect(r.status).toBe(201);
    }

    const eleventh = await fetch(`${baseUrl}/api/me/addresses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_URL, cookie: cookieA },
      body: JSON.stringify({
        label: 'Addr 11',
        line1: '1100 Marine Drive',
        area: 'Churchgate',
        pincode: '400001',
      }),
    });
    expect(eleventh.status).toBe(400);
  });
});
