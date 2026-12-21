import {
  ALLOWED_BOOKING_TRANSITIONS,
  assertValidBookingTransition,
  type BookingStatus,
} from '@celebration/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { logger } from '../../lib/logger.js';

export { ALLOWED_BOOKING_TRANSITIONS, assertValidBookingTransition };

export async function recordBookingStatusHistory(
  tx: Prisma.TransactionClient,
  params: {
    bookingId: string;
    fromStatus: BookingStatus | null;
    toStatus: BookingStatus;
    changedBy: string;
    note?: string;
  },
): Promise<void> {
  if (params.fromStatus !== null) {
    assertValidBookingTransition(params.fromStatus, params.toStatus);
  }

  await tx.bookingStatusHistory.create({
    data: {
      bookingId: params.bookingId,
      fromStatus: params.fromStatus,
      toStatus: params.toStatus,
      changedBy: params.changedBy,
      note: params.note ?? null,
    },
  });
}

function isCheckConstraintError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = (err as { code?: unknown }).code;
  if (code === '23514') return true;
  const causeCode = (err as { meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } } })
    ?.meta?.driverAdapterError?.cause?.originalCode;
  return causeCode === '23514';
}

/**
 * Shared resource release helper used by hold expiry now and cancellations later.
 * Uses plain decrements so any impossible negative count surfaces loudly via DB CHECK (23514).
 */
export async function releaseBookingResources(
  tx: Prisma.TransactionClient,
  booking: { id: string; slotId: string; couponId: string | null },
): Promise<void> {
  try {
    await tx.$executeRaw`
      UPDATE slots
      SET booked_count = booked_count - 1, updated_at = NOW()
      WHERE id = ${booking.slotId}::uuid
    `;
  } catch (err) {
    if (isCheckConstraintError(err)) {
      logger.error(
        { bookingId: booking.id, slotId: booking.slotId, err },
        'Slot booked_count check constraint hit while releasing booking resources',
      );
    }
    throw err;
  }

  if (booking.couponId) {
    try {
      await tx.$executeRaw`
        UPDATE coupons
        SET used_count = used_count - 1, updated_at = NOW()
        WHERE id = ${booking.couponId}::uuid
      `;
    } catch (err) {
      if (isCheckConstraintError(err)) {
        logger.error(
          { bookingId: booking.id, couponId: booking.couponId, err },
          'Coupon used_count check constraint hit while releasing booking resources',
        );
      }
      throw err;
    }

    await tx.couponRedemption.deleteMany({
      where: { bookingId: booking.id },
    });
  }
}
