import { prisma } from '../../lib/db.js';
import { recordBookingStatusHistory, releaseBookingResources } from './stateMachine.js';

interface LockedExpiredBookingRow {
  id: string;
  slot_id: string;
  coupon_id: string | null;
}

/**
 * Race-safe single-booking hold expiry.
 * Compares hold_expires_at against the database clock (NOW()) and only transitions
 * from PENDING_PAYMENT -> EXPIRED if still pending and expired.
 */
export async function expireHold(bookingId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.$queryRaw<LockedExpiredBookingRow[]>`
      UPDATE bookings
      SET status = 'EXPIRED', updated_at = NOW()
      WHERE id = ${bookingId}::uuid
        AND status = 'PENDING_PAYMENT'
        AND hold_expires_at <= NOW()
      RETURNING id, slot_id, coupon_id
    `;

    const row = updated[0];
    if (!row) {
      return false;
    }

    await releaseBookingResources(tx, {
      id: row.id,
      slotId: row.slot_id,
      couponId: row.coupon_id,
    });

    await recordBookingStatusHistory(tx, {
      bookingId: row.id,
      fromStatus: 'PENDING_PAYMENT',
      toStatus: 'EXPIRED',
      changedBy: 'system',
      note: 'Hold expired',
    });

    return true;
  });
}

/**
 * Expires a bounded batch of stale PENDING_PAYMENT holds using FOR UPDATE SKIP LOCKED.
 * Safe to run concurrently and repeatedly. Supports optional slotId/userId scoping for lazy expiry.
 */
export async function expireStaleHolds(options?: {
  batchSize?: number;
  slotId?: string;
  userId?: string;
  experienceId?: string;
}): Promise<number> {
  const batchSize = Math.max(1, Math.min(200, options?.batchSize ?? 50));

  return prisma.$transaction(async (tx) => {
    let rows: LockedExpiredBookingRow[];

    if (options?.slotId && options?.userId) {
      rows = await tx.$queryRaw<LockedExpiredBookingRow[]>`
        SELECT id, slot_id, coupon_id
        FROM bookings
        WHERE status = 'PENDING_PAYMENT'
          AND hold_expires_at <= NOW()
          AND slot_id = ${options.slotId}::uuid
          AND user_id = ${options.userId}::uuid
        ORDER BY hold_expires_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    } else if (options?.experienceId) {
      rows = await tx.$queryRaw<LockedExpiredBookingRow[]>`
        SELECT id, slot_id, coupon_id
        FROM bookings
        WHERE status = 'PENDING_PAYMENT'
          AND hold_expires_at <= NOW()
          AND experience_id = ${options.experienceId}::uuid
        ORDER BY hold_expires_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    } else if (options?.slotId) {
      rows = await tx.$queryRaw<LockedExpiredBookingRow[]>`
        SELECT id, slot_id, coupon_id
        FROM bookings
        WHERE status = 'PENDING_PAYMENT'
          AND hold_expires_at <= NOW()
          AND slot_id = ${options.slotId}::uuid
        ORDER BY hold_expires_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    } else if (options?.userId) {
      rows = await tx.$queryRaw<LockedExpiredBookingRow[]>`
        SELECT id, slot_id, coupon_id
        FROM bookings
        WHERE status = 'PENDING_PAYMENT'
          AND hold_expires_at <= NOW()
          AND user_id = ${options.userId}::uuid
        ORDER BY hold_expires_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    } else {
      rows = await tx.$queryRaw<LockedExpiredBookingRow[]>`
        SELECT id, slot_id, coupon_id
        FROM bookings
        WHERE status = 'PENDING_PAYMENT'
          AND hold_expires_at <= NOW()
        ORDER BY hold_expires_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    }

    if (rows.length === 0) {
      return 0;
    }

    for (const row of rows) {
      await tx.$executeRaw`
        UPDATE bookings
        SET status = 'EXPIRED', updated_at = NOW()
        WHERE id = ${row.id}::uuid
          AND status = 'PENDING_PAYMENT'
      `;

      await releaseBookingResources(tx, {
        id: row.id,
        slotId: row.slot_id,
        couponId: row.coupon_id,
      });

      await recordBookingStatusHistory(tx, {
        bookingId: row.id,
        fromStatus: 'PENDING_PAYMENT',
        toStatus: 'EXPIRED',
        changedBy: 'system',
        note: 'Hold expired',
      });
    }

    return rows.length;
  });
}
