import {
  serviceAreaCheckResponseSchema,
  type ServiceAreaCheckResponse,
} from '@celebration/shared';
import { apiFetch } from '@/api/client';

export async function checkServiceAreaPincode(
  pincode: string,
): Promise<ServiceAreaCheckResponse> {
  const data = await apiFetch<ServiceAreaCheckResponse>(
    `/api/service-areas/check?pincode=${encodeURIComponent(pincode)}`,
  );
  return serviceAreaCheckResponseSchema.parse(data);
}
