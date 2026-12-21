import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDaysToYmd, getTodayIST, ymdToDbDate } from '@celebration/shared';
import { createApp } from '../src/app.js';
import { SESSION_COOKIE_NAME } from '../src/lib/cookies.js';
import { prisma } from '../src/lib/db.js';
import { getEnv } from '../src/lib/env.js';
import { hashSessionToken } from '../src/modules/auth/service.js';
import { getPublicExperienceSlots } from '../src/modules/availability/public.service.js';
import { generateSlotsForRange } from '../src/modules/availability/service.js';

/**
 * Availability, Slot Generation & Settings DB integration tests: REQUIRE PostgreSQL.
 * Creates and cleans up only its own test rows (never touches seeded data).
 */
describe('Availability & Settings DB integration tests (requires PostgreSQL)', () => {
  const env = getEnv();
  const app = createApp(env);
  let server: ReturnType<typeof app.listen>;
  let baseUrl = '';

  const ts = Date.now();
  const adminEmail = `avail.admin.${ts}@celebration.test`;
  const staffEmail = `avail.staff.${ts}@celebration.test`;
  const customerPhone = `+9198${String(ts).slice(-8)}`;

  let adminId = '';
  let staffId = '';
  let customerId = '';
  let adminToken = '';
  let staffToken = '';
  let expId = '';
  let pkgId = '';

  beforeAll(async () => {
    server = app.listen(0);
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const passwordHash = await bcrypt.hash('TestPassword1234!', 10);
    const admin = await prisma.user.create({
      data: { role: 'ADMIN', email: adminEmail, passwordHash, isActive: true, name: 'Avail Admin' },
    });
    const staff = await prisma.user.create({
      data: { role: 'STAFF', email: staffEmail, passwordHash, isActive: true, name: 'Avail Staff' },
    });
    const customer = await prisma.user.create({
      data: { role: 'CUSTOMER', phone: customerPhone, isActive: true, name: 'Avail Cust' },
    });

    adminId = admin.id;
    staffId = staff.id;
    customerId = customer.id;
    adminToken = crypto.randomBytes(32).toString('hex');
    staffToken = crypto.randomBytes(32).toString('hex');

    await prisma.session.createMany({
      data: [
        { userId: adminId, tokenHash: hashSessionToken(adminToken), expiresAt: new Date(Date.now() + 3_600_000) },
        { userId: staffId, tokenHash: hashSessionToken(staffToken), expiresAt: new Date(Date.now() + 3_600_000) },
      ],
    });

    const exp = await prisma.experience.create({
      data: {
        title: `Avail Exp ${ts}`,
        slug: `avail-exp-${ts}`,
        shortDescription: 'Availability test experience',
        description: 'Plain text description',
        basePricePaise: 199900,
        durationMinutes: 60,
        minLeadHours: 6,
        isActive: true,
        packages: {
          create: [{ name: 'Std', pricePaise: 199900, inclusions: ['Decor'], isActive: true }],
        },
      },
      include: { packages: true },
    });
    expId = exp.id;
    pkgId = exp.packages[0]!.id;
  });

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { experienceId: expId } });
    await prisma.slot.deleteMany({ where: { experienceId: expId } });
    await prisma.slotTemplate.deleteMany({ where: { experienceId: expId } });
    await prisma.package.deleteMany({ where: { experienceId: expId } });
    await prisma.experience.deleteMany({ where: { id: expId } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: [adminId, staffId] } } });
    await prisma.session.deleteMany({ where: { userId: { in: [adminId, staffId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, staffId, customerId] } } });
    server?.close();
    await prisma.$disconnect();
  });

  it('generates slots idempotently under parallel calls, preserves manual overrides on capacity edit, and handles cancelled booking on deactivate', async () => {
    // Create 2 templates
    const t1Res = await fetch(`${baseUrl}/api/admin/availability/templates`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({
        experienceId: expId,
        startTime: '11:00',
        endTime: '13:00',
        defaultCapacity: 2,
      }),
    });
    expect(t1Res.status).toBe(201);
    const t1Id = ((await t1Res.json()) as { data: { template: { id: string } } }).data.template.id;

    // Parallel generation -> no duplicates
    const fixedNow = new Date('2026-12-21T04:00:00.000Z'); // 09:30 IST on Dec 21
    const [r1, r2] = await Promise.all([
      generateSlotsForRange({ experienceId: expId, days: 3, now: fixedNow }),
      generateSlotsForRange({ experienceId: expId, days: 3, now: fixedNow }),
    ]);
    expect(r1.createdCount + r2.createdCount).toBe(3);

    const slots = await prisma.slot.findMany({
      where: { templateId: t1Id },
      orderBy: { slotDate: 'asc' },
    });
    expect(slots.length).toBe(3);

    // Override capacity manually on slot[0] -> 5
    await prisma.slot.update({ where: { id: slots[0]!.id }, data: { capacity: 5 } });

    // Edit template defaultCapacity 2 -> 4: updates slots[1], slots[2], skips manual override slots[0]
    const patchTplRes = await fetch(`${baseUrl}/api/admin/availability/templates/${t1Id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({ defaultCapacity: 4 }),
    });
    expect(patchTplRes.status).toBe(200);
    const patchTplData = (
      (await patchTplRes.json()) as {
        data: { slotsUpdated: number; slotsSkipped: number };
      }
    ).data;
    expect(patchTplData.slotsUpdated).toBe(2);
    expect(patchTplData.slotsSkipped).toBe(1);
    const overridden = await prisma.slot.findUnique({ where: { id: slots[0]!.id } });
    expect(overridden?.capacity).toBe(5);

    // Attach a CANCELLED booking to slots[1] -> deactivating template must NOT crash & keeps slots[1]
    await prisma.booking.create({
      data: {
        bookingCode: `CB-${ts}`,
        userId: customerId,
        experienceId: expId,
        packageId: pkgId,
        slotId: slots[1]!.id,
        status: 'CANCELLED',
        paymentStatus: 'PENDING',
        eventDate: slots[1]!.slotDate,
        startTime: slots[1]!.startTime,
        packageNameSnapshot: 'Std',
        packagePricePaise: 199900,
        contactName: 'Secret Name',
        contactPhone: customerPhone,
        addressLine: 'Bandra',
        area: 'Bandra West',
        pincode: '400050',
        subtotalPaise: 199900,
        totalPaise: 199900,
        advanceDuePaise: 99950,
      },
    });

    const deactRes = await fetch(`${baseUrl}/api/admin/availability/templates/${t1Id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({ isActive: false }),
    });
    expect(deactRes.status).toBe(200);
    // slots[1] is kept because a booking references it, slots[0] & slots[2] deleted
    expect(await prisma.slot.findUnique({ where: { id: slots[1]!.id } })).not.toBeNull();
    expect(await prisma.slot.findUnique({ where: { id: slots[0]!.id } })).toBeNull();

    // Public GET must hide deactivated template's slots even if they still exist in DB
    const pub = await getPublicExperienceSlots(expId, '2026-12-21', '2026-12-25', fixedNow);
    expect(pub.slots.some((s) => s.id === slots[1]!.id)).toBe(false);
  });

  it('enforces capacity >= booked_count (409), date-block warning without customer PII, lead-time/horizon, and settings/RBAC', async () => {
    const todayIST = getTodayIST();
    const futureDate = addDaysToYmd(todayIST, 2);

    const t2Res = await fetch(`${baseUrl}/api/admin/availability/templates`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({
        experienceId: expId,
        startTime: '15:00',
        endTime: '17:00',
        defaultCapacity: 2,
      }),
    });
    const t2Id = ((await t2Res.json()) as { data: { template: { id: string } } }).data.template.id;

    const slot = await prisma.slot.create({
      data: {
        experienceId: expId,
        templateId: t2Id,
        slotDate: ymdToDbDate(futureDate),
        startTime: '15:00',
        endTime: '17:00',
        capacity: 2,
        bookedCount: 2,
        isBlocked: false,
      },
    });

    await prisma.booking.create({
      data: {
        bookingCode: `ACT-${ts}`,
        userId: customerId,
        experienceId: expId,
        packageId: pkgId,
        slotId: slot.id,
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        eventDate: slot.slotDate,
        startTime: slot.startTime,
        packageNameSnapshot: 'Std',
        packagePricePaise: 199900,
        contactName: 'Private Customer Name',
        contactPhone: customerPhone,
        addressLine: 'Secret Address',
        area: 'Bandra West',
        pincode: '400050',
        subtotalPaise: 199900,
        totalPaise: 199900,
        advanceDuePaise: 99950,
      },
    });

    // Capacity below bookedCount (2) -> 409
    const capRes = await fetch(`${baseUrl}/api/admin/availability/slots/${slot.id}/capacity`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({ capacity: 1 }),
    });
    expect(capRes.status).toBe(409);

    // Date-level block -> warning lists bookingCode/eventDate/startTime/status, NO customer PII
    const blockDateRes = await fetch(`${baseUrl}/api/admin/availability/slots/block-date`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({ experienceId: expId, slotDate: futureDate, isBlocked: true }),
    });
    expect(blockDateRes.status).toBe(200);
    const blockText = await blockDateRes.text();
    expect(blockText).toContain(`ACT-${ts}`);
    expect(blockText).not.toContain('Private Customer Name');
    expect(blockText).not.toContain(customerPhone);

    // Beyond horizon (> slot_generation_days) -> creates nothing
    const farFrom = addDaysToYmd(todayIST, 200);
    const farTo = addDaysToYmd(todayIST, 210);
    const farRes = await fetch(
      `${baseUrl}/api/experiences/${expId}/slots?from=${farFrom}&to=${farTo}`,
    );
    expect(farRes.status).toBe(200);
    const farData = ((await farRes.json()) as { data: { slots: unknown[] } }).data;
    expect(farData.slots.length).toBe(0);

    // STAFF gets 403 on settings & service-areas; ADMIN gets 400 on unknown settings key
    const staffSetRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${staffToken}`,
      },
      body: JSON.stringify({ hold_minutes: 15 }),
    });
    expect(staffSetRes.status).toBe(403);

    const adminBadSetRes = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_URL,
        Cookie: `${SESSION_COOKIE_NAME}=${adminToken}`,
      },
      body: JSON.stringify({ unknown_setting_key: 123 }),
    });
    expect(adminBadSetRes.status).toBe(400);

    // Public endpoints never leak owner_email or advance_percentage
    const pubHomeText = await (await fetch(`${baseUrl}/api/public/home`)).text();
    expect(pubHomeText).not.toContain('owner_email');
    expect(pubHomeText).not.toContain('advance_percentage');
  });
});
