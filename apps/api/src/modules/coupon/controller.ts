import type { NextFunction, Request, Response } from 'express';
import {
  couponValidateRequestSchema,
  couponValidateResponseSchema,
  type ApiSuccess,
  type CouponValidateResponse,
} from '@celebration/shared';
import { prisma } from '../../lib/db.js';
import { calculateServerPricing } from '../booking/pricing.js';

export async function validateCouponHandler(
  req: Request,
  res: Response<ApiSuccess<CouponValidateResponse>>,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = couponValidateRequestSchema.parse(req.body);
    const result = await calculateServerPricing(prisma, {
      experienceId: parsed.experienceId,
      packageId: parsed.packageId,
      addons: parsed.addons,
      addonIds: parsed.addonIds,
      couponCode: parsed.couponCode,
      userId: req.user?.id ?? null,
      requireServiceablePincode: false,
    });

    const coupon = result.coupon!;
    const response = couponValidateResponseSchema.parse({
      valid: true,
      code: coupon.code,
      discountType: coupon.discountType,
      value: coupon.value,
      discountPaise: result.discountPaise,
      message: `Coupon ${coupon.code} applied`,
    });

    res.status(200).json({ ok: true, data: response });
  } catch (error) {
    next(error);
  }
}
