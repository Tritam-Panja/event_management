import { z } from 'zod';
import {
  bookingDetailResponseSchema,
  buildCustomisationAnswersSchema,
  customisationFieldsSchema,
  dbDateToYmd,
  getTodayIST,
  isSlotAfterLeadTimeIST,
  type BookingCreateInput,
  type BookingDetailResponse,
} from '@celebration/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import {
  AppError,
  ConflictError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from '../../lib/errors.js';
import { expireStaleHolds } from './expiry.js';
import { calculateServerPricing } from './pricing.js';
import { recordBookingStatusHistory } from './stateMachine.js';

const idempotencyKeySchema = z
  .string()
  .trim()
  .uuid('Idempotency-Key header must be a valid UUID');

const MAX_ACTIVE_UNPAID_HOLDS_PER_USER = 3;

interface LockedUserRow {
  id: string;
  phone: string | null;
  email: string | null;
  is_active: boolean;
}

interface LockedSlotRow {
  id: string;
  experience_id: string;
  slot_date: Date;
  start_time: string;
  capacity: number;
  booked_count: number;
  is_blocked: boolean;
  template_active: boolean | null;
}

function getPgConstraintName(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const meta = (err as { meta?: Record<string, unknown> }).meta;
  const direct = meta?.constraint;
  if (typeof direct === 'string') return direct;
  const driverConstraint = (
    meta?.driverAdapterError as { cause?: { constraint?: unknown } } | undefined
  )?.cause?.constraint;
  return typeof driverConstraint === 'string' ? driverConstraint : undefined;
}

function mapBookingDetail(row: {
  id: string;
  bookingCode: string;
  experienceId: string;
  status: BookingDetailResponse['status'];
  paymentStatus: BookingDetailResponse['paymentStatus'];
  eventDate: Date;
  startTime: string;
  packageNameSnapshot: string;
  packagePricePaise: number;
  addonsTotalPaise: number;
  travelChargePaise: number;
  discountPaise: number;
  totalPaise: number;
  advanceDuePaise: number;
  amountPaidPaise: number;
  couponCodeSnapshot: string | null;
  holdExpiresAt: Date | null;
  addressLine: string;
  landmark: string | null;
  area: string;
  pincode: string;
  recipientName: string | null;
  occasion: string | null;
  createdAt: Date;
  experience: { title: string; slug: string };
  addons: Array<{
    id: string;
    addonId: string;
    nameSnapshot: string;
    unitPricePaise: number;
    quantity: number;
  }>;
}): BookingDetailResponse {
  return bookingDetailResponseSchema.parse({
    id: row.id,
    bookingCode: row.bookingCode,
    experienceId: row.experienceId,
    experienceTitle: row.experience.title,
    experienceSlug: row.experience.slug,
    status: row.status,
    paymentStatus: row.paymentStatus,
    eventDate: dbDateToYmd(row.eventDate),
    startTime: row.startTime,
    packageNameSnapshot: row.packageNameSnapshot,
    packagePricePaise: row.packagePricePaise,
    addonsTotalPaise: row.addonsTotalPaise,
    travelChargePaise: row.travelChargePaise,
    discountPaise: row.discountPaise,
    totalPaise: row.totalPaise,
    advanceDuePaise: row.advanceDuePaise,
    amountPaidPaise: row.amountPaidPaise,
    couponCodeSnapshot: row.couponCodeSnapshot,
    holdExpiresAt: row.holdExpiresAt ? row.holdExpiresAt.toISOString() : null,
    addressLine: row.addressLine,
    landmark: row.landmark,
    area: row.area,
    pincode: row.pincode,
    recipientName: row.recipientName,
    occasion: row.occasion,
    addons: row.addons,
    createdAt: row.createdAt.toISOString(),
  });
}

export async function getBookingForOwner(
  userId: string,
  bookingId: string,
): Promise<BookingDetailResponse> {
  const row = await prisma.booking.findFirst({
    where: { id: bookingId, userId },
    select: {
      id: true,
      bookingCode: true,
      experienceId: true,
      status: true,
      paymentStatus: true,
      eventDate: true,
      startTime: true,
      packageNameSnapshot: true,
      packagePricePaise: true,
      addonsTotalPaise: true,
      travelChargePaise: true,
      discountPaise: true,
      totalPaise: true,
      advanceDuePaise: true,
      amountPaidPaise: true,
      couponCodeSnapshot: true,
      holdExpiresAt: true,
      addressLine: true,
      landmark: true,
      area: true,
      pincode: true,
      recipientName: true,
      occasion: true,
      createdAt: true,
      experience: { select: { title: true, slug: true } },
      addons: {
        select: {
          id: true,
          addonId: true,
          nameSnapshot: true,
          unitPricePaise: true,
          quantity: true,
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!row) {
    throw new NotFoundError('Booking not found');
  }

  return mapBookingDetail(row);
}

async function findExistingByIdempotencyKey(
  userId: string,
  idempotencyKey: string,
  input: BookingCreateInput,
): Promise<BookingDetailResponse | null> {
  const existing = await prisma.booking.findUnique({
    where: { userId_idempotencyKey: { userId, idempotencyKey } },
    select: { id: true, slotId: true, packageId: true },
  });

  if (!existing) return null;

  if (existing.slotId !== input.slotId || existing.packageId !== input.packageId) {
    throw new AppError(
      422,
      'IDEMPOTENCY_KEY_CONFLICT',
      'Idempotency-Key was already used for a different slot or package',
    );
  }

  return getBookingForOwner(userId, existing.id);
}

export async function createBooking(
  userId: string,
  input: BookingCreateInput,
  rawIdempotencyKey: unknown,
): Promise<{ booking: BookingDetailResponse; created: boolean }> {
  const parsedKey = idempotencyKeySchema.safeParse(rawIdempotencyKey);
  if (!parsedKey.success) {
    throw new ValidationError(
      parsedKey.error.issues[0]?.message ?? 'Idempotency-Key header must be a valid UUID',
    );
  }
  const idempotencyKey = parsedKey.data;

  // Fast-path idempotency check
  const existingBeforeTx = await findExistingByIdempotencyKey(userId, idempotencyKey, input);
  if (existingBeforeTx) {
    return { booking: existingBeforeTx, created: false };
  }

  // Lazy expiry: release any expired holds on the target slot or for this user
  await expireStaleHolds({ slotId: input.slotId });
  await expireStaleHolds({ userId });

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      // Lock order 1: User row
      const lockedUsers = await tx.$queryRaw<LockedUserRow[]>`
        SELECT id, phone, email, is_active
        FROM users
        WHERE id = ${userId}::uuid
        FOR UPDATE
      `;
      const lockedUser = lockedUsers[0];
      if (!lockedUser || !lockedUser.is_active) {
        throw new UnauthenticatedError('Account is not active');
      }

      // Serialized per-user idempotency check (after FOR UPDATE on user row)
      const existingInTx = await tx.booking.findUnique({
        where: { userId_idempotencyKey: { userId, idempotencyKey } },
        select: { id: true, slotId: true, packageId: true },
      });
      if (existingInTx) {
        if (existingInTx.slotId !== input.slotId || existingInTx.packageId !== input.packageId) {
          throw new AppError(
            422,
            'IDEMPOTENCY_KEY_CONFLICT',
            'Idempotency-Key was already used for a different slot or package',
          );
        }
        return { id: existingInTx.id, created: false };
      }

      // Max 3 active unpaid holds per user
      const activeHoldsRows = await tx.$queryRaw<Array<{ cnt: number }>>`
        SELECT COUNT(*)::int AS cnt
        FROM bookings
        WHERE user_id = ${userId}::uuid
          AND status = 'PENDING_PAYMENT'
          AND hold_expires_at > NOW()
      `;
      if ((activeHoldsRows[0]?.cnt ?? 0) >= MAX_ACTIVE_UNPAID_HOLDS_PER_USER) {
        throw new ConflictError(
          'You already have 3 unpaid bookings awaiting payment. Please complete or cancel one first.',
        );
      }

      // Lock order 2: Slot row
      const lockedSlots = await tx.$queryRaw<LockedSlotRow[]>`
        SELECT
          s.id,
          s.experience_id,
          s.slot_date,
          s.start_time,
          s.capacity,
          s.booked_count,
          s.is_blocked,
          st.is_active AS template_active
        FROM slots s
        LEFT JOIN slot_templates st ON st.id = s.template_id
        WHERE s.id = ${input.slotId}::uuid
        FOR UPDATE OF s
      `;
      const slot = lockedSlots[0];
      if (!slot || slot.experience_id !== input.experienceId || slot.template_active !== true) {
        throw new ValidationError('Selected time slot is not available');
      }
      if (slot.is_blocked || slot.booked_count >= slot.capacity) {
        throw new ConflictError('This time slot is no longer available');
      }

      // Resolve address (saved addressId ownership check OR inline address)
      let addressLine = input.addressLine ?? '';
      let landmark = input.landmark ?? null;
      let area = input.area ?? '';
      let pincode = input.pincode;

      if (input.addressId) {
        const savedAddress = await tx.address.findFirst({
          where: { id: input.addressId, userId },
        });
        if (!savedAddress) {
          throw new NotFoundError('Saved address not found');
        }
        addressLine = [savedAddress.line1, savedAddress.line2].filter(Boolean).join(', ');
        landmark = savedAddress.landmark ?? input.landmark ?? null;
        area = savedAddress.area;
        pincode = savedAddress.pincode;
      }

      // Shared server-side pricing inside the same transaction
      const pricing = await calculateServerPricing(tx, {
        experienceId: input.experienceId,
        packageId: input.packageId,
        addons: input.addons,
        addonIds: input.addonIds,
        pincode,
        couponCode: input.couponCode ?? null,
        userId,
        requireServiceablePincode: true,
      });

      // Validate customisation answers against the experience's schema
      const parsedFields = customisationFieldsSchema.safeParse(
        pricing.experience.customisationFields,
      );
      const customFields = parsedFields.success ? parsedFields.data : [];
      const customSchema = buildCustomisationAnswersSchema(customFields);
      const customValidation = customSchema.safeParse(input.customisationAnswers);
      if (!customValidation.success) {
        throw new ValidationError(
          customValidation.error.issues[0]?.message ?? 'Invalid customisation details',
        );
      }

      // Minimum payable amount check (100 paise = ₹1)
      if (pricing.totalPaise < 100 || pricing.advanceDuePaise < 100) {
        throw new ValidationError('Minimum payable booking amount is ₹1');
      }

      // Optional price change detection (never sets price)
      if (
        input.expectedTotalPaise !== undefined &&
        input.expectedTotalPaise !== pricing.totalPaise
      ) {
        throw new ConflictError('Price has changed. Please review the updated quote.', {
          quote: {
            packagePricePaise: pricing.packagePricePaise,
            addonsTotalPaise: pricing.addonsTotalPaise,
            travelChargePaise: pricing.travelChargePaise,
            discountPaise: pricing.discountPaise,
            totalPaise: pricing.totalPaise,
            advanceDuePaise: pricing.advanceDuePaise,
            appliedCouponCode: pricing.appliedCouponCode,
          },
        });
      }

      // Read settings inside transaction for lead time and hold minutes
      const settingsRows = await tx.setting.findMany({
        where: { key: { in: ['min_lead_hours', 'hold_minutes'] } },
        select: { key: true, value: true },
      });
      const settingsMap = new Map(settingsRows.map((s) => [s.key, s.value]));
      const globalLead =
        typeof settingsMap.get('min_lead_hours') === 'number'
          ? (settingsMap.get('min_lead_hours') as number)
          : 6;
      const holdMinutes =
        typeof settingsMap.get('hold_minutes') === 'number'
          ? (settingsMap.get('hold_minutes') as number)
          : 10;

      const effectiveLeadHours = pricing.experience.minLeadHours ?? globalLead;
      const slotDateYmd = dbDateToYmd(slot.slot_date);
      if (!isSlotAfterLeadTimeIST(slotDateYmd, slot.start_time, effectiveLeadHours)) {
        throw new ValidationError(
          'This time slot is within the minimum booking lead time and is no longer bookable',
        );
      }

      // Lock order 3: Coupon atomic reservation FIRST (locks coupon row), then per-user limit count
      if (pricing.coupon) {
        const couponReserved = await tx.$executeRaw`
          UPDATE coupons
          SET used_count = used_count + 1, updated_at = NOW()
          WHERE id = ${pricing.coupon.id}::uuid
            AND is_active = true
            AND (max_uses IS NULL OR used_count < max_uses)
        `;
        if (couponReserved !== 1) {
          throw new ConflictError('Coupon is no longer available');
        }

        if (pricing.coupon.perUserLimit !== null) {
          const userRedemptions = await tx.couponRedemption.count({
            where: { couponId: pricing.coupon.id, userId },
          });
          if (userRedemptions >= pricing.coupon.perUserLimit) {
            throw new ValidationError('You have already reached the usage limit for this coupon');
          }
        }
      }

      // Reserve slot atomically
      const slotReserved = await tx.$executeRaw`
        UPDATE slots
        SET booked_count = booked_count + 1, updated_at = NOW()
        WHERE id = ${slot.id}::uuid
          AND is_blocked = false
          AND booked_count < capacity
      `;
      if (slotReserved !== 1) {
        throw new ConflictError('This time slot is no longer available');
      }

      // Generate booking code from Postgres sequence + IST date
      const seqRows = await tx.$queryRaw<Array<{ seq: bigint }>>`
        SELECT nextval('booking_code_seq') AS seq
      `;
      const seqNum = seqRows[0]?.seq ?? 1n;
      const istCompactDate = getTodayIST().replace(/-/g, '');
      const bookingCode = `MB-${istCompactDate}-${seqNum.toString().padStart(4, '0')}`;

      // Compute hold_expires_at from DB clock
      const expiryRows = await tx.$queryRaw<Array<{ hold_expires_at: Date }>>`
        SELECT NOW() + (${holdMinutes} * interval '1 minute') AS hold_expires_at
      `;
      const holdExpiresAt = expiryRows[0]!.hold_expires_at;

      const contactPhone = input.contactPhone ?? lockedUser.phone;
      if (!contactPhone) {
        throw new ValidationError('Contact phone number is required');
      }
      const contactEmail =
        input.contactEmail !== undefined ? input.contactEmail : lockedUser.email;

      const booking = await tx.booking.create({
        data: {
          bookingCode,
          idempotencyKey,
          userId,
          experienceId: pricing.experience.id,
          packageId: pricing.pkg.id,
          slotId: slot.id,
          status: 'PENDING_PAYMENT',
          paymentStatus: 'PENDING',
          eventDate: slot.slot_date,
          startTime: slot.start_time,
          packageNameSnapshot: pricing.pkg.name,
          packagePricePaise: pricing.packagePricePaise,
          contactName: input.contactName,
          contactPhone,
          contactEmail: contactEmail ?? null,
          recipientName: input.recipientName ?? null,
          occasion: input.occasion ?? null,
          specialNote: input.specialNote ?? null,
          customisationAnswers: customValidation.data as Prisma.InputJsonValue,
          addressLine,
          landmark,
          area,
          pincode,
          subtotalPaise: pricing.packagePricePaise,
          addonsTotalPaise: pricing.addonsTotalPaise,
          travelChargePaise: pricing.travelChargePaise,
          discountPaise: pricing.discountPaise,
          totalPaise: pricing.totalPaise,
          advanceDuePaise: pricing.advanceDuePaise,
          amountPaidPaise: 0,
          couponId: pricing.coupon?.id ?? null,
          couponCodeSnapshot: pricing.coupon?.code ?? null,
          holdExpiresAt,
        },
        select: { id: true },
      });

      if (pricing.resolvedAddons.length > 0) {
        await tx.bookingAddon.createMany({
          data: pricing.resolvedAddons.map((addon) => ({
            bookingId: booking.id,
            addonId: addon.addonId,
            nameSnapshot: addon.name,
            unitPricePaise: addon.unitPricePaise,
            quantity: addon.quantity,
          })),
        });
      }

      if (pricing.coupon) {
        await tx.couponRedemption.create({
          data: {
            couponId: pricing.coupon.id,
            userId,
            bookingId: booking.id,
          },
        });
      }

      await recordBookingStatusHistory(tx, {
        bookingId: booking.id,
        fromStatus: null,
        toStatus: 'PENDING_PAYMENT',
        changedBy: userId,
        note: 'Booking hold created',
      });

      return { id: booking.id, created: true };
    });

    const detail = await getBookingForOwner(userId, txResult.id);
    return { booking: detail, created: txResult.created };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const constraint = getPgConstraintName(err);
      if (constraint === 'bookings_user_id_slot_id_pending_key') {
        throw new ConflictError('You already have a pending booking hold for this time slot');
      }
      // Parallel same-idempotency-key request won the race; return existing booking
      const raced = await findExistingByIdempotencyKey(userId, idempotencyKey, input);
      if (raced) {
        return { booking: raced, created: false };
      }
    }
    throw err;
  }
}
