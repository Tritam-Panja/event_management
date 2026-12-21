import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDaysToYmd, getTodayIST, ymdToDbDate } from '@celebration/shared';
import { createApp } from '../src/app.js';
import { SESSION_COOKIE_NAME } from '../src/lib/cookies.js';
import { prisma } from '../src/lib/db.js';
import { getEnv } from '../src/lib/env.js';
import { hashSessionToken } from '../src/modules/auth/service.js';
import { expireHold } from '../src/modules/booking/expiry.js';
import { calculateServerPricing } from '../src/modules/booking/pricing.js';
import { createBooking } from '../src/modules/booking/service.js';

describe('Pricing, Coupons, Hold Expiry & Booking Concurrency DB Integration Tests', () => {
  let server: Server;
  let baseUrl: string;
  let cityId: string;
  let expId: string;
  let pkgId: string;
  let addonId: string;
  let areaPincode: string;
  const createdUserIds: string[] = [];
  const createdSlotIds: string[] = [];
  const createdCouponIds: string[] = [];
  let templateId: string;

  async function createCustomerWithSession(phoneSuffix: string) {
    const phone = `98880${phoneSuffix}`.slice(0, 10);
    const user = await prisma.user.create({
      data: {
        role: 'CUSTOMER',
        name: `Test Customer ${phoneSuffix}`,
        phone,
        isActive: true,
      },
    });
    createdUserIds.push(user.id);

    const token = crypto.randomBytes(32).toString('hex');
    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        ip: '127.0.0.1',
      },
    });

    return { user, token, cookie: `${SESSION_COOKIE_NAME}=${token}` };
  }

  beforeAll(async () => {
    const env = getEnv();
    const app = createApp(env);
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const city = await prisma.city.findFirstOrThrow();
    cityId = city.id;

    areaPincode = '409991';
    await prisma.serviceArea.upsert({
      where: { pincode: areaPincode },
      create: {
        cityId,
        pincode: areaPincode,
        areaName: 'Test Bandra Zone',
        travelChargePaise: 50000, // ₹500
        isActive: true,
      },
      update: { travelChargePaise: 50000, isActive: true },
    });

    const exp = await prisma.experience.create({
      data: {
        title: 'Booking Test Experience',
        slug: `booking-test-exp-${Date.now()}`,
        shortDescription: 'Test short',
        description: 'Test description',
        basePricePaise: 200000,
        durationMinutes: 120,
        minLeadHours: 2,
        customisationFields: [
          { key: 'banner_name', label: 'Banner Name', type: 'text', required: true },
        ],
        isActive: true,
      },
    });
    expId = exp.id;

    const pkg = await prisma.package.create({
      data: {
        experienceId: expId,
        name: 'Standard Setup',
        pricePaise: 200100, // ₹2001
        inclusions: ['Balloons'],
        isActive: true,
      },
    });
    pkgId = pkg.id;

    const addon = await prisma.addon.create({
      data: {
        name: 'Fairy Lights',
        pricePaise: 50000, // ₹500
        isActive: true,
      },
    });
    addonId = addon.id;
    await prisma.experienceAddon.create({
      data: { experienceId: expId, addonId },
    });

    const tpl = await prisma.slotTemplate.create({
      data: {
        experienceId: expId,
        startTime: '18:00',
        endTime: '20:00',
        defaultCapacity: 1,
        isActive: true,
      },
    });
    templateId = tpl.id;
  });

  afterAll(async () => {
    const bookings = await prisma.booking.findMany({
      where: { experienceId: expId },
      select: { id: true },
    });
    const bookingIds = bookings.map((b) => b.id);
    if (bookingIds.length > 0) {
      await prisma.couponRedemption.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await prisma.bookingAddon.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await prisma.bookingStatusHistory.deleteMany({ where: { bookingId: { in: bookingIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: bookingIds } } });
    }
    if (createdCouponIds.length > 0) {
      await prisma.coupon.deleteMany({ where: { id: { in: createdCouponIds } } });
    }
    if (createdSlotIds.length > 0) {
      await prisma.slot.deleteMany({ where: { id: { in: createdSlotIds } } });
    }
    if (templateId) {
      await prisma.slotTemplate.deleteMany({ where: { id: templateId } });
    }
    if (expId) {
      await prisma.experienceAddon.deleteMany({ where: { experienceId: expId } });
      await prisma.package.deleteMany({ where: { experienceId: expId } });
      await prisma.experience.deleteMany({ where: { id: expId } });
    }
    if (addonId) {
      await prisma.addon.deleteMany({ where: { id: addonId } });
    }
    if (areaPincode) {
      await prisma.serviceArea.deleteMany({ where: { pincode: areaPincode } });
    }
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: createdUserIds } } });
      await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function createTestSlot(dayOffset: number, capacity: number, startTime = '18:00') {
    const slotDateYmd = addDaysToYmd(getTodayIST(), dayOffset);
    const slot = await prisma.slot.create({
      data: {
        experienceId: expId,
        templateId,
        slotDate: ymdToDbDate(slotDateYmd),
        startTime,
        endTime: '20:00',
        capacity,
        bookedCount: 0,
        isBlocked: false,
      },
    });
    createdSlotIds.push(slot.id);
    return slot;
  }

  it('calculates percent & flat discounts on package+addons only, rejects <100 paise totals, and handles coupon validation', async () => {
    const pctCoupon = await prisma.coupon.create({
      data: {
        code: `PCT15_${Date.now()}`,
        discountType: 'PERCENT',
        value: 15,
        maxDiscountPaise: 30000, // ₹300 cap
        minOrderPaise: 100000,
        isActive: true,
      },
    });
    createdCouponIds.push(pctCoupon.id);

    const freeCoupon = await prisma.coupon.create({
      data: {
        code: `FREE100_${Date.now()}`,
        discountType: 'PERCENT',
        value: 100,
        minOrderPaise: 0,
        isActive: true,
      },
    });
    createdCouponIds.push(freeCoupon.id);

    // Package 200100 + Addon 50000 = 250100 subtotal; 15% = 37515 -> capped at 30000.
    // Travel 50000 is excluded from discount! Total = 250100 + 50000 - 30000 = 270100.
    const quote = await calculateServerPricing(prisma, {
      experienceId: expId,
      packageId: pkgId,
      addons: [{ addonId, quantity: 1 }],
      pincode: areaPincode,
      couponCode: pctCoupon.code.toLowerCase(), // case-insensitive
      requireServiceablePincode: true,
    });
    expect(quote.discountPaise).toBe(30000);
    expect(quote.totalPaise).toBe(270100);

    // 100% coupon with 0 travel charge (not serviceable pincode check skipped? no, use pincode 400001 which has 0 travel or create 0-travel pincode)
    const zeroTravelPin = '409992';
    await prisma.serviceArea.upsert({
      where: { pincode: zeroTravelPin },
      create: { cityId, pincode: zeroTravelPin, areaName: 'Free Zone', travelChargePaise: 0, isActive: true },
      update: { travelChargePaise: 0, isActive: true },
    });

    const slot = await createTestSlot(5, 2, '11:00');
    const { user } = await createCustomerWithSession('0001');

    try {
      await expect(
        createBooking(
          user.id,
          {
            experienceId: expId,
            packageId: pkgId,
            slotId: slot.id,
            pincode: zeroTravelPin,
            addressLine: '101 Marine Drive',
            area: 'Free Zone',
            contactName: 'Test User',
            customisationAnswers: { banner_name: 'Riya' },
            couponCode: freeCoupon.code,
          },
          crypto.randomUUID(),
        ),
      ).rejects.toThrow(/Minimum payable booking amount is ₹1/);
    } finally {
      await prisma.serviceArea.deleteMany({ where: { pincode: zeroTravelPin } });
    }
  });

  it('allows exactly 1 winner out of 20 concurrent booking requests for the last slot', async () => {
    const slot = await createTestSlot(6, 1, '12:00');
    const customers = await Promise.all(
      Array.from({ length: 20 }, (_, i) => createCustomerWithSession(String(100 + i))),
    );

    const results = await Promise.all(
      customers.map((c) =>
        fetch(`${baseUrl}/api/bookings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: getEnv().APP_URL,
            Cookie: c.cookie,
            'Idempotency-Key': crypto.randomUUID(),
          },
          body: JSON.stringify({
            experienceId: expId,
            packageId: pkgId,
            slotId: slot.id,
            pincode: areaPincode,
            addressLine: '101 Hill Road',
            area: 'Bandra',
            contactName: c.user.name ?? 'Customer',
            customisationAnswers: { banner_name: 'Party' },
          }),
        }),
      ),
    );

    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(19);

    const refreshedSlot = await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } });
    expect(refreshedSlot.bookedCount).toBe(1);
  });

  it('enforces coupon max_uses=1 race, per_user_limit=1 race, and same-user same-slot partial unique index', async () => {
    const maxOneCoupon = await prisma.coupon.create({
      data: {
        code: `ONEUSE_${Date.now()}`,
        discountType: 'FLAT',
        value: 10000,
        minOrderPaise: 0,
        maxUses: 1,
        isActive: true,
      },
    });
    createdCouponIds.push(maxOneCoupon.id);

    const slotA = await createTestSlot(7, 5, '13:00');
    const u1 = await createCustomerWithSession('0201');
    const u2 = await createCustomerWithSession('0202');

    const maxOneResults = await Promise.allSettled([
      createBooking(
        u1.user.id,
        {
          experienceId: expId,
          packageId: pkgId,
          slotId: slotA.id,
          pincode: areaPincode,
          addressLine: '1 Road',
          area: 'Bandra',
          contactName: 'U1',
          customisationAnswers: { banner_name: 'A' },
          couponCode: maxOneCoupon.code,
        },
        crypto.randomUUID(),
      ),
      createBooking(
        u2.user.id,
        {
          experienceId: expId,
          packageId: pkgId,
          slotId: slotA.id,
          pincode: areaPincode,
          addressLine: '2 Road',
          area: 'Bandra',
          contactName: 'U2',
          customisationAnswers: { banner_name: 'B' },
          couponCode: maxOneCoupon.code,
        },
        crypto.randomUUID(),
      ),
    ]);
    expect(maxOneResults.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(maxOneResults.filter((r) => r.status === 'rejected')).toHaveLength(1);

    // Per-user limit = 1 across two different slots
    const perUserCoupon = await prisma.coupon.create({
      data: {
        code: `PERUSER_${Date.now()}`,
        discountType: 'FLAT',
        value: 10000,
        minOrderPaise: 0,
        perUserLimit: 1,
        isActive: true,
      },
    });
    createdCouponIds.push(perUserCoupon.id);

    const slotB = await createTestSlot(8, 5, '14:00');
    const slotC = await createTestSlot(9, 5, '15:00');
    const u3 = await createCustomerWithSession('0203');

    const perUserResults = await Promise.allSettled([
      createBooking(
        u3.user.id,
        {
          experienceId: expId,
          packageId: pkgId,
          slotId: slotB.id,
          pincode: areaPincode,
          addressLine: '3 Road',
          area: 'Bandra',
          contactName: 'U3',
          customisationAnswers: { banner_name: 'C' },
          couponCode: perUserCoupon.code,
        },
        crypto.randomUUID(),
      ),
      createBooking(
        u3.user.id,
        {
          experienceId: expId,
          packageId: pkgId,
          slotId: slotC.id,
          pincode: areaPincode,
          addressLine: '3 Road',
          area: 'Bandra',
          contactName: 'U3',
          customisationAnswers: { banner_name: 'C' },
          couponCode: perUserCoupon.code,
        },
        crypto.randomUUID(),
      ),
    ]);
    expect(perUserResults.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(perUserResults.filter((r) => r.status === 'rejected')).toHaveLength(1);

    // Same user, same slot parallel bookings (only 1 hold allowed)
    const slotD = await createTestSlot(10, 5, '16:00');
    const u4 = await createCustomerWithSession('0204');
    const sameSlotResults = await Promise.allSettled([
      createBooking(
        u4.user.id,
        {
          experienceId: expId,
          packageId: pkgId,
          slotId: slotD.id,
          pincode: areaPincode,
          addressLine: '4 Road',
          area: 'Bandra',
          contactName: 'U4',
          customisationAnswers: { banner_name: 'D' },
        },
        crypto.randomUUID(),
      ),
      createBooking(
        u4.user.id,
        {
          experienceId: expId,
          packageId: pkgId,
          slotId: slotD.id,
          pincode: areaPincode,
          addressLine: '4 Road',
          area: 'Bandra',
          contactName: 'U4',
          customisationAnswers: { banner_name: 'D' },
        },
        crypto.randomUUID(),
      ),
    ]);
    expect(sameSlotResults.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(sameSlotResults.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });

  it('handles idempotency-key reuse/mismatch, expectedTotalPaise 409, lazy expiry, and expireHold vs NEW race', async () => {
    const slot1 = await createTestSlot(11, 1, '17:00');
    const slot2 = await createTestSlot(12, 2, '17:30');
    const u5 = await createCustomerWithSession('0301');
    const u6 = await createCustomerWithSession('0302');

    // 1. Price mismatch -> 409 with quote
    const mismatchRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: getEnv().APP_URL,
        Cookie: u5.cookie,
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        experienceId: expId,
        packageId: pkgId,
        slotId: slot1.id,
        pincode: areaPincode,
        addressLine: '5 Road',
        area: 'Bandra',
        contactName: 'U5',
        customisationAnswers: { banner_name: 'E' },
        expectedTotalPaise: 999,
      }),
    });
    expect(mismatchRes.status).toBe(409);
    const mismatchBody = (await mismatchRes.json()) as { error: { details?: { quote?: { totalPaise: number } } } };
    expect(mismatchBody.error.details?.quote?.totalPaise).toBe(250100);

    // 2. Parallel same Idempotency-Key creates 1 booking; different slot with same key -> 422
    const idemKey = crypto.randomUUID();
    const sameKeyRes = await Promise.all([
      createBooking(
        u5.user.id,
        {
          experienceId: expId,
          packageId: pkgId,
          slotId: slot1.id,
          pincode: areaPincode,
          addressLine: '5 Road',
          area: 'Bandra',
          contactName: 'U5',
          customisationAnswers: { banner_name: 'E' },
        },
        idemKey,
      ),
      createBooking(
        u5.user.id,
        {
          experienceId: expId,
          packageId: pkgId,
          slotId: slot1.id,
          pincode: areaPincode,
          addressLine: '5 Road',
          area: 'Bandra',
          contactName: 'U5',
          customisationAnswers: { banner_name: 'E' },
        },
        idemKey,
      ),
    ]);
    expect(sameKeyRes[0].booking.id).toBe(sameKeyRes[1].booking.id);

    const diffSlotRes = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: getEnv().APP_URL,
        Cookie: u5.cookie,
        'Idempotency-Key': idemKey,
      },
      body: JSON.stringify({
        experienceId: expId,
        packageId: pkgId,
        slotId: slot2.id,
        pincode: areaPincode,
        addressLine: '5 Road',
        area: 'Bandra',
        contactName: 'U5',
        customisationAnswers: { banner_name: 'E' },
      }),
    });
    expect(diffSlotRes.status).toBe(422);

    // Owner GET /api/bookings/:id works; other user gets 404
    const ownerGet = await fetch(`${baseUrl}/api/bookings/${sameKeyRes[0].booking.id}`, {
      headers: { Cookie: u5.cookie },
    });
    expect(ownerGet.status).toBe(200);
    const otherGet = await fetch(`${baseUrl}/api/bookings/${sameKeyRes[0].booking.id}`, {
      headers: { Cookie: u6.cookie },
    });
    expect(otherGet.status).toBe(404);

    // 3. Lazy expiry: backdate hold_expires_at on u5's booking, then u6 books slot1 successfully
    await prisma.booking.update({
      where: { id: sameKeyRes[0].booking.id },
      data: { holdExpiresAt: new Date(Date.now() - 60_000) },
    });
    const u6Booking = await createBooking(
      u6.user.id,
      {
        experienceId: expId,
        packageId: pkgId,
        slotId: slot1.id,
        pincode: areaPincode,
        addressLine: '6 Road',
        area: 'Bandra',
        contactName: 'U6',
        customisationAnswers: { banner_name: 'F' },
      },
      crypto.randomUUID(),
    );
    expect(u6Booking.created).toBe(true);

    // 4. expireHold vs simulated transition to NEW race on u6's booking
    await prisma.booking.update({
      where: { id: u6Booking.booking.id },
      data: { holdExpiresAt: new Date(Date.now() - 60_000) },
    });

    const [expiryWon, newRowsCount] = await Promise.all([
      expireHold(u6Booking.booking.id),
      prisma.$executeRaw`
        UPDATE bookings
        SET status = 'NEW', updated_at = NOW()
        WHERE id = ${u6Booking.booking.id}::uuid
          AND status = 'PENDING_PAYMENT'
      `,
    ]);

    const newWon = newRowsCount === 1;
    expect(expiryWon !== newWon).toBe(true); // exactly one wins

    const slotAfterRace = await prisma.slot.findUniqueOrThrow({ where: { id: slot1.id } });
    expect(slotAfterRace.bookedCount).toBe(expiryWon ? 0 : 1);
  });
});
