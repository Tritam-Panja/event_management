import { publicSlotsResponseSchema, type PublicSlotsResponse } from '@celebration/shared';
import { apiFetch } from '@/api/client';

export async function fetchExperienceSlots(
  experienceId: string,
  fromDate: string,
  toDate: string,
): Promise<PublicSlotsResponse> {
  const data = await apiFetch<PublicSlotsResponse>(
    `/api/experiences/${encodeURIComponent(experienceId)}/slots?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`,
  );
  return publicSlotsResponseSchema.parse(data);
}
