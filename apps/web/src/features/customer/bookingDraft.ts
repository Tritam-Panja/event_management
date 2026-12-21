import { bookingSelectionSchema, type BookingSelection } from '@celebration/shared';

const DRAFT_STORAGE_KEY = 'celebration_booking_draft';
const DRAFT_TTL_MS = 60 * 60 * 1000; // 1 hour

interface StoredDraft {
  selection: BookingSelection;
  savedAt: number;
}

export function saveBookingDraft(selection: BookingSelection): void {
  if (typeof window === 'undefined') return;
  try {
    const validated = bookingSelectionSchema.parse(selection);
    const payload: StoredDraft = {
      selection: validated,
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or invalid selection errors
  }
}

export function loadBookingDraft(now: number = Date.now()): BookingSelection | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    if (
      typeof parsed.savedAt !== 'number' ||
      now - parsed.savedAt > DRAFT_TTL_MS ||
      now < parsed.savedAt
    ) {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      return null;
    }
    const validated = bookingSelectionSchema.safeParse(parsed.selection);
    if (!validated.success) {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      return null;
    }
    return validated.data;
  } catch {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    return null;
  }
}

export function clearBookingDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
