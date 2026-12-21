import {
  addDaysToYmd,
  dbDateToYmd,
  getTodayIST,
  hasPermission,
  PERMISSIONS,
  ymdToDbDate,
  type AuthUser,
} from '@celebration/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { writeAudit } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors.js';

function requirePerm(actor: AuthUser, permission: (typeof PERMISSIONS)[keyof typeof PERMISSIONS]) {
  if (!hasPermission(actor.role, permission)) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
}

function isPgCheckViolation(err: unknown): boolean {
  const e = err as {
    code?: string;
    meta?: { driverAdapterError?: { cause?: { originalCode?: string } } };
  } | null;
  return e?.meta?.driverAdapterError?.cause?.originalCode === '23514' || e?.code === '23514';
}

export async function getSlotGenerationDaysSetting(): Promise<number> {
  const row = await prisma.setting.findUnique({
    where: { key: 'slot_generation_days' },
    select: { value: true },
  });
  return typeof row?.value === 'number' && row.value >= 7 && row.value <= 180
    ? Math.floor(row.value)
    : 60;
}

/**
 * Reusable, idempotent, race-safe slot generator.
 * Always starts from today in IST (or max(startDateIST, todayIST)) and caps at 90 days per call.
 * Never updates or deletes existing slots.
 */
export async function generateSlotsForRange(params: {
  startDateIST?: string;
  days?: number;
  experienceId?: string;
  now?: Date;
}): Promise<{ createdCount: number }> {
  const now = params.now ?? new Date();
  const todayIST = getTodayIST(now);
  const startDate =
    params.startDateIST && params.startDateIST > todayIST ? params.startDateIST : todayIST;

  const requestedDays = params.days ?? Math.min(90, await getSlotGenerationDaysSetting());
  if (requestedDays < 1 || requestedDays > 90) {
    throw new ValidationError('Slot generation range must be between 1 and 90 days');
  }

  const templates = await prisma.slotTemplate.findMany({
    where: {
      isActive: true,
      ...(params.experienceId ? { experienceId: params.experienceId } : {}),
      experience: { isActive: true },
    },
    select: {
      id: true,
      experienceId: true,
      startTime: true,
      endTime: true,
      defaultCapacity: true,
    },
  });

  if (templates.length === 0) {
    return { createdCount: 0 };
  }

  const rows: Prisma.SlotCreateManyInput[] = [];
  for (let offset = 0; offset < requestedDays; offset++) {
    const slotDate = ymdToDbDate(addDaysToYmd(startDate, offset));
    for (const tpl of templates) {
      rows.push({
        experienceId: tpl.experienceId,
        templateId: tpl.id,
        slotDate,
        startTime: tpl.startTime,
        endTime: tpl.endTime,
        capacity: tpl.defaultCapacity,
        bookedCount: 0,
        isBlocked: false,
      });
    }
  }

  const result = await prisma.slot.createMany({
    data: rows,
    skipDuplicates: true,
  });

  return { createdCount: result.count };
}

// ============================================================================
// ADMIN: SLOT TEMPLATES
// ============================================================================

export async function listSlotTemplates(actor: AuthUser, experienceId: string) {
  requirePerm(actor, PERMISSIONS.SLOTS_MANAGE);
  return prisma.slotTemplate.findMany({
    where: { experienceId },
    orderBy: [{ startTime: 'asc' }],
  });
}

function findOverlappingWarning(
  others: Array<{ startTime: string; endTime: string }>,
  startTime: string,
  endTime: string,
): string | null {
  const overlapping = others.filter((o) => o.startTime < endTime && startTime < o.endTime);
  if (overlapping.length === 0) return null;
  return `Overlaps with existing template(s): ${overlapping
    .map((o) => `${o.startTime}-${o.endTime}`)
    .join(', ')}`;
}

export async function createSlotTemplate(
  actor: AuthUser,
  input: {
    experienceId: string;
    startTime: string;
    endTime: string;
    defaultCapacity: number;
    isActive?: boolean;
  },
) {
  requirePerm(actor, PERMISSIONS.SLOTS_MANAGE);

  const exp = await prisma.experience.findUnique({ where: { id: input.experienceId } });
  if (!exp) throw new NotFoundError('Experience not found');

  const existing = await prisma.slotTemplate.findMany({
    where: { experienceId: input.experienceId },
    select: { id: true, startTime: true, endTime: true },
  });

  if (existing.some((t) => t.startTime === input.startTime)) {
    throw new ConflictError(`A slot template starting at ${input.startTime} already exists`);
  }

  const warning = findOverlappingWarning(existing, input.startTime, input.endTime);

  const created = await prisma.slotTemplate.create({
    data: {
      experienceId: input.experienceId,
      startTime: input.startTime,
      endTime: input.endTime,
      defaultCapacity: input.defaultCapacity,
      isActive: input.isActive ?? true,
    },
  });

  await writeAudit(actor.id, 'availability.template.create', 'slot_template', created.id, {
    before: null,
    after: created,
  });

  return { template: created, warning };
}

export async function updateSlotTemplate(
  actor: AuthUser,
  id: string,
  input: {
    startTime?: string;
    endTime?: string;
    defaultCapacity?: number;
    isActive?: boolean;
  },
  now: Date = new Date(),
) {
  requirePerm(actor, PERMISSIONS.SLOTS_MANAGE);

  const existing = await prisma.slotTemplate.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError('Slot template not found');

  const nextStart = input.startTime ?? existing.startTime;
  const nextEnd = input.endTime ?? existing.endTime;
  if (nextStart >= nextEnd) {
    throw new ValidationError('startTime must be earlier than endTime');
  }

  const others = await prisma.slotTemplate.findMany({
    where: { experienceId: existing.experienceId, id: { not: id } },
    select: { id: true, startTime: true, endTime: true },
  });

  if (others.some((t) => t.startTime === nextStart)) {
    throw new ConflictError(`Another slot template starting at ${nextStart} already exists`);
  }

  const warning = findOverlappingWarning(others, nextStart, nextEnd);
  const todayDb = ymdToDbDate(getTodayIST(now));

  const txResult = await prisma.$transaction(async (tx) => {
    const updated = await tx.slotTemplate.update({
      where: { id },
      data: {
        ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
        ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
        ...(input.defaultCapacity !== undefined ? { defaultCapacity: input.defaultCapacity } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    let slotsUpdated = 0;
    let slotsSkipped = 0;

    // 1. Deactivating: delete future slots with NO bookings of any status (NOT EXISTS on bookings.slot_id)
    if (input.isActive === false && existing.isActive) {
      const futureLinked = await tx.slot.findMany({
        where: { templateId: id, slotDate: { gte: todayDb } },
        select: { id: true, bookedCount: true, _count: { select: { bookings: true } } },
      });
      const deletableIds = futureLinked
        .filter((s) => s.bookedCount === 0 && s._count.bookings === 0)
        .map((s) => s.id);
      slotsSkipped = futureLinked.length - deletableIds.length;

      if (deletableIds.length > 0) {
        const del = await tx.slot.deleteMany({
          where: {
            id: { in: deletableIds },
            bookedCount: 0,
            bookings: { none: {} },
          },
        });
        slotsUpdated = del.count;
      }
      return { updated, slotsUpdated, slotsSkipped };
    }

    // 2. Active template capacity or time edits: affect future unbooked slots only
    if (updated.isActive) {
      const futureUnbooked = await tx.slot.findMany({
        where: {
          templateId: id,
          slotDate: { gte: todayDb },
          bookedCount: 0,
          bookings: { none: {} },
        },
        select: { id: true, slotDate: true, startTime: true, capacity: true },
      });

      if (
        input.defaultCapacity !== undefined &&
        input.defaultCapacity !== existing.defaultCapacity
      ) {
        const matchingIds = futureUnbooked
          .filter((s) => s.capacity === existing.defaultCapacity)
          .map((s) => s.id);
        slotsSkipped += futureUnbooked.length - matchingIds.length;

        if (matchingIds.length > 0) {
          const capRes = await tx.slot.updateMany({
            where: { id: { in: matchingIds } },
            data: { capacity: input.defaultCapacity },
          });
          slotsUpdated += capRes.count;
        }
      }

      if (
        (input.startTime !== undefined && input.startTime !== existing.startTime) ||
        (input.endTime !== undefined && input.endTime !== existing.endTime)
      ) {
        for (const s of futureUnbooked) {
          if (nextStart !== s.startTime) {
            const collision = await tx.slot.findFirst({
              where: {
                experienceId: existing.experienceId,
                slotDate: s.slotDate,
                startTime: nextStart,
                id: { not: s.id },
              },
              select: { id: true },
            });
            if (collision) {
              slotsSkipped += 1;
              continue;
            }
          }
          await tx.slot.update({
            where: { id: s.id },
            data: { startTime: nextStart, endTime: nextEnd },
          });
          slotsUpdated += 1;
        }
      }
    }

    return { updated, slotsUpdated, slotsSkipped };
  });

  await writeAudit(actor.id, 'availability.template.update', 'slot_template', id, {
    before: existing,
    after: txResult.updated,
    slotsUpdated: txResult.slotsUpdated,
    slotsSkipped: txResult.slotsSkipped,
  });

  return {
    template: txResult.updated,
    slotsUpdated: txResult.slotsUpdated,
    slotsSkipped: txResult.slotsSkipped,
    warning,
  };
}

// ============================================================================
// ADMIN: DATED SLOTS (LIST, GENERATE, CAPACITY, BLOCK/UNBLOCK)
// ============================================================================

export async function listAdminSlots(
  actor: AuthUser,
  query: { experienceId: string; from: string; to: string },
) {
  requirePerm(actor, PERMISSIONS.SLOTS_MANAGE);

  const rows = await prisma.slot.findMany({
    where: {
      experienceId: query.experienceId,
      slotDate: {
        gte: ymdToDbDate(query.from),
        lte: ymdToDbDate(query.to),
      },
    },
    orderBy: [{ slotDate: 'asc' }, { startTime: 'asc' }],
    select: {
      id: true,
      experienceId: true,
      templateId: true,
      slotDate: true,
      startTime: true,
      endTime: true,
      capacity: true,
      bookedCount: true,
      isBlocked: true,
    },
  });

  return rows.map((s) => ({
    ...s,
    slotDate: dbDateToYmd(s.slotDate),
  }));
}

export async function adminGenerateSlots(
  actor: AuthUser,
  input: { days?: number; experienceId?: string },
) {
  requirePerm(actor, PERMISSIONS.SLOTS_MANAGE);
  const result = await generateSlotsForRange(input);
  await writeAudit(actor.id, 'availability.slots.generate', 'slot', input.experienceId ?? 'all', {
    days: input.days ?? null,
    createdCount: result.createdCount,
  });
  return result;
}

export async function updateSlotCapacity(actor: AuthUser, slotId: string, capacity: number) {
  requirePerm(actor, PERMISSIONS.SLOTS_MANAGE);

  const before = await prisma.slot.findUnique({ where: { id: slotId } });
  if (!before) throw new NotFoundError('Slot not found');

  try {
    const updated = await prisma.slot.updateMany({
      where: {
        id: slotId,
        bookedCount: { lte: capacity },
      },
      data: { capacity },
    });

    if (updated.count === 0) {
      throw new ConflictError(
        `Capacity (${capacity}) cannot be lower than current booked_count (${before.bookedCount})`,
      );
    }
  } catch (err) {
    if (isPgCheckViolation(err)) {
      throw new ConflictError('Capacity cannot be lower than booked_count');
    }
    throw err;
  }

  const after = await prisma.slot.findUnique({ where: { id: slotId } });
  await writeAudit(actor.id, 'availability.slot.capacity', 'slot', slotId, {
    before: { capacity: before.capacity, bookedCount: before.bookedCount },
    after: { capacity: after?.capacity, bookedCount: after?.bookedCount },
  });

  return after;
}

const ACTIVE_BOOKING_STATUSES = ['PENDING_PAYMENT', 'NEW', 'CONFIRMED'] as const;

export async function setSlotBlocked(actor: AuthUser, slotId: string, isBlocked: boolean) {
  requirePerm(actor, PERMISSIONS.SLOTS_MANAGE);

  const before = await prisma.slot.findUnique({ where: { id: slotId } });
  if (!before) throw new NotFoundError('Slot not found');

  const updated = await prisma.slot.update({
    where: { id: slotId },
    data: { isBlocked },
  });

  let warning: {
    message: string;
    affectedBookings: Array<{
      bookingCode: string;
      eventDate: string;
      startTime: string;
      status: string;
    }>;
  } | null = null;

  if (isBlocked) {
    const bookings = await prisma.booking.findMany({
      where: { slotId, status: { in: [...ACTIVE_BOOKING_STATUSES] } },
      select: { bookingCode: true, eventDate: true, startTime: true, status: true },
    });
    if (bookings.length > 0) {
      warning = {
        message: 'Slot blocked for new bookings; existing bookings are unaffected.',
        affectedBookings: bookings.map((b) => ({
          bookingCode: b.bookingCode,
          eventDate: dbDateToYmd(b.eventDate),
          startTime: b.startTime,
          status: b.status,
        })),
      };
    }
  }

  await writeAudit(actor.id, 'availability.slot.block', 'slot', slotId, {
    before: { isBlocked: before.isBlocked },
    after: { isBlocked: updated.isBlocked },
  });

  return {
    slot: { ...updated, slotDate: dbDateToYmd(updated.slotDate) },
    warning,
  };
}

export async function setDateBlocked(
  actor: AuthUser,
  input: { experienceId: string; slotDate: string; isBlocked: boolean },
  now: Date = new Date(),
) {
  requirePerm(actor, PERMISSIONS.SLOTS_MANAGE);

  const todayIST = getTodayIST(now);
  if (input.slotDate < todayIST) {
    throw new ValidationError('Cannot block or unblock past dates');
  }

  const targetDate = ymdToDbDate(input.slotDate);

  const result = await prisma.$transaction(async (tx) => {
    const updateRes = await tx.slot.updateMany({
      where: {
        experienceId: input.experienceId,
        slotDate: targetDate,
      },
      data: { isBlocked: input.isBlocked },
    });

    let affectedBookings: Array<{
      bookingCode: string;
      eventDate: string;
      startTime: string;
      status: string;
    }> = [];

    if (input.isBlocked) {
      const bookings = await tx.booking.findMany({
        where: {
          slot: { experienceId: input.experienceId, slotDate: targetDate },
          status: { in: [...ACTIVE_BOOKING_STATUSES] },
        },
        select: { bookingCode: true, eventDate: true, startTime: true, status: true },
      });
      affectedBookings = bookings.map((b) => ({
        bookingCode: b.bookingCode,
        eventDate: dbDateToYmd(b.eventDate),
        startTime: b.startTime,
        status: b.status,
      }));
    }

    return { updatedCount: updateRes.count, affectedBookings };
  });

  await writeAudit(actor.id, 'availability.date.block', 'slot_date', input.experienceId, {
    slotDate: input.slotDate,
    isBlocked: input.isBlocked,
    updatedCount: result.updatedCount,
  });

  const warning = input.isBlocked
    ? result.affectedBookings.length > 0
      ? {
          message: 'Date blocked for new bookings; existing bookings are unaffected.',
          affectedBookings: result.affectedBookings,
        }
      : null
    : {
        message: 'Unblocking a whole date also reopens any slots that were blocked individually.',
        affectedBookings: [],
      };

  return { updatedCount: result.updatedCount, warning };
}

// ============================================================================
// ADMIN: SERVICE AREAS (ADMIN ONLY)
// ============================================================================

export async function listServiceAreas(actor: AuthUser) {
  requirePerm(actor, PERMISSIONS.SERVICE_AREAS_MANAGE);
  return prisma.serviceArea.findMany({
    orderBy: [{ pincode: 'asc' }],
  });
}

export async function createServiceArea(
  actor: AuthUser,
  input: { pincode: string; areaName: string; travelChargePaise: number; isActive?: boolean },
) {
  requirePerm(actor, PERMISSIONS.SERVICE_AREAS_MANAGE);

  const mumbai = await prisma.city.findUnique({ where: { slug: 'mumbai' } });
  if (!mumbai) throw new NotFoundError('Default city Mumbai not found');

  const existing = await prisma.serviceArea.findUnique({ where: { pincode: input.pincode } });
  if (existing) throw new ConflictError(`Service area for pincode ${input.pincode} already exists`);

  const created = await prisma.serviceArea.create({
    data: {
      cityId: mumbai.id,
      pincode: input.pincode,
      areaName: input.areaName,
      travelChargePaise: input.travelChargePaise,
      isActive: input.isActive ?? true,
    },
  });

  await writeAudit(actor.id, 'availability.service_area.create', 'service_area', created.id, {
    before: null,
    after: created,
  });

  return created;
}

export async function updateServiceArea(
  actor: AuthUser,
  id: string,
  input: { pincode?: string; areaName?: string; travelChargePaise?: number; isActive?: boolean },
) {
  requirePerm(actor, PERMISSIONS.SERVICE_AREAS_MANAGE);

  const existing = await prisma.serviceArea.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError('Service area not found');

  const updated = await prisma.serviceArea.update({
    where: { id },
    data: {
      ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
      ...(input.areaName !== undefined ? { areaName: input.areaName } : {}),
      ...(input.travelChargePaise !== undefined
        ? { travelChargePaise: input.travelChargePaise }
        : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });

  await writeAudit(actor.id, 'availability.service_area.update', 'service_area', id, {
    before: existing,
    after: updated,
  });

  return updated;
}
