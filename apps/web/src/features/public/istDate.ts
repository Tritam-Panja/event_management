import { IST_TIMEZONE } from '@celebration/shared';

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function toISTDateString(date: Date): string {
  return istDateFormatter.format(date);
}

export function getTodayIST(): string {
  return toISTDateString(new Date());
}

export function getEarliestBookableDateIST(effectiveMinLeadHours: number): string {
  const earliestMs = Date.now() + effectiveMinLeadHours * 60 * 60 * 1000;
  return toISTDateString(new Date(earliestMs));
}

export function isDateDisabledIST(date: Date, earliestDateIST: string): boolean {
  const candidate = toISTDateString(date);
  return candidate < earliestDateIST;
}
