import {
  pricingQuoteResponseSchema,
  type PricingQuoteResponse,
} from '@celebration/shared';
import { USE_BOOKING_STUBS } from './config';

export interface StubQuoteInput {
  packagePricePaise: number;
  addonPricesPaise: number[];
  travelChargePaise: number;
  advancePercentage?: number;
}

/**
 * DISPLAY-ONLY stub implementation of POST /api/pricing/quote.
 * Uses integer paise math only. The real backend always recalculates prices.
 */
export async function fetchPricingQuote(input: StubQuoteInput): Promise<PricingQuoteResponse> {
  if (!USE_BOOKING_STUBS) {
    throw new Error('Pricing quote endpoint is not enabled in this environment');
  }

  const packagePricePaise = Math.max(0, Math.trunc(input.packagePricePaise));
  const addonsTotalPaise = input.addonPricesPaise.reduce(
    (sum, price) => sum + Math.max(0, Math.trunc(price)),
    0,
  );
  const travelChargePaise = Math.max(0, Math.trunc(input.travelChargePaise));
  const discountPaise = 0;
  const totalPaise = packagePricePaise + addonsTotalPaise + travelChargePaise - discountPaise;
  const advancePct = input.advancePercentage ?? 50;
  const advanceDuePaise = Math.round((totalPaise * advancePct) / 100);

  return pricingQuoteResponseSchema.parse({
    packagePricePaise,
    addonsTotalPaise,
    travelChargePaise,
    discountPaise,
    totalPaise,
    advanceDuePaise,
  });
}
