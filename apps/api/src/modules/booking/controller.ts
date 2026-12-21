import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  bookingCreateSchema,
  pricingQuoteRequestSchema,
  pricingQuoteResponseSchema,
  type ApiSuccess,
  type BookingDetailResponse,
  type PricingQuoteResponse,
} from '@celebration/shared';
import { prisma } from '../../lib/db.js';
import { UnauthenticatedError } from '../../lib/errors.js';
import { calculateServerPricing } from './pricing.js';
import { createBooking, getBookingForOwner } from './service.js';

const uuidParamSchema = z.string().uuid('Invalid booking id');

export async function pricingQuoteHandler(
  req: Request,
  res: Response<ApiSuccess<PricingQuoteResponse>>,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = pricingQuoteRequestSchema.parse(req.body);
    const result = await calculateServerPricing(prisma, {
      experienceId: parsed.experienceId,
      packageId: parsed.packageId,
      addons: parsed.addons,
      addonIds: parsed.addonIds,
      pincode: parsed.pincode,
      couponCode: parsed.couponCode,
      userId: req.user?.id ?? null,
      requireServiceablePincode: Boolean(parsed.pincode),
    });

    const quote = pricingQuoteResponseSchema.parse({
      packagePricePaise: result.packagePricePaise,
      addonsTotalPaise: result.addonsTotalPaise,
      travelChargePaise: result.travelChargePaise,
      discountPaise: result.discountPaise,
      totalPaise: result.totalPaise,
      advanceDuePaise: result.advanceDuePaise,
      appliedCouponCode: result.appliedCouponCode,
    });

    res.status(200).json({ ok: true, data: quote });
  } catch (error) {
    next(error);
  }
}

export async function createBookingHandler(
  req: Request,
  res: Response<ApiSuccess<{ booking: BookingDetailResponse }>>,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new UnauthenticatedError();
    }
    const parsed = bookingCreateSchema.parse(req.body);
    const idempotencyKey = req.header('idempotency-key');
    const result = await createBooking(req.user.id, parsed, idempotencyKey);

    res.status(result.created ? 201 : 200).json({
      ok: true,
      data: { booking: result.booking },
    });
  } catch (error) {
    next(error);
  }
}

export async function getBookingHandler(
  req: Request,
  res: Response<ApiSuccess<{ booking: BookingDetailResponse }>>,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new UnauthenticatedError();
    }
    const bookingId = uuidParamSchema.parse(req.params.id);
    const booking = await getBookingForOwner(req.user.id, bookingId);
    res.status(200).json({ ok: true, data: { booking } });
  } catch (error) {
    next(error);
  }
}
