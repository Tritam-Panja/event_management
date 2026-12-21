import {
  addDaysToYmd,
  dbDateToYmd,
  diffDaysYmd,
  getTodayIST,
  isSlotAfterLeadTimeIST,
  publicSlotsResponseSchema,
  serviceAreaCheckResponseSchema,
  ymdToDbDate,
  type PublicSlotsResponse,
  type ServiceAreaCheckResponse,
} from '@celebration/shared';
import { prisma } from '../../lib/db.js';
import { NotFoundError } from '../../lib/errors.js';
import { expireStaleHolds } from '../booking/expiry.js';
import { getEffectiveDefaultLeadHours } from '../content/public.service.js';
import { generateSlotsForRange, getSlotGenerationDaysSetting } from './service.js';

export async function checkPublicServiceArea(pincode: string): Promise<ServiceAreaCheckResponse> {
  const area = await prisma.serviceArea.findFirst({
    where: { pincode, isActive: true },
    select: {
      pincode: true,
      areaName: true,
      travelChargePaise: true,
    },
  });

  if (!area) {
    return serviceAreaCheckResponseSchema.parse({
      serviceable: false,
      pincode,
      areaName: null,
      travelChargePaise: null,
    });
  }

  return serviceAreaCheckResponseSchema.parse({
    serviceable: true,
    pincode: area.pincode,
    areaName: area.areaName,
    travelChargePaise: area.travelChargePaise,
  });
}

export async function getPublicExperienceSlots(
  experienceId: string,
  from: string,
  to: string,
  now: Date = new Date(),
): Promise<PublicSlotsResponse> {
  const [exp, defaultLeadHours, generationDays] = await Promise.all([
    prisma.experience.findFirst({
      where: { id: experienceId, isActive: true },
      select: { id: true, minLeadHours: true },
    }),
    getEffectiveDefaultLeadHours(),
    getSlotGenerationDaysSetting(),
  ]);

  if (!exp) {
    throw new NotFoundError('Experience not found');
  }

  // Lazy expiry for any abandoned holds on this experience's slots
  await expireStaleHolds({ experienceId: exp.id, batchSize: 25 });

  const todayIST = getTodayIST(now);
  const horizonEndIST = addDaysToYmd(todayIST, generationDays);

  const clampedFrom = from > todayIST ? from : todayIST;
  const clampedTo = to < horizonEndIST ? to : horizonEndIST;

  if (clampedFrom > clampedTo) {
    return publicSlotsResponseSchema.parse({ slots: [] });
  }

  // Cheap existence/count check before attempting any on-demand insert
  const daysSpan = diffDaysYmd(clampedFrom, clampedTo) + 1;
  const activeTemplateCount = await prisma.slotTemplate.count({
    where: { experienceId, isActive: true },
  });

  if (activeTemplateCount > 0) {
    const existingCount = await prisma.slot.count({
      where: {
        experienceId,
        slotDate: {
          gte: ymdToDbDate(clampedFrom),
          lte: ymdToDbDate(clampedTo),
        },
        template: { isActive: true },
      },
    });

    if (existingCount < activeTemplateCount * daysSpan) {
      await generateSlotsForRange({
        startDateIST: clampedFrom,
        days: daysSpan,
        experienceId,
        now,
      });
    }
  }

  const rows = await prisma.slot.findMany({
    where: {
      experienceId,
      isBlocked: false,
      slotDate: {
        gte: ymdToDbDate(clampedFrom),
        lte: ymdToDbDate(clampedTo),
      },
      template: { isActive: true },
      experience: { isActive: true },
    },
    orderBy: [{ slotDate: 'asc' }, { startTime: 'asc' }],
    select: {
      id: true,
      slotDate: true,
      startTime: true,
      endTime: true,
      capacity: true,
      bookedCount: true,
    },
  });

  const effectiveLeadHours = exp.minLeadHours ?? defaultLeadHours;

  const visibleSlots = rows
    .map((s) => {
      const slotDate = dbDateToYmd(s.slotDate);
      const remaining = Math.max(0, s.capacity - s.bookedCount);
      return {
        id: s.id,
        slotDate,
        startTime: s.startTime,
        endTime: s.endTime,
        remaining,
        available: remaining > 0,
      };
    })
    .filter((s) => isSlotAfterLeadTimeIST(s.slotDate, s.startTime, effectiveLeadHours, now));

  return publicSlotsResponseSchema.parse({ slots: visibleSlots });
}
