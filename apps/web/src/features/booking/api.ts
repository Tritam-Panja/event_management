import {
  bookingDetailResponseSchema,
  couponValidateResponseSchema,
  pricingQuoteResponseSchema,
  type BookingCreateInput,
  type BookingDetailResponse,
  type CouponValidateRequest,
  type CouponValidateResponse,
  type PricingQuoteRequest,
  type PricingQuoteResponse,
} from '@celebration/shared';
import { apiFetch } from '@/api/client';

export async function fetchPricingQuote(input: PricingQuoteRequest): Promise<PricingQuoteResponse> {
  const data = await apiFetch<PricingQuoteResponse>('/api/pricing/quote', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return pricingQuoteResponseSchema.parse(data);
}

export async function validateCoupon(
  input: CouponValidateRequest,
): Promise<CouponValidateResponse> {
  const data = await apiFetch<CouponValidateResponse>('/api/coupons/validate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return couponValidateResponseSchema.parse(data);
}

export async function createBooking(
  input: BookingCreateInput,
  idempotencyKey: string,
): Promise<{ booking: BookingDetailResponse }> {
  const data = await apiFetch<{ booking: BookingDetailResponse }>('/api/bookings', {
    method: 'POST',
    headers: {
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(input),
  });
  return {
    booking: bookingDetailResponseSchema.parse(data.booking),
  };
}

export async function fetchBookingDetail(id: string): Promise<BookingDetailResponse> {
  const data = await apiFetch<{ booking: BookingDetailResponse }>(
    `/api/bookings/${encodeURIComponent(id)}`,
  );
  return bookingDetailResponseSchema.parse(data.booking);
}
