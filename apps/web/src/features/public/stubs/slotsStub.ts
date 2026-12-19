import {
  publicSlotsResponseSchema,
  type PublicSlotItem,
  type PublicSlotsResponse,
} from '@celebration/shared';
import { USE_BOOKING_STUBS } from './config';

/**
 * Stubbed implementation of GET /api/experiences/:id/slots?from=&to=
 * Active only when import.meta.env.DEV or VITE_USE_STUBS=true.
 */
export async function fetchExperienceSlots(
  experienceId: string,
  fromDate: string,
  toDate: string,
): Promise<PublicSlotsResponse> {
  if (!USE_BOOKING_STUBS) {
    return { slots: [] };
  }

  const slots: PublicSlotItem[] = [];
  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);

  const times = [
    { suffix: '11', startTime: '11:00', endTime: '13:00' },
    { suffix: '15', startTime: '15:00', endTime: '17:00' },
    { suffix: '19', startTime: '19:00', endTime: '21:00' },
  ];

  const expPrefix = experienceId.slice(0, 8);
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const isoDate = d.toISOString().slice(0, 10);
    const dayNum = d.getUTCDate();

    for (let idx = 0; idx < times.length; idx++) {
      const t = times[idx]!;
      const mm = isoDate.slice(5, 7);
      const dd = isoDate.slice(8, 10);
      // Deterministic valid UUID per (experience, date, slot)
      const id = `${expPrefix}-0000-4000-8000-${mm}${dd}000000${idx + 1}`.slice(0, 36);
      slots.push({
        id,
        slotDate: isoDate,
        startTime: t.startTime,
        endTime: t.endTime,
        remaining: (dayNum + idx) % 3 === 0 ? 0 : 1,
        isBlocked: false,
      });
    }
  }

  return publicSlotsResponseSchema.parse({ slots });
}
